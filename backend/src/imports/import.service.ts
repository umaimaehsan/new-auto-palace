import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { Product, ProductBarcode, ProductPartNumber, QUALITIES } from '../products/product.entities';
import { Category, Manufacturer, Origin, Unit } from '../catalog/catalog.entities';
import { ImportBatch } from './import-batch.entity';
import { StockService } from '../stock/stock.service';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser, RequestActor } from '../common/interfaces/authenticated-user';
import { P } from '../common/constants/permissions';

export interface CleanRow {
  name: string; sku: string; category: string; manufacturer?: string; origin?: string; quality: string; unit: string;
  salePrice: number; wholesalePrice?: number; costPrice: number; minimumStock: number; rackLocation?: string;
  barcode?: string; partNumber?: string; openingStock: number;
}
export interface RowResult { row: number; status: 'ok' | 'duplicate' | 'error'; messages: string[]; sku: string; name: string; clean?: CleanRow }

const text = (v: any) => (v === undefined || v === null ? '' : String(v).trim());
const num = (v: any) => (text(v) === '' ? undefined : Number(text(v).replace(/,/g, '')));

@Injectable()
export class ImportService {
  constructor(
    @InjectDataSource() private ds: DataSource,
    @InjectRepository(Product) private products: Repository<Product>,
    @InjectRepository(ProductBarcode) private barcodes: Repository<ProductBarcode>,
    @InjectRepository(ImportBatch) private batches: Repository<ImportBatch>,
    private stock: StockService,
    private audit: AuditService,
  ) {}

  // Step 1: check every row, change nothing
  async preview(rows: Record<string, any>[], user: AuthenticatedUser) {
    const results = await this.validate(rows, user);
    const count = (s: string) => results.filter((r) => r.status === s).length;
    return {
      total: results.length,
      valid: count('ok'),
      duplicates: count('duplicate'),
      errors: count('error'),
      // only problem rows are sent back (max 200), the screen shows them in a table
      flagged: results.filter((r) => r.status !== 'ok').slice(0, 200).map((r) => ({ row: r.row, status: r.status, messages: r.messages, sku: r.sku, name: r.name })),
    };
  }

  // Step 2: save the valid rows in ONE transaction. Existing products are never overwritten.
  async commit(rows: Record<string, any>[], fileName: string, actor: RequestActor, user: AuthenticatedUser) {
    const results = await this.validate(rows, user);
    const good = results.filter((r) => r.status === 'ok');

    await this.ds.transaction(async (em) => {
      const cache = new Map<string, string>(); // "category:brakes" -> id
      for (const r of good) {
        const c = r.clean!;
        const product = await em.save(
          Product,
          em.create(Product, {
            name: c.name, sku: c.sku, quality: c.quality, salePrice: c.salePrice, wholesalePrice: c.wholesalePrice ?? null,
            costPrice: c.costPrice, minimumStock: c.minimumStock, rackLocation: c.rackLocation ?? null,
            categoryId: await this.findOrCreate(em, cache, Category, 'name', c.category),
            unitId: await this.findOrCreate(em, cache, Unit, 'name', c.unit),
            manufacturerId: c.manufacturer ? await this.findOrCreate(em, cache, Manufacturer, 'name', c.manufacturer) : null,
            originId: c.origin ? await this.findOrCreate(em, cache, Origin, 'countryName', c.origin) : null,
          }),
        );
        if (c.barcode) await em.save(ProductBarcode, em.create(ProductBarcode, { productId: product.id, barcode: c.barcode, isPrimary: true }));
        if (c.partNumber) await em.save(ProductPartNumber, em.create(ProductPartNumber, { productId: product.id, partNumber: c.partNumber, numberType: 'OEM' }));
        if (c.openingStock > 0) {
          await this.stock.applyMovement(em, { productId: product.id, type: 'OPENING', quantityChange: c.openingStock, reason: 'Opening stock (bulk import)', referenceType: 'import', actor });
        }
      }
      const batch = await em.save(
        ImportBatch,
        em.create(ImportBatch, { fileName: fileName || 'import.csv', totalRows: results.length, imported: good.length, skipped: results.length - good.length, userId: actor.id, username: actor.username }),
      );
      await this.audit.log(
        { actor, action: 'IMPORT', entityType: 'product', entityId: batch.id, entityLabel: batch.fileName, details: { total: results.length, imported: good.length, skipped: results.length - good.length } },
        em,
      );
    });
    return { total: results.length, imported: good.length, skipped: results.length - good.length };
  }

