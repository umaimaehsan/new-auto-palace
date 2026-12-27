import { stockAlertType } from './stock-alerts.subscriber';
import { renderNotification } from './notification-messages';

describe('stock alerts', () => {
  const at = (before: number, after: number) => stockAlertType({ name: 'x', before, after, minimum: 5 });
  it('fires only when a line is crossed', () => {
    expect(at(8, 5)).toBe('low_stock');
    expect(at(5, 4)).toBeNull(); // already low
    expect(at(4, 0)).toBe('out_of_stock');
    expect(at(0, 3)).toBeNull(); // restocked
    expect(at(10, 8)).toBeNull();
  });
  it('writes messages in the reader language', () => {
    expect(renderNotification('low_stock', { name: 'Brake Pads', qty: '3' }, 'en')).toEqual({ title: 'Low stock', body: 'Brake Pads: 3 left' });
    expect(renderNotification('low_stock', { name: 'Brake Pads', qty: '3' }, 'ur').title).toBe('کم اسٹاک');
  });
});
