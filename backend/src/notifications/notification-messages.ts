import { P } from '../common/constants/permissions';
import { NotificationType } from './notification.entities';

/** Who may receive each kind. Checked when sending AND when listing, so a role change takes effect at once. */
export const NOTIFICATION_PERMISSION: Record<NotificationType, string> = {
  sale: P.SALE_VIEW,
  low_stock: P.INVENTORY_VIEW,
  out_of_stock: P.INVENTORY_VIEW,
  over_limit: P.CUSTOMER_LEDGER_VIEW,
  tasks_due: P.DASHBOARD_VIEW,
  approval: P.APPROVAL_MANAGE,
};

// Never add cost or profit values to these templates.
const TEXT: Record<'en' | 'ur', Record<NotificationType, [string, string]>> = {
  en: {
    sale: ['Sale completed', '{invoice}: Rs. {total}'],
    low_stock: ['Low stock', '{name}: {qty} left'],
    out_of_stock: ['Out of stock', '{name}'],
    over_limit: ['Customer over credit limit', '{name} owes Rs. {balance} (limit Rs. {limit})'],
    tasks_due: ['Tasks due today', '{count} to-do item(s) are due today'],
    approval: ['Discount approval requested', '{username} requested a discount review'],
  },
  ur: {
    sale: ['فروخت مکمل', '{invoice}: {total} روپے'],
    low_stock: ['کم اسٹاک', '{name}: {qty} باقی'],
    out_of_stock: ['اسٹاک ختم', '{name}'],
    over_limit: ['گاہک ادھار کی حد سے زیادہ', '{name} پر {balance} روپے باقی (حد {limit} روپے)'],
    tasks_due: ['آج کے کام', '{count} کام آج کرنے ہیں'],
    approval: ['ڈسکاؤنٹ منظوری کی درخواست', '{username} نے ڈسکاؤنٹ کی منظوری مانگی ہے'],
  },
};

export function renderNotification(type: NotificationType, params: Record<string, string>, lang: string) {
  const [title, body] = TEXT[lang === 'ur' ? 'ur' : 'en'][type];
  return { title, body: body.replace(/\{(\w+)\}/g, (_, k) => params[k] ?? '') };
}
