import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Product } from '../products/product.entities';
import { Sale, SaleItem } from '../sales/sales.entities';
import { Customer } from '../customers/customer.entities';
import { CustomerLedgerEntry } from '../customers/customer.entities';
import { SupplierLedgerEntry, SupplierPayment } from '../suppliers/supplier.entities';
import { DiscountApprovalRequest } from './approval-request.entity';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser, RequestActor } from '../common/interfaces/authenticated-user';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class BusinessInsightsService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(DiscountApprovalRequest) private readonly approvals: Repository<DiscountApprovalRequest>,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async stockForecast() {
    const products = await this.ds.getRepository(Product).find({ where: { isActive: true }, order: { name: 'ASC' } });
    const since = new Date(); since.setDate(since.getDate() - 30);
    const raw = await this.ds.getRepository(SaleItem).createQueryBuilder('i')
      .innerJoin(Sale, 's', 's.id = i.sale_id')
      .select('i.product_id', 'productId').addSelect('SUM(i.quantity)', 'unitsSold')
      .where('s.status = :status', { status: 'posted' }).andWhere('s.sale_date >= :since', { since: since.toISOString().slice(0, 10) })
      .groupBy('i.product_id').getRawMany();
    const sales = new Map(raw.map(r => [r.productId, Number(r.unitsSold || 0)]));
    const rows = products.map(p => {
      const sold30 = sales.get(p.id) || 0; const daily = sold30 / 30;
      const stock = Number(p.currentStock); const days = daily > 0 ? stock / daily : null;
      const reorder = Math.max(0, Math.ceil(daily * 30 + Number(p.minimumStock) - stock));
      return { id: p.id, name: p.name, sku: p.sku, currentStock: stock, minimumStock: Number(p.minimumStock), sold30Days: sold30, averageDailySales: Number(daily.toFixed(2)), daysUntilStockout: days === null ? null : Number(days.toFixed(1)), suggestedReorderQuantity: reorder, status: stock <= Number(p.minimumStock) ? 'reorder-now' : days !== null && days <= 14 ? 'at-risk' : 'healthy', movement: sold30 >= 15 ? 'fast' : sold30 === 0 ? 'no-sales' : 'slow' };
    });
    return { periodDays: 30, items: rows.sort((a,b) => (a.daysUntilStockout ?? 999999) - (b.daysUntilStockout ?? 999999)), summary: { total: rows.length, outOfStock: rows.filter(r => r.currentStock <= 0).length, lowStock: rows.filter(r => r.currentStock > 0 && r.currentStock <= r.minimumStock).length, safeStock: rows.filter(r => r.currentStock > r.minimumStock).length, atRisk: rows.filter(r => r.status !== 'healthy').length, fastMoving: rows.filter(r => r.movement === 'fast').length, slowMoving: rows.filter(r => r.movement === 'slow').length, noSales: rows.filter(r => r.movement === 'no-sales').length } };
  }

  async analytics(user: AuthenticatedUser) {
    const since = new Date(); since.setDate(since.getDate() - 29);
    const sales = await this.ds.getRepository(Sale).createQueryBuilder('s')
      .select('s.sale_date', 'date').addSelect('COUNT(s.id)', 'orders').addSelect('COALESCE(SUM(s.total),0)', 'revenue').addSelect('COALESCE(SUM(s.discount),0)', 'discounts')
      .where('s.status = :status', { status: 'posted' }).andWhere('s.sale_date >= :since', { since: since.toISOString().slice(0,10) })
      .groupBy('s.sale_date').orderBy('s.sale_date', 'ASC').getRawMany();
    const [totals, best, customers, suppliers, supplierPayments, weeklySales, monthlySales] = await Promise.all([
      this.ds.getRepository(Sale).createQueryBuilder('s').select('COUNT(s.id)', 'orders').addSelect('COALESCE(SUM(s.total),0)', 'revenue').addSelect('COALESCE(SUM(s.discount),0)', 'discounts').where('s.status = :status', {status:'posted'}).andWhere('s.sale_date >= :since',{since:since.toISOString().slice(0,10)}).getRawOne(),
      this.ds.getRepository(SaleItem).createQueryBuilder('i').innerJoin(Sale,'s','s.id=i.sale_id').select('i.product_name','name').addSelect('SUM(i.quantity)','quantity').addSelect('SUM(i.line_total)','revenue').where('s.status = :status',{status:'posted'}).andWhere('s.sale_date >= :since',{since:since.toISOString().slice(0,10)}).groupBy('i.product_name').orderBy('SUM(i.quantity)','DESC').limit(8).getRawMany(),
      this.ds.getRepository(CustomerLedgerEntry).createQueryBuilder('l').select('COUNT(DISTINCT l.customer_id)','count').addSelect('COALESCE(SUM(l.debit-l.credit),0)','netBalance').getRawOne(),
      this.ds.getRepository(SupplierLedgerEntry).createQueryBuilder('l').select('COUNT(DISTINCT l.supplier_id)','count').addSelect('COALESCE(SUM(l.credit-l.debit),0)','netBalance').getRawOne(),
      this.ds.getRepository(SupplierPayment).createQueryBuilder('p').select('COUNT(p.id)','count').addSelect('COALESCE(SUM(p.amount),0)','amount').where('p.payment_date >= :since',{since:since.toISOString().slice(0,10)}).getRawOne(),
      this.ds.getRepository(Sale).createQueryBuilder('s').select("date_trunc('week', s.sale_date::timestamp)::date",'period').addSelect('COUNT(s.id)','orders').addSelect('COALESCE(SUM(s.total),0)','revenue').where('s.status = :status',{status:'posted'}).andWhere("s.sale_date >= CURRENT_DATE - INTERVAL '12 weeks'").groupBy("date_trunc('week', s.sale_date::timestamp)::date").orderBy('period','ASC').getRawMany(),
      this.ds.getRepository(Sale).createQueryBuilder('s').select("date_trunc('month', s.sale_date::timestamp)::date",'period').addSelect('COUNT(s.id)','orders').addSelect('COALESCE(SUM(s.total),0)','revenue').where('s.status = :status',{status:'posted'}).andWhere("s.sale_date >= CURRENT_DATE - INTERVAL '12 months'").groupBy("date_trunc('month', s.sale_date::timestamp)::date").orderBy('period','ASC').getRawMany(),
    ]);
    let grossProfitEstimate: number | undefined;
    let grossMarginPercent: number | undefined;
    if (user.permissions.includes('profit.view')) {
      const profit = await this.ds.getRepository(SaleItem).createQueryBuilder('i')
        .innerJoin(Sale, 's', 's.id = i.sale_id').innerJoin(Product, 'p', 'p.id = i.product_id')
        .select(`COALESCE(SUM(i.line_total - (p.cost_price * i.quantity) - CASE WHEN s.subtotal > 0 THEN (s.discount * i.line_total / s.subtotal) ELSE 0 END),0)`, 'grossProfit')
        .where('s.status = :status', {status:'posted'}).andWhere('s.sale_date >= :since',{since:since.toISOString().slice(0,10)}).getRawOne();
      grossProfitEstimate = Number(profit?.grossProfit || 0);
      grossMarginPercent = Number(totals?.revenue) > 0 ? grossProfitEstimate / Number(totals.revenue) * 100 : 0;
    }
    return { periodDays: 30, totals: { orders: Number(totals?.orders || 0), revenue: Number(totals?.revenue || 0), discounts: Number(totals?.discounts || 0), averageOrderValue: Number(totals?.orders) ? Number(totals.revenue) / Number(totals.orders) : 0, ...(grossProfitEstimate === undefined ? {} : { grossProfitEstimate, grossMarginPercent }) }, salesTrend: sales.map(r=>({date:r.date,orders:Number(r.orders),revenue:Number(r.revenue),discounts:Number(r.discounts)})), weeklySales: weeklySales.map(r=>({period:r.period,orders:Number(r.orders),revenue:Number(r.revenue)})), monthlySales: monthlySales.map(r=>({period:r.period,orders:Number(r.orders),revenue:Number(r.revenue)})), bestSellingProducts: best.map(r=>({name:r.name,quantity:Number(r.quantity),revenue:Number(r.revenue)})), receivables: { customers: Number(customers?.count || 0), netBalance: Number(customers?.netBalance || 0) }, payables: { suppliers: Number(suppliers?.count || 0), netBalance: Number(suppliers?.netBalance || 0) }, supplierPayments30Days: { count:Number(supplierPayments?.count || 0), amount:Number(supplierPayments?.amount || 0) } };
  }

  async loyalty(customerId?: string) {
    const repo = this.ds.getRepository(Sale);
    const qb = repo.createQueryBuilder('s').innerJoin(Customer, 'c', 'c.id=s.customer_id').select('c.id','customerId').addSelect('c.name','name').addSelect('c.code','code').addSelect('c.email','email').addSelect('COUNT(s.id)','orders').addSelect('COALESCE(SUM(s.total),0)','spend').where('s.status = :status',{status:'posted'}).groupBy('c.id').addGroupBy('c.name').addGroupBy('c.code').addGroupBy('c.email');
    if (customerId) qb.andWhere('c.id = :customerId',{customerId});
    const rows = await qb.orderBy('SUM(s.total)','DESC').getRawMany();
    return rows.map(r => { const spend=Number(r.spend||0); const points=Math.floor(spend/100); const tier=points>=5000?'Platinum':points>=2000?'Gold':points>=500?'Silver':'Member'; return { customerId:r.customerId,name:r.name,code:r.code,email:r.email,orders:Number(r.orders),lifetimeSpend:spend,points,tier,rewardEligible:points>=500 }; });
  }

  async customerPurchaseHistory(customerId: string) {
    const customer = await this.ds.getRepository(Customer).findOne({ where: { id: customerId } });
    if (!customer) throw new NotFoundException('Customer not found.');
    const sales = await this.ds.getRepository(Sale).find({ where: { customerId, status: 'posted' }, order: { saleDate: 'DESC', createdAt: 'DESC' }, take: 30 });
    return sales.map(s => ({ id:s.id, invoiceNumber:s.invoiceNumber, saleDate:s.saleDate, total:Number(s.total), discount:Number(s.discount), paidAmount:Number(s.paidAmount), balanceDue:Number(s.total)-Number(s.paidAmount) }));
  }

  async createApproval(dto: { subtotal:number; discountType:'amount'|'percentage'; discountValue:number; reason:string }, actor: RequestActor) {
    if (!actor.id || !actor.username) throw new ForbiddenException();
    if (!Number.isFinite(dto.subtotal) || dto.subtotal <= 0 || !Number.isFinite(dto.discountValue) || dto.discountValue <= 0 || dto.discountValue > (dto.discountType==='percentage'?100:dto.subtotal) || !dto.reason?.trim()) throw new BadRequestException('Enter a valid subtotal, discount and reason.');
    const row=this.approvals.create({ requestedById:actor.id, requestedByUsername:actor.username, subtotal:dto.subtotal, discountType:dto.discountType, discountValue:dto.discountValue, reason:dto.reason.trim(), status:'pending' });
    const saved = await this.approvals.save(row);
    await this.audit.log({ actor, action: 'REQUEST', entityType: 'discount_approval', entityId: saved.id, entityLabel: `${saved.discountValue} ${saved.discountType}`, details: { subtotal: saved.subtotal, reason: saved.reason } });
    this.notifications.dispatch(() => this.notifications.notify({ type: 'approval', params: { username: saved.requestedByUsername }, url: '/business-insights', dedupeKey: `discount-approval:${saved.id}` }));
    return saved;
  }
  async listApprovals(user: AuthenticatedUser) {
    return this.approvals.find({ where: user.permissions.includes('approval.manage') ? {} : { requestedById:user.id }, order:{createdAt:'DESC'}, take:100 });
  }
  async reviewApproval(id:string, approved:boolean, note:string|undefined, actor:RequestActor) {
    // Serialize reviews of the same request and save the audit record in the same transaction.
    return this.ds.transaction(async (em) => {
      const repo = em.getRepository(DiscountApprovalRequest);
      const row = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!row) throw new NotFoundException('Approval request not found.');
      if (row.status !== 'pending') throw new BadRequestException('This request has already been reviewed.');
      if (row.requestedById === actor.id) throw new ForbiddenException('You cannot approve or reject your own request.');
      row.status = approved ? 'approved' : 'rejected';
      row.reviewedById = actor.id;
      row.reviewedByUsername = actor.username;
      row.reviewNote = note?.trim() || null;
      const saved = await repo.save(row);
      await this.audit.log({ actor, action: approved ? 'APPROVE' : 'REJECT', entityType: 'discount_approval', entityId: id, entityLabel: `${row.discountValue} ${row.discountType}`, details: { requestedBy: row.requestedByUsername, reason: row.reason, note: row.reviewNote } }, em);
      return saved;
    });
  }
  async validateAndUseApproval(id:string, subtotal:number, discountType:string, discountValue:number, actor:RequestActor, saleId:string, manager:any) {
    const repo=manager.getRepository(DiscountApprovalRequest);
    const row=await repo.findOne({where:{id},lock:{mode:'pessimistic_write'}});
    if(!row || row.status!=='approved' || row.requestedById!==actor.id) throw new ForbiddenException('A valid manager-approved discount request is required.');
    if (Date.now() - new Date(row.createdAt).getTime() > 24 * 60 * 60 * 1000) throw new BadRequestException('This approval request has expired. Please request approval again.');
    if(Math.round(Number(row.subtotal)*100)!==Math.round(subtotal*100) || row.discountType!==discountType || Math.round(Number(row.discountValue)*100)!==Math.round(discountValue*100)) throw new BadRequestException('The approved discount does not match this sale.');
    row.status='used'; row.saleId=saleId; await repo.save(row);
  }
}
