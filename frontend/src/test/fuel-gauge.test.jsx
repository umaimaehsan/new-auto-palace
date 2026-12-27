import { render, screen } from '@testing-library/react';
import { CreditFuel, PriceFuel } from '../components/ui/FuelGauge';
import CarAssembly from '../components/ui/CarAssembly';

const account = { balance: 4000, creditLimit: 10000 };
const dial = () => screen.getByRole('img');

describe('Credit remaining', () => {
  it('shows the remaining amount and updates the projected balance without changing the account', () => {
    const { rerender } = render(<CreditFuel customer={account} />);
    expect(dial()).toHaveAccessibleName(/6,000 left.*60% remaining/);
    expect(dial()).toHaveClass('fuel-green');
    rerender(<CreditFuel customer={account} change={3000} />);
    expect(dial()).toHaveClass('fuel-amber');
    rerender(<CreditFuel customer={account} change={6000} />);
    expect(dial()).toHaveAccessibleName(/At limit/);
    rerender(<CreditFuel customer={account} change={6000.01} />);
    expect(dial()).toHaveAccessibleName(/Over by Rs. 0.01/);
    expect(dial()).toHaveClass('fuel-red');
    rerender(<CreditFuel customer={account} change={-4000} />);
    expect(dial()).toHaveAccessibleName(/10,000 left.*100% remaining/);
    expect(account.balance).toBe(4000);
  });

  it('handles a zero limit, an advance, and walk-ins without fabricated percentages', () => {
    const { rerender } = render(<CreditFuel customer={{ balance:0, creditLimit:0 }} />);
    expect(screen.getByText('No credit allowed')).toBeInTheDocument();
    rerender(<CreditFuel customer={{ balance:20, creditLimit:0 }} />);
    expect(dial()).toHaveAccessibleName(/Over by Rs. 20.*No credit allowed/);
    rerender(<CreditFuel customer={{ balance:-500, creditLimit:10000 }} />);
    expect(dial()).toHaveAccessibleName(/10,500 left.*Advance/);
    rerender(<CreditFuel customer={{...account, isWalkIn:true}} />);
    expect(screen.queryByRole('img')).toBeNull();
  });
});

describe('Markup', () => {
  it.each([[80,'red','Below cost'],[100,'amber','At cost'],[109,'amber','Low markup'],[110,'green','10%'],[260,'green','160%']])(
    'prices at %s with Rs. 100 cost', (price,tone,text) => {
      render(<PriceFuel price={price} cost={100} />);
      expect(dial()).toHaveClass('fuel-'+tone);
      expect(dial()).toHaveTextContent(text);
    }
  );

  it('skips missing costs and prices and avoids division by zero', () => {
    render(<><PriceFuel price={100}/><PriceFuel price={100} cost={0}/><PriceFuel price="" cost={100}/></>);
    expect(screen.queryByRole('img')).toBeNull();
  });
});

it('keeps the car control accessible without a visible prompt', () => {
  render(<CarAssembly />);
  expect(screen.getByRole('button',{name:'Car parts'}).textContent).toBe('');
});
