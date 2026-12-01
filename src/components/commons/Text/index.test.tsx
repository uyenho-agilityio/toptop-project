import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Text } from '.';

afterEach(cleanup);

describe('Text', () => {
  it('should render its text as a paragraph by default', () => {
    render(<Text>Body text</Text>);

    expect(screen.getByText('Body text').tagName).toBe('P');
  });

  it('should render inline text as a span', () => {
    render(
      <Text as="span" size="sm" variant="muted">
        Inline text
      </Text>,
    );

    expect(screen.getByText('Inline text').tagName).toBe('SPAN');
  });

  it('should apply a passed className', () => {
    render(<Text className="custom-class">Body text</Text>);

    expect(screen.getByText('Body text')).toHaveClass('custom-class');
  });
});