  history() {
    return this.batches.find({ order: { createdAt: 'DESC' }, take: 10 });
  }

  // ------------------------------------------------------------ checking rows
  private async validate(rows: Record<string, any>[], user: AuthenticatedUser): Promise<RowResult[]> {
    const showCost = user.permissions.includes(P.COST_VIEW);

    // What already exists in the database
    const skus = rows.map((r) => text(r.sku)).filter(Boolean);
    const codes = rows.map((r) => text(r.barcode)).filter(Boolean);
    const dbSkus = new Set((await this.products.find({ where: { sku: In(skus) }, select: { sku: true } })).map((p) => p.sku));
    const dbCodes = new Set((await this.barcodes.find({ where: { barcode: In(codes) } })).map((b) => b.barcode));
    const seenSkus = new Set<string>();
    const seenCodes = new Set<string>();

    return rows.map((raw, i) => {
      const messages: string[] = [];
      let duplicate = false;
      const sku = text(raw.sku);
      const name = text(raw.name);
      const quality = text(raw.quality) || 'Aftermarket';
      const salePrice = num(raw.salePrice);
      const wholesalePrice = num(raw.wholesalePrice);
      const costPrice = num(raw.costPrice);
      const minimumStock = num(raw.minimumStock);
      const openingStock = num(raw.openingStock);
      const barcode = text(raw.barcode);

      if (name.length < 2) messages.push('Product name is missing.');
      if (!/^[A-Za-z0-9._/-]{2,40}$/.test(sku)) messages.push('SKU is missing or has invalid characters.');
      if (!text(raw.category)) messages.push('Category is missing.');
      if (salePrice === undefined || Number.isNaN(salePrice) || salePrice < 0) messages.push('Sale price must be a number (0 or more).');
      if (!QUALITIES.includes(quality)) messages.push(`Quality must be ${QUALITIES.join(', ')}.`);
      for (const [label, v] of [['Wholesale price', wholesalePrice], ['Cost price', costPrice], ['Minimum stock', minimumStock], ['Opening stock', openingStock]] as const) {
        if (v !== undefined && (Number.isNaN(v) || v < 0)) messages.push(`${label} must be a number (0 or more).`);
      }

      for (const [label, value] of [['Minimum stock', minimumStock], ['Opening stock', openingStock]] as const) {
        if (value !== undefined && !Number.isSafeInteger(value)) messages.push(`${label} must be a whole number.`);
      }

      // Duplicate rule: never merge or overwrite, just skip (SRS 8.2)
      if (sku && (dbSkus.has(sku) || seenSkus.has(sku))) { duplicate = true; messages.push(`SKU "${sku}" already exists.`); }
      if (barcode && (dbCodes.has(barcode) || seenCodes.has(barcode))) { duplicate = true; messages.push(`Barcode "${barcode}" already exists.`); }
      if (sku) seenSkus.add(sku);
      if (barcode) seenCodes.add(barcode);

      const hasError = messages.length > 0 && !duplicate;
      const status: RowResult['status'] = hasError ? 'error' : duplicate ? 'duplicate' : 'ok';
      const result: RowResult = { row: i + 1, status, messages, sku, name };
      if (status === 'ok') {
        result.clean = {
          name, sku, category: text(raw.category), manufacturer: text(raw.manufacturer) || undefined, origin: text(raw.origin) || undefined,
          quality, unit: text(raw.unit) || 'Piece', salePrice: salePrice!, wholesalePrice,
          costPrice: showCost ? costPrice ?? 0 : 0, // cost ignored without cost.view
          minimumStock: minimumStock ?? 0, rackLocation: text(raw.rackLocation) || undefined,
          barcode: barcode || undefined, partNumber: text(raw.partNumber) || undefined, openingStock: openingStock ?? 0,
        };
      }
      return result;
    });
  }

  // Finds a lookup row by name (any letter case) or creates it
  private async findOrCreate(em: EntityManager, cache: Map<string, string>, entity: any, field: string, value: string) {
    const key = `${field}:${entity.name}:${value.toLowerCase()}`;
    if (cache.has(key)) return cache.get(key)!;
    const repo = em.getRepository(entity);
    const found: any = await repo.createQueryBuilder('x').where(`LOWER(x.${field}) = LOWER(:v)`, { v: value }).getOne();
    let id: string = found?.id;
    if (!id) {
      const data: any = { [field]: value };
      if (entity === Unit) data.abbreviation = value.slice(0, 4).toLowerCase();
      const saved: any = await repo.save(repo.create(data));
      id = saved.id;
    }
    cache.set(key, id);
    return id;
  }
}
