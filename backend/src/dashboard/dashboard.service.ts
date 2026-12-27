import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user';
import { P } from '../common/constants/permissions';
import { todayInShop, round2 } from '../common/utils/money';
import { Sale, SaleItem } from '../sales/sales.entities';
import { SalesReturn } from '../sales/sales-return.entity';
import { ProductsService } from '../products/products.service';
import { CustomerLedgerService } from '../customers/customer-ledger.service';
import { SupplierLedgerService } from '../suppliers/supplier-ledger.service';
import { DashboardTask } from './dashboard-task.entity';
import { CreateDashboardTaskDto, UpdateDashboardTaskDto } from './dashboard.dto';

@Injectable()
export class DashboardService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(DashboardTask) private readonly tasks: Repository<DashboardTask>,
    private readonly products: ProductsService,
    private readonly customerLedger: CustomerLedgerService,
    private readonly supplierLedger: SupplierLedgerService,
  ) {}

  async summary(user: AuthenticatedUser) {
    const today = todayInShop();
    let sales: any = null;
    if (user.permissions.includes(P.SALE_VIEW)) {
      const grossRow = await this.ds.getRepository(Sale).createQueryBuilder('s')
        .select('COALESCE(SUM(s.total), 0)', 'gross')
        .addSelect('COUNT(s.id)', 'count')
        .where('s.saleDate = :today AND s.status = :status', { today, status: 'posted' })
        .getRawOne();
      const itemsRow = await this.ds.getRepository(SaleItem).createQueryBuilder('i')
        .innerJoin(Sale, 's', 's.id = i.saleId')
        .select('COALESCE(SUM(i.quantity), 0)', 'quantity')
        .where('s.saleDate = :today AND s.status = :status', { today, status: 'posted' })
        .getRawOne();
      const returnsRow = await this.ds.getRepository(SalesReturn).createQueryBuilder('r')
        .select('COALESCE(SUM(r.total), 0)', 'total')
        .where('r.returnDate = :today', { today })
        .getRawOne();
      const gross = Number(grossRow.gross);
      const returns = Number(returnsRow.total);
      sales = {
        gross: round2(gross),
        returns: round2(returns),
        net: round2(gross - returns),
        itemsSold: Number(itemsRow.quantity),
        invoiceCount: Number(grossRow.count),
      };
    }

    const stock = user.permissions.includes(P.INVENTORY_VIEW)
      ? await this.products.stats(user)
      : null;
    const receivables = user.permissions.includes(P.CUSTOMER_LEDGER_VIEW)
      ? await this.customerLedger.receivableSummary()
      : null;
    const payables = user.permissions.includes(P.SUPPLIER_LEDGER_VIEW)
      ? await this.supplierLedger.payableSummary()
      : null;

    return { date: today, sales, stock, receivables, payables };
  }

  /** Posted sales and returns for each of the last 7 shop days, grouped in SQL (no invoice limit). */
  async dailySales(user: AuthenticatedUser) {
    if (!user.permissions.includes(P.SALE_VIEW)) throw new ForbiddenException('You cannot view sales.');
    const end = new Date(`${todayInShop()}T00:00:00Z`);
    const days = Array.from({ length: 7 }, (_, i) => new Date(end.getTime() - (6 - i) * 86400000).toISOString().slice(0, 10));
    const range = { from: days[0], to: days[6], status: 'posted' };

    const sales = await this.ds.getRepository(Sale).createQueryBuilder('s')
      .select("TO_CHAR(s.saleDate, 'YYYY-MM-DD')", 'day')
      .addSelect('COALESCE(SUM(s.total), 0)', 'total')
      .addSelect('COUNT(s.id)', 'count')
      .where('s.saleDate BETWEEN :from AND :to AND s.status = :status', range)
      .groupBy('s.saleDate')
      .getRawMany();
    const returns = await this.ds.getRepository(SalesReturn).createQueryBuilder('r')
      .select("TO_CHAR(r.returnDate, 'YYYY-MM-DD')", 'day')
      .addSelect('COALESCE(SUM(r.total), 0)', 'total')
      .where('r.returnDate BETWEEN :from AND :to', range)
      .groupBy('r.returnDate')
      .getRawMany();

    return days.map((date) => {
      const s = sales.find((row) => row.day === date);
      const gross = Number(s?.total ?? 0);
      const returned = Number(returns.find((row) => row.day === date)?.total ?? 0);
      return { date, gross: round2(gross), returns: round2(returned), net: round2(gross - returned), invoiceCount: Number(s?.count ?? 0) };
    });
  }

  async listTasks(user: AuthenticatedUser) {
    return this.tasks.find({
      where: { createdById: user.id },
      order: { status: 'ASC', dueDate: 'ASC', createdAt: 'DESC' },
    });
  }

  async createTask(dto: CreateDashboardTaskDto, user: AuthenticatedUser) {
    const title = dto.title.trim();
    if (!title) throw new BadRequestException('Task title is required.');
    return this.tasks.save(this.tasks.create({
      title,
      description: dto.description?.trim() || null,
      dueDate: dto.dueDate || null,
      status: 'pending',
      createdById: user.id,
      createdByUsername: user.username,
      completedAt: null,
      completedByUsername: null,
    }));
  }

  async updateTask(id: string, dto: UpdateDashboardTaskDto, user: AuthenticatedUser) {
    const task = await this.ownedTask(id, user);
    if (dto.title !== undefined) {
      const title = dto.title.trim();
      if (!title) throw new BadRequestException('Task title is required.');
      task.title = title;
    }
    if (dto.description !== undefined) task.description = dto.description?.trim() || null;
    if (dto.dueDate !== undefined) task.dueDate = dto.dueDate || null;
    if (dto.status !== undefined) {
      task.status = dto.status;
      task.completedAt = dto.status === 'completed' ? new Date() : null;
      task.completedByUsername = dto.status === 'completed' ? user.username : null;
    }
    return this.tasks.save(task);
  }

  async completeTask(id: string, user: AuthenticatedUser) {
    const task = await this.ownedTask(id, user);
    task.status = 'completed';
    task.completedAt = new Date();
    task.completedByUsername = user.username;
    return this.tasks.save(task);
  }

  private async ownedTask(id: string, user: AuthenticatedUser) {
    const task = await this.tasks.findOne({ where: { id, createdById: user.id } });
    if (!task) throw new NotFoundException('Task not found.');
    return task;
  }
}
