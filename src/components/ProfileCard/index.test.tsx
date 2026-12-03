import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ProfileCard } from '.';

afterEach(cleanup);

const props = {
  name: 'Lan Nguyen',
  email: 'lan@example.com',
  role: 'Admin',
  business: 'Hoa Mai Store',
  labels: {
    name: 'Name',
    email: 'Email',
    role: 'Role',
    business: 'Business',
  },
};

describe('ProfileCard', () => {
  it('should paint the avatar with the primary color, so it follows the theme', () => {
    const { container } = render(<ProfileCard {...props} />);

    expect(container.querySelector('svg')).toHaveClass(
      'bg-primary-soft',
      'text-primary-text',
    );
  });

  it('should show the name as the heading and each field under its label', () => {
    render(<ProfileCard {...props} />);

    expect(
      screen.getByRole('heading', { name: 'Lan Nguyen' }),
    ).toBeInTheDocument();
    const fields = screen.getAllByRole('term');
    const values = screen.getAllByRole('definition');
    expect(fields.map(field => field.textContent)).toEqual([
      'Name',
      'Email',
      'Role',
      'Business',
    ]);
    expect(values.map(value => value.textContent)).toEqual([
      'Lan Nguyen',
      'lan@example.com',
      'Admin',
      'Hoa Mai Store',
    ]);
  });

  it('should show identity only, with no buttons or links', () => {
    render(<ProfileCard {...props} />);

    const card = screen.getByRole('region', { name: 'Lan Nguyen' });
    expect(within(card).queryByRole('button')).not.toBeInTheDocument();
    expect(within(card).queryByRole('link')).not.toBeInTheDocument();
  });

  it('should apply a passed className', () => {
    render(<ProfileCard {...props} className="custom-class" />);

    expect(screen.getByRole('region', { name: 'Lan Nguyen' })).toHaveClass(
      'custom-class',
    );
  });
});
