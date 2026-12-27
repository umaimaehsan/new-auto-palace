import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { revFrames } from '../hooks/useRev';
import ShowInsights from '../components/ui/ShowInsights';
import { Gauge } from '../components/ui/Fun';
import { PriceFuel } from '../components/ui/FuelGauge';

describe('Instrument movement', () => {
  it('builds, dips, then settles on the exact reading', () => {
    const frames = revFrames(.8);
    const readings = frames.map(([,level]) => level);
    expect(readings[0]).toBe(0);
    expect(readings[1]).toBeGreaterThan(readings[2]);
    expect(readings[3]).toBeGreaterThan(.8);
    expect(readings.at(-1)).toBe(.8);
    expect(revFrames(.8, true)).toHaveLength(4);
  });

  it.each([0, .01, .5, .99, 1])('respects the physical stops at %s', target => {
    for (const fuel of [true, false]) {
      const frames = revFrames(target, fuel);
      expect(frames.every(([, level]) => level >= 0 && level <= 1)).toBe(true);
      expect(frames.at(-1)[1]).toBe(target);
    }
  });

  it('keeps the correct needle and arc without animation support', () => {
    const { container, rerender } = render(<PriceFuel cost={100} price={150} />);
    expect(container.querySelector('.fuel-arc')).toHaveAttribute('stroke-dasharray','50 100');
    expect(container.querySelector('.fuel-hand')).toHaveStyle({transform:'rotate(0deg)'});
    rerender(<Gauge percent={140} />);
    expect(container.querySelector('.nap-needle')).toHaveStyle({transform:'rotate(72deg)'});
  });
});

it('opens and closes insights without needing transition events', async () => {
  const user = userEvent.setup();
  render(<ShowInsights><span>Totals</span></ShowInsights>);
  expect(screen.queryByText('Totals')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button'));
  expect(screen.getByText('Totals')).toBeVisible();
  await user.click(screen.getByRole('button'));
  expect(screen.queryByText('Totals')).not.toBeInTheDocument();
});

it('retargets a price edit during the initial delay without another startup sweep', () => {
  const prototype = SVGElement.prototype;
  const original = Object.getOwnPropertyDescriptor(prototype, 'animate');
  const animate = vi.fn(() => ({ playState:'running', currentTime:30, cancel:vi.fn() }));
  Object.defineProperty(prototype, 'animate', { value:animate, configurable:true });
  try {
    const { rerender, unmount } = render(<PriceFuel cost={100} price={125} />);
    expect(animate.mock.calls[0][1]).toMatchObject({ duration:1900, delay:200 });
    rerender(<PriceFuel cost={100} price={148} />);
    expect(animate.mock.calls.at(-1)[1]).toMatchObject({ duration:460, delay:0 });
    expect(animate.mock.calls.at(-1)[0].at(-1).strokeDasharray).toBe('48 100');
    unmount();
  } finally {
    if (original) Object.defineProperty(prototype, 'animate', original);
    else delete prototype.animate;
  }
});
