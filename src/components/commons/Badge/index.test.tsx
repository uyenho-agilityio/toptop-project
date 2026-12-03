import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Badge } from '.';

afterEach(cleanup);

describe('Badge', () => {
  it('should render its label inline', () => {
    render(<Badge>Owner</Badge>);

    expect(screen.getByText('Owner').tagName).toBe('SPAN');
  });

  it('should be a soft secondary sm pill by default', () => {
    render(<Badge>Owner</Badge>);

    expect(screen.getByText('Owner')).toHaveClass(
      'rounded-full',
      'bg-secondary-soft',
      'text-secondary-text',
      'text-xs',
    );
  });

  it('should paint the variant and fill it is given', () => {
    render(
      <Badge variant="success" fill="solid">
        Active
      </Badge>,
    );

    expect(screen.getByText('Active')).toHaveClass(
      'bg-success',
      'text-success-foreground',
    );
  });

  it.each([
    ['xs', 'text-2xs'],
    ['md', 'text-sm'],
  ] as const)('should take size %s', (size, text) => {
    render(<Badge size={size}>Owner</Badge>);

    expect(screen.getByText('Owner')).toHaveClass(text);
  });

  it('should apply a passed className', () => {
    render(<Badge className="custom-class">Owner</Badge>);

    expect(screen.getByText('Owner')).toHaveClass('custom-class');
  });
});
