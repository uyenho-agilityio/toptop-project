import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Heading } from '.';

afterEach(cleanup);

describe('Heading', () => {
  it.each([1, 2, 3, 4, 5, 6] as const)(
    'should render a level %i heading',
    level => {
      render(<Heading level={level}>Title</Heading>);

      expect(
        screen.getByRole('heading', { level, name: 'Title' }),
      ).toBeInTheDocument();
    },
  );

  it('should keep the level when a different size is chosen', () => {
    render(
      <Heading level={1} size="sm">
        Small title
      </Heading>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Small title' }),
    ).toBeInTheDocument();
  });

  it.each([
    [1, 'text-2xl'],
    [2, 'text-xl'],
    [3, 'text-lg'],
    [4, 'text-md'],
  ] as const)(
    'should size a level %i heading from the scale',
    (level, size) => {
      render(<Heading level={level}>Title</Heading>);

      expect(screen.getByRole('heading')).toHaveClass(size, 'text-foreground');
    },
  );

  it('should color the heading from its variant', () => {
    render(
      <Heading level={2} variant="primary">
        Title
      </Heading>,
    );

    expect(screen.getByRole('heading')).toHaveClass('text-primary-text');
    expect(screen.getByRole('heading')).not.toHaveClass('text-foreground');
  });

  it('should apply a passed className', () => {
    render(
      <Heading level={2} className="custom-class">
        Title
      </Heading>,
    );

    expect(screen.getByRole('heading')).toHaveClass('custom-class');
  });
});
