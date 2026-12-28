import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { Product, ProductBarcode, ProductCompatibility, ProductPartNumber } from './product.entities';
import { Category, Unit } from '../catalog/catalog.entities';
import { CreateProductDto, QueryProductsDto, UpdateProductDto } from './products.dto';
import { StockService } from '../stock/stock.service';
import { AuditService } from '../audit/audit.service';
import { diffForAudit } from '../audit/audit.sanitizer';
import { AuthenticatedUser, RequestActor } from '../common/interfaces/authenticated-user';
import { buildMeta } from '../common/utils/paginate';
import { P } from '../common/constants/permissions';

const canSeeCost = (user: AuthenticatedUser) => user.permissions.includes(P.COST_VIEW);

// Turn a DB product into the JSON we send. Cost is removed unless allowed (BR-10).
export function toProductResponse(p: Product, showCost: boolean) {
  const { costPrice, ...rest } = p;
  const stockStatus = p.currentStock <= 0 ? 'out' : p.currentStock <= p.minimumStock ? 'low' : 'in';
  return { ...rest, stockStatus, ...(showCost ? { costPrice } : {}) };
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product) private products: Repository<Product>,
    @InjectRepository(ProductBarcode) private barcodes: Repository<ProductBarcode>,
    @InjectRepository(ProductPartNumber) private partNumbers: Repository<ProductPartNumber>,
    @InjectRepository(ProductCompatibility) private compat: Repository<ProductCompatibility>,
    @InjectDataSource() private ds: DataSource,
    private stock: StockService,
    private audit: AuditService,
  ) {}

  // ------------------------------------------------------------ READ
  async findAll(q: QueryProductsDto, user: AuthenticatedUser) {
    const qb = this.products
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.category', 'category')
      .leftJoinAndSelect('p.manufacturer', 'manufacturer')
      .leftJoinAndSelect('p.origin', 'origin')
      .leftJoinAndSelect('p.unit', 'unit')
      .orderBy('p.name', 'ASC');

    qb.andWhere('p.isActive = :active', { active: q.status !== 'inactive' });
    if (q.categoryId) qb.andWhere('p.categoryId = :cat', { cat: q.categoryId });
    if (q.manufacturerId) qb.andWhere('p.manufacturerId = :man', { man: q.manufacturerId });
    if (q.quality) qb.andWhere('p.quality = :quality', { quality: q.quality });
    if (q.stock === 'out') qb.andWhere('p.currentStock <= 0');
    if (q.stock === 'low') qb.andWhere('p.currentStock > 0 AND p.currentStock <= p.minimumStock');
    if (q.stock === 'in') qb.andWhere('p.currentStock > p.minimumStock');

    // Search: name, SKU, any part number, any barcode
    if (q.q) {
      qb.andWhere(
        `(p.name ILIKE :q OR p.sku ILIKE :q
          OR EXISTS (SELECT 1 FROM product_part_numbers pn WHERE pn.product_id = p.id AND pn.part_number ILIKE :q)
          OR EXISTS (SELECT 1 FROM product_barcodes b WHERE b.product_id = p.id AND b.barcode ILIKE :q))`,
        { q: `%${q.q}%` },
      );
    }
    // Vehicle filter: products that fit this model / brand
    if (q.vehicleModelId) {
      qb.andWhere('EXISTS (SELECT 1 FROM product_compatibilities c WHERE c.product_id = p.id AND c.vehicle_model_id = :vm)', { vm: q.vehicleModelId });
    } else if (q.vehicleBrandId) {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM product_compatibilities c JOIN vehicle_models vm ON vm.id = c.vehicle_model_id
                 WHERE c.product_id = p.id AND vm.vehicle_brand_id = :vb)`,
        { vb: q.vehicleBrandId },
      );
    }

    const page = q.page ?? 1;
    const limit = q.limit ?? 10;
    const [rows, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();
    await this.attachChildren(rows);
    return { items: rows.map((p) => toProductResponse(p, canSeeCost(user))), meta: buildMeta(total, page, limit) };
  }

  // Loads barcodes / part numbers / fitment for a list of products (3 simple queries)
  private async attachChildren(rows: Product[]) {
    if (!rows.length) return;
    const ids = rows.map((r) => r.id);
    const [barcodes, partNumbers, compat] = await Promise.all([
      this.barcodes.find({ where: { productId: In(ids) } }),
      this.partNumbers.find({ where: { productId: In(ids) } }),
      this.compat.find({ where: { productId: In(ids) }, relations: { vehicleModel: { brand: true } } }),
    ]);
    for (const r of rows) {
      r.barcodes = barcodes.filter((b) => b.productId === r.id);
      r.partNumbers = partNumbers.filter((x) => x.productId === r.id);
      r.compatibilities = compat.filter((c) => c.productId === r.id);
    }
  }

  async findOne(id: string, user: AuthenticatedUser) {
    const product = await this.products.findOne({ where: { id }, relations: { category: true, manufacturer: true, origin: true, unit: true } });
    if (!product) throw new NotFoundException('Product not found.');
    await this.attachChildren([product]);
    return toProductResponse(product, canSeeCost(user));
  }

  // Cards on top of the Inventory screen
  async stats(user: AuthenticatedUser) {
    const base = () => this.products.createQueryBuilder('p').where('p.isActive = true');
    // All four counts use the same active-product population and mutually exclusive
    // stock bands. `inStock` means quantity > 0 (including low stock), matching the
    // Inventory card helper text. `safe` means quantity > minimumStock.
    const total = await base().getCount();
    const out = await base().andWhere('p.currentStock <= 0').getCount();
    const low = await base().andWhere('p.currentStock > 0 AND p.currentStock <= p.minimumStock').getCount();
    const safe = await base().andWhere('p.currentStock > p.minimumStock').getCount();
    const value = await base()
      .select('COALESCE(SUM(p.currentStock * p.costPrice),0)', 'cost')
      .addSelect('COALESCE(SUM(p.currentStock * p.salePrice),0)', 'retail')
      .getRawOne();
    return {
      total, out, low, safe, inStock: safe + low,
      // Defensive invariant: these bands must always add up to total.
      countedTotal: safe + low + out,
      stockValueAtCost: canSeeCost(user) ? Number(value.cost) : null, // owner-only
      stockValueAtRetail: Number(value.retail),
    };
  }

  // Flat list for CSV download (needs data.export)
  async exportAll(user: AuthenticatedUser) {
    const rows = await this.products.find({ relations: { category: true, manufacturer: true, origin: true, unit: true }, order: { name: 'ASC' }, take: 5000 });
    await this.attachChildren(rows);
    return rows.map((p) => ({
      name: p.name, sku: p.sku, category: p.category.name, manufacturer: p.manufacturer?.name ?? '', origin: p.origin?.countryName ?? '',
      quality: p.quality, unit: p.unit.name, salePrice: p.salePrice, wholesalePrice: p.wholesalePrice ?? '',
      ...(canSeeCost(user) ? { costPrice: p.costPrice } : {}),
      currentStock: p.currentStock, minimumStock: p.minimumStock, rackLocation: p.rackLocation ?? '',
      barcodes: p.barcodes.map((b) => b.barcode).join(' | '), partNumbers: p.partNumbers.map((x) => x.partNumber).join(' | '),
      active: p.isActive ? 'Yes' : 'No',
    }));
  }

  // ------------------------------------------------------------ CREATE
  async create(dto: CreateProductDto, actor: RequestActor, user: AuthenticatedUser) {
    await this.checkDuplicates(dto.sku, dto.barcodes);
    await this.checkReferences(dto);

    const id = await this.ds.transaction(async (em) => {
      const product = await em.save(
        Product,
        em.create(Product, {
          name: dto.name, sku: dto.sku, categoryId: dto.categoryId, manufacturerId: dto.manufacturerId ?? null,
          originId: dto.originId ?? null, unitId: dto.unitId, quality: dto.quality, description: dto.description ?? null,
          salePrice: dto.salePrice, wholesalePrice: dto.wholesalePrice ?? null,
          costPrice: canSeeCost(user) ? dto.costPrice ?? 0 : 0, // ignored without cost.view
          minimumStock: dto.minimumStock ?? 0, rackLocation: dto.rackLocation ?? null,
        }),
      );
      await this.saveChildren(em, product.id, dto);

      // Opening stock becomes a stock movement, never a direct number
      if (dto.openingStock && dto.openingStock > 0) {
        await this.stock.applyMovement(em, { productId: product.id, type: 'OPENING', quantityChange: dto.openingStock, reason: 'Opening stock', actor });
      }
      await this.audit.log(
        { actor, action: 'CREATE', entityType: 'product', entityId: product.id, entityLabel: `${product.sku} - ${product.name}`, details: { sku: product.sku, salePrice: product.salePrice, openingStock: dto.openingStock ?? 0 } },
        em,
      );
      return product.id;
    });
    return this.findOne(id, user);
  }

  // ------------------------------------------------------------ UPDATE
  async update(id: string, dto: UpdateProductDto, actor: RequestActor, user: AuthenticatedUser) {
    const product = await this.products.findOne({ where: { id } });
    if (!product) throw new NotFoundException('Product not found.');
    if (dto.barcodes) await this.checkDuplicates(undefined, dto.barcodes, id);
    await this.checkReferences(dto);

    const fields = ['name', 'categoryId', 'manufacturerId', 'originId', 'unitId', 'quality', 'description', 'salePrice', 'wholesalePrice', 'minimumStock', 'rackLocation'] as const;
    const changes: Record<string, any> = {};
    for (const f of fields) if (dto[f] !== undefined) changes[f] = dto[f];
    if (canSeeCost(user) && dto.costPrice !== undefined) changes.costPrice = dto.costPrice;

    const before: Record<string, any> = {};
    Object.keys(changes).forEach((k) => (before[k] = (product as any)[k]));

    await this.ds.transaction(async (em) => {
      if (Object.keys(changes).length) await em.update(Product, id, changes);
      await this.saveChildren(em, id, dto, true);
      await this.audit.log(
        { actor, action: 'UPDATE', entityType: 'product', entityId: id, entityLabel: `${product.sku} - ${product.name}`, details: { changes: diffForAudit(before, changes) } },
        em,
      );
    });
    return this.findOne(id, user);
  }

  // DELETE = deactivate. Products with history are never really removed (SRS 3.7).
  async setActive(id: string, isActive: boolean, actor: RequestActor) {
    const product = await this.products.findOne({ where: { id } });
    if (!product) throw new NotFoundException('Product not found.');
    if (product.isActive === isActive) return { id, isActive };
    await this.ds.transaction(async (em) => {
      await em.update(Product, id, { isActive });
      await this.audit.log(
        { actor, action: isActive ? 'ACTIVATE' : 'DEACTIVATE', entityType: 'product', entityId: id, entityLabel: `${product.sku} - ${product.name}` },
        em,
      );
    });
    return { id, isActive };
  }

  // ------------------------------------------------------------ helpers
  // SKU and barcode must be unique (SRS 5.2)
  private async checkDuplicates(sku?: string, barcodes?: string[], exceptProductId?: string) {
    if (sku && (await this.products.exists({ where: { sku } }))) throw new ConflictException(`SKU "${sku}" already exists.`);
    if (!barcodes?.length) return;
    const clean = barcodes.map((b) => b.trim()).filter(Boolean);
    if (new Set(clean).size !== clean.length) throw new BadRequestException('The same barcode is entered twice.');
    const found = await this.barcodes.find({ where: { barcode: In(clean) } });
    const clash = found.find((b) => b.productId !== exceptProductId);
    if (clash) throw new ConflictException(`Barcode "${clash.barcode}" already belongs to another product.`);
  }

  private async checkReferences(dto: Partial<CreateProductDto>) {
    if (dto.categoryId && !(await this.ds.getRepository(Category).exists({ where: { id: dto.categoryId } }))) throw new BadRequestException('Selected category does not exist.');
    if (dto.unitId && !(await this.ds.getRepository(Unit).exists({ where: { id: dto.unitId } }))) throw new BadRequestException('Selected unit does not exist.');
  }

  // On update: if a list is sent, old rows are replaced by the new list
  private async saveChildren(em: EntityManager, productId: string, dto: Partial<CreateProductDto>, replace = false) {
    if (dto.barcodes) {
      if (replace) await em.delete(ProductBarcode, { productId });
      const list = dto.barcodes.map((b) => b.trim()).filter(Boolean);
      await em.save(ProductBarcode, list.map((barcode, i) => em.create(ProductBarcode, { productId, barcode, isPrimary: i === 0 })));
    }
    if (dto.partNumbers) {
      if (replace) await em.delete(ProductPartNumber, { productId });
      await em.save(ProductPartNumber, dto.partNumbers.map((p) => em.create(ProductPartNumber, { productId, partNumber: p.partNumber, numberType: p.numberType })));
    }
    if (dto.compatibilities) {
      if (replace) await em.delete(ProductCompatibility, { productId });
      await em.save(
        ProductCompatibility,
        dto.compatibilities.map((c) => em.create(ProductCompatibility, { productId, vehicleModelId: c.vehicleModelId, yearFrom: c.yearFrom ?? null, yearTo: c.yearTo ?? null, engine: c.engine ?? null, variant: c.variant ?? null })),
      );
    }
  }
}
