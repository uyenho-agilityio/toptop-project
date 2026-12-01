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

  it('should apply a passed className', () => {
    render(
      <Heading level={2} className="custom-class">
        Title
      </Heading>,
    );

    expect(screen.getByRole('heading')).toHaveClass('custom-class');
  });
});
