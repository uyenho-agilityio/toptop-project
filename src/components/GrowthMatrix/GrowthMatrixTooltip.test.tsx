import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { MatrixDot } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { GrowthMatrixTooltip } from './GrowthMatrixTooltip';

// The hover label of one dot (T-142): the product name, growth, net margin and revenue, so the
// dot can be told apart and read without guessing its position.

afterEach(() => {
  cleanup();
});

const dot: MatrixDot = {
  itemId: 'ao',
  itemName: 'Ao AO-1',
  revenue: 1_000_000,
  growth: 1,
  margin: 0.446154,
  quadrant: 'star',
};

describe('GrowthMatrixTooltip', () => {
  it('should show the name, growth, margin and revenue of the hovered dot', () => {
    renderWithIntl(<GrowthMatrixTooltip active payload={[{ payload: dot }]} />);

    expect(screen.getByText('Ao AO-1')).toBeInTheDocument();
    expect(screen.getByText('Growth: 100%')).toBeInTheDocument();
    expect(screen.getByText('Net margin: 45%')).toBeInTheDocument();
    expect(screen.getByText('Revenue: 1,000,000 ₫')).toBeInTheDocument();
  });

  it('should show nothing when no dot is hovered', () => {
    const { container } = renderWithIntl(
      <GrowthMatrixTooltip active={false} payload={[]} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
