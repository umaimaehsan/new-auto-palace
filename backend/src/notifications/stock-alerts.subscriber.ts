import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntitySubscriberInterface, QueryRunner, TransactionCommitEvent, TransactionRollbackEvent } from 'typeorm';
import { NotificationsService } from './notifications.service';

export interface StockChange { name: string; before: number; after: number; minimum: number }

const KEY = 'napStockChanges';

/** Called by StockService inside the transaction. Nothing is sent until that transaction commits. */
export function recordStockChange(queryRunner: QueryRunner | undefined, change: StockChange) {
  if (!queryRunner?.isTransactionActive) return;
  (queryRunner.data[KEY] ??= []).push(change);
}

/** A part is reported only when it CROSSES a line, not on every sale while it is already low. */
export function stockAlertType({ before, after, minimum }: StockChange) {
  if (before > 0 && after <= 0) return 'out_of_stock' as const;
  if (before > minimum && after <= minimum && after > 0) return 'low_stock' as const;
  return null;
}

@Injectable()
export class StockAlertsSubscriber implements EntitySubscriberInterface {
  constructor(@InjectDataSource() ds: DataSource, private readonly notifications: NotificationsService) {
    ds.subscribers.push(this);
  }

  afterTransactionCommit({ queryRunner }: TransactionCommitEvent) {
    if (queryRunner.isTransactionActive) return; // inner save-point, wait for the outer commit
    const changes: StockChange[] = queryRunner.data[KEY] ?? [];
    delete queryRunner.data[KEY];
    for (const c of changes) {
      const type = stockAlertType(c);
      if (type) this.notifications.dispatch(() => this.notifications.notify({ type, params: { name: c.name, qty: String(c.after) }, url: '/inventory' }));
    }
  }

  afterTransactionRollback({ queryRunner }: TransactionRollbackEvent) {
    delete queryRunner.data[KEY];
  }
}
