import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Product } from '../products/product.entities';
import { MovementType, StockMovement } from './stock-movement.entity';
import { AuditService } from '../audit/audit.service';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { recordStockChange } from '../notifications/stock-alerts.subscriber';
import { buildMeta } from '../common/utils/paginate';
import { AdjustStockDto, QueryMovementsDto } from './stock.dto';

export interface MovementInput {
  productId: string;
  type: MovementType;
  quantityChange: number; // + in, - out
  reason?: string;
  referenceType?: string;
  referenceId?: string;
  actor: RequestActor;
}

const REASONS: Record<string, string> = {
  COUNT_CORRECTION: 'Physical stock count correction',
  DAMAGE: 'Damaged / scrapped',
  LOSS: 'Lost / shortage',
  DATA_ENTRY_FIX: 'Data entry fix',
};

@Injectable()
export class StockService {
  constructor(
    @InjectDataSource() private ds: DataSource,
    @InjectRepository(StockMovement) private movements: Repository<StockMovement>,
    private audit: AuditService,
  ) {}

  /**
   * THE only place that changes product stock (BR-09).
   * Always call it inside a transaction (pass the `em`). Purchases and sales in later modules reuse it.
   */
  async applyMovement(em: EntityManager, input: MovementInput) {
    // Lock the product row so two cashiers cannot change the same stock at the same time.
    const product = await em.findOne(Product, { where: { id: input.productId }, lock: { mode: 'pessimistic_write' } });
    if (!product) throw new NotFoundException('Product not found.');

    const before = product.currentStock;
    const after = Math.round((before + input.quantityChange) * 1000) / 1000;
    // A manual exact count can reconcile an old fractional balance. Never round history.
    if (!Number.isSafeInteger(after) || (!Number.isSafeInteger(input.quantityChange) && !['MANUAL_IN', 'MANUAL_OUT', 'DAMAGE', 'LOSS'].includes(input.type))) {
      throw new BadRequestException('Stock must be a whole number. Use Set with a verified physical count for legacy stock.');
    }
    if (after < 0) {
      // Negative stock is not allowed by default (SRS BR-03)
      throw new BadRequestException(`Not enough stock for "${product.name}". Available: ${before}.`);
    }

    await em.update(Product, product.id, { currentStock: after });
    recordStockChange(em.queryRunner, { name: product.name, before, after, minimum: product.minimumStock });
    return em.save(
      StockMovement,
      em.create(StockMovement, {
        productId: product.id,
        movementType: input.type,
        quantityChange: input.quantityChange,
        quantityBefore: before,
        quantityAfter: after,
        referenceType: input.referenceType ?? null,
        referenceId: input.referenceId ?? null,
        reason: input.reason ?? null,
        userId: input.actor.id,
        username: input.actor.username,
        workstation: input.actor.workstation,
      }),
    );
  }

  // Manual adjustment screen: increase / decrease / set exact quantity.
  async adjust(dto: AdjustStockDto, actor: RequestActor) {
    const reasonText = `${REASONS[dto.reasonCode]}${dto.notes ? ` - ${dto.notes}` : ''}`;

    return this.ds.transaction(async (em) => {
      const product = await em.findOne(Product, { where: { id: dto.productId }, lock: { mode: 'pessimistic_write' } });
      if (!product) throw new NotFoundException('Product not found.');

      if (!Number.isSafeInteger(dto.quantity)) throw new BadRequestException('Quantity must be a whole number.');
      let change = dto.quantity;
      if (dto.mode === 'decrease') change = -dto.quantity;
      if (dto.mode === 'set') change = dto.quantity - product.currentStock;
      if (change === 0) throw new BadRequestException('Nothing to change: the quantity is already the same.');
      if (dto.mode !== 'set' && dto.quantity <= 0) throw new BadRequestException('Quantity must be more than 0.');

      // Damage / loss always reduce stock
      let type: MovementType = change > 0 ? 'MANUAL_IN' : 'MANUAL_OUT';
      if (change < 0 && dto.reasonCode === 'DAMAGE') type = 'DAMAGE';
      if (change < 0 && dto.reasonCode === 'LOSS') type = 'LOSS';

      const movement = await this.applyMovement(em, { productId: product.id, type, quantityChange: change, reason: reasonText, actor });
      await this.audit.log(
        {
          actor, action: 'STOCK_ADJUST', entityType: 'product', entityId: product.id, entityLabel: `${product.sku} - ${product.name}`,
          details: { type, change, before: movement.quantityBefore, after: movement.quantityAfter, reason: reasonText },
        },
        em,
      );
      return movement;
    });
  }

  async findMovements(q: QueryMovementsDto) {
    const qb = this.movements.createQueryBuilder('m').leftJoinAndSelect('m.product', 'p').orderBy('m.createdAt', 'DESC');
    if (q.productId) qb.andWhere('m.productId = :pid', { pid: q.productId });
    if (q.type) qb.andWhere('m.movementType = :type', { type: q.type });
    if (q.group === 'manual') qb.andWhere("m.movementType IN ('MANUAL_IN','MANUAL_OUT')");
    if (q.group === 'damage') qb.andWhere("m.movementType IN ('DAMAGE','LOSS')");
    if (q.from) qb.andWhere('m.createdAt >= :from', { from: new Date(q.from) });
    if (q.to) {
      const to = new Date(q.to);
      to.setUTCHours(23, 59, 59, 999);
      qb.andWhere('m.createdAt <= :to', { to });
    }
    if (q.q) qb.andWhere('(p.name ILIKE :q OR p.sku ILIKE :q OR m.reason ILIKE :q)', { q: `%${q.q}%` });

    const page = q.page ?? 1;
    const limit = q.limit ?? 15;
    const [items, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();
    return {
      items: items.map((m) => ({ ...m, product: { id: m.product.id, name: m.product.name, sku: m.product.sku, rackLocation: m.product.rackLocation } })),
      meta: buildMeta(total, page, limit),
    };
  }

  // Numbers for the 4 cards on top of the movements screen.
  async summary() {
    const since24h = new Date(Date.now() - 24 * 3600 * 1000);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(startOfDay.getFullYear(), startOfDay.getMonth(), 1);

    const last24 = await this.movements
      .createQueryBuilder('m')
      .select('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(CASE WHEN m.quantityChange > 0 THEN 1 ELSE 0 END),0)', 'ins')
      .addSelect('COALESCE(SUM(CASE WHEN m.quantityChange < 0 THEN 1 ELSE 0 END),0)', 'outs')
      .where('m.createdAt >= :since24h', { since24h })
      .getRawOne();
    const adjToday = await this.movements
      .createQueryBuilder('m')
      .where("m.movementType IN ('MANUAL_IN','MANUAL_OUT','DAMAGE','LOSS')")
      .andWhere('m.createdAt >= :startOfDay', { startOfDay })
      .getCount();
    const damaged = await this.movements
      .createQueryBuilder('m')
      .select('COALESCE(SUM(ABS(m.quantityChange)),0)', 'units')
      .where("m.movementType IN ('DAMAGE','LOSS')")
      .andWhere('m.createdAt >= :startOfMonth', { startOfMonth })
      .getRawOne();
    return {
      movements24h: Number(last24.count),
      in24h: Number(last24.ins),
      out24h: Number(last24.outs),
      adjustmentsToday: adjToday,
      damagedUnitsThisMonth: Number(damaged.units),
    };
  }
}
