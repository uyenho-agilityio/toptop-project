import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import en from '../../i18n/messages/en.json';
import vi from '../../i18n/messages/vi.json';
import { DataValue } from '.';

afterEach(cleanup);

describe('DataValue', () => {
  it('should show "Not available yet" when the data was not entered', () => {
    render(
      <DataValue
        labels={en.DataValue}
        value={null}
        missingReason="notEntered"
      />,
    );

    const missing = screen.getByText('Not available yet');
    expect(missing).toHaveAttribute('title', 'Not entered yet');
  });

  it('should show "Not available yet" when the data was not synced', () => {
    render(
      <DataValue
        labels={en.DataValue}
        value={undefined}
        missingReason="notSynced"
      />,
    );

    const missing = screen.getByText('Not available yet');
    expect(missing).toHaveAttribute('title', 'Not synced yet');
  });

  it('should show a real 0 as 0', () => {
    render(
      <DataValue labels={en.DataValue} value={0} missingReason="notSynced" />,
    );

    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.queryByText('Not available yet')).not.toBeInTheDocument();
  });

  it('should pass a present value to the formatter, including 0', () => {
    render(
      <DataValue
        labels={en.DataValue}
        value={0}
        missingReason="notEntered"
        format={value => `${value} ₫`}
      />,
    );

    expect(screen.getByText('0 ₫')).toBeInTheDocument();
  });

  it('should not call the formatter for a missing value', () => {
    render(
      <DataValue
        labels={en.DataValue}
        value={null}
        missingReason="notEntered"
        format={() => {
          throw new Error('format must not run for a missing value');
        }}
      />,
    );

    expect(screen.getByText('Not available yet')).toBeInTheDocument();
  });

  it('should show the labels it is given, in any language', () => {
    render(
      <DataValue
        labels={vi.DataValue}
        value={null}
        missingReason="notSynced"
      />,
    );

    const missing = screen.getByText('Chưa có dữ liệu');
    expect(missing).toHaveAttribute('title', 'Chưa đồng bộ');
  });

  it('should work in a card, a table and a chart', () => {
    render(
      <>
        <section aria-label="card">
          <DataValue
            labels={en.DataValue}
            value={null}
            missingReason="notSynced"
          />
        </section>
        <table>
          <tbody>
            <tr>
              <td>
                <DataValue
                  labels={en.DataValue}
                  value={null}
                  missingReason="notEntered"
                />
              </td>
              <td>
                <DataValue
                  labels={en.DataValue}
                  value={0}
                  missingReason="notEntered"
                />
              </td>
            </tr>
          </tbody>
        </table>
        <figure aria-label="chart">
          <figcaption>
            <DataValue
              labels={en.DataValue}
              value={null}
              missingReason="notSynced"
            />
          </figcaption>
        </figure>
      </>,
    );

    expect(screen.getByRole('region', { name: 'card' })).toHaveTextContent(
      'Not available yet',
    );
    const cells = screen.getAllByRole('cell');
    expect(cells[0]).toHaveTextContent('Not available yet');
    expect(cells[1]).toHaveTextContent('0');
    expect(screen.getByRole('figure', { name: 'chart' })).toHaveTextContent(
      'Not available yet',
    );
  });
});
