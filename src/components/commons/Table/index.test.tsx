import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '.';

afterEach(cleanup);

const renderTable = () =>
  render(
    <Table>
      <TableHead>
        <TableRow>
          <TableHeaderCell>Name</TableHeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        <TableRow>
          <TableCell>Item</TableCell>
        </TableRow>
      </TableBody>
    </Table>,
  );

describe('Table', () => {
  it('should render a native table with its head, body and rows', () => {
    renderTable();

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getAllByRole('rowgroup')).toHaveLength(2);
    expect(screen.getAllByRole('row')).toHaveLength(2);
  });

  it('should render a header cell as a column header', () => {
    renderTable();

    expect(
      screen.getByRole('columnheader', { name: 'Name' }),
    ).toBeInTheDocument();
  });

  it('should render a body cell as a cell', () => {
    renderTable();

    expect(screen.getByRole('cell', { name: 'Item' })).toBeInTheDocument();
  });

  it('should give the head a muted small text and the cells a md padding', () => {
    renderTable();

    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveClass(
      'px-md',
      'py-md',
      'font-medium',
    );
    expect(screen.getByRole('cell', { name: 'Item' })).toHaveClass(
      'px-md',
      'py-md',
    );
    expect(screen.getByRole('table')).toHaveClass('w-full', 'text-sm');
  });

  it('should apply a passed className to a row', () => {
    render(
      <Table>
        <TableBody>
          <TableRow className="custom-row">
            <TableCell>Item</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    expect(screen.getByRole('row')).toHaveClass('custom-row');
  });
});
