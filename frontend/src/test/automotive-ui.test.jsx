import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CarAssembly from '../components/ui/CarAssembly';
import BarChart, { StockGauge, BalanceTracks } from '../components/dashboard/BarChart';

describe('Car controls', () => {
  it('supports keyboard disassembly, escape and reassembly', async () => {
    const user = userEvent.setup();
    render(<CarAssembly />);
    const car = screen.getByRole('button', { name: 'Car parts' });
    await user.tab();
    await user.keyboard('{Enter}');
    expect(car).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{Escape}');
    expect(car).toHaveAttribute('aria-pressed', 'false');
  });

  it('reassembles on mouse leave', async () => {
    const user = userEvent.setup();
    render(<CarAssembly />);
    const car = screen.getByRole('button');
    await user.hover(car);
    expect(car).toHaveAttribute('aria-pressed', 'true');
    await user.unhover(car);
    expect(car).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('Instrument charts', () => {
  it('selects the right sales day and keeps negative net sales', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<BarChart title="Sales" items={[
      { key: 'a', label: 'Mon', value: -500, onClick },
      { key: 'b', label: 'Tue', value: 1500, onClick: vi.fn() },
    ]} />);
    const day = screen.getByRole('button', { name: /Mon.*-500/ });
    expect(day.querySelector('.piston-rod')).toHaveStyle({height:'25%',bottom:'0%'});
    await user.click(day);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('uses the share above minimum stock and keeps the low-stock action', async () => {
    const onClick = vi.fn();
    const items = [
      { key: 'safe', label:'Safe', value: 8 },
      { key: 'low', label:'Low', value: 1, onClick },
      { key: 'out', label:'Out', value: 1 },
    ];
    const { rerender } = render(<StockGauge items={items} />);
    expect(screen.getByText('80%')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Low/ }));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<StockGauge items={items.map(i => ({...i,value:0}))} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('retains the balance drill-down with an exact amount', async () => {
    const onClick = vi.fn();
    render(<BalanceTracks items={[{key:'1',label:'Parts Depot',value:3120.75,onClick}]} />);
    await userEvent.click(screen.getByRole('button', {name:/Parts Depot.*3,120.75/}));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
