import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import en from '../../i18n/messages/en.json';
import vi from '../../i18n/messages/vi.json';
import { SourceLabel } from '.';

afterEach(cleanup);

describe('SourceLabel', () => {
  it.each([
    ['platform_api', 'Platform sync'],
    ['import_file', 'File import'],
    ['manual_entry', 'Manual entry'],
  ])('should show the label for %s', (source, label) => {
    render(<SourceLabel labels={en.SourceLabel} source={source} />);

    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['an unknown code', 'legacy_sync'],
  ])('should show "Unknown source" for %s, never a blank', (_, source) => {
    render(<SourceLabel labels={en.SourceLabel} source={source} />);

    expect(screen.getByText('Unknown source')).toBeInTheDocument();
  });

  it('should show the labels it is given, in any language', () => {
    render(
      <>
        <SourceLabel labels={vi.SourceLabel} source="platform_api" />
        <SourceLabel labels={vi.SourceLabel} source="import_file" />
        <SourceLabel labels={vi.SourceLabel} source="manual_entry" />
        <SourceLabel labels={vi.SourceLabel} source={null} />
      </>,
    );

    expect(screen.getByText('Đồng bộ từ sàn')).toBeInTheDocument();
    expect(screen.getByText('Nhập từ file')).toBeInTheDocument();
    expect(screen.getByText('Nhập tay')).toBeInTheDocument();
    expect(screen.getByText('Không rõ nguồn')).toBeInTheDocument();
  });

  it('should apply a passed className', () => {
    render(
      <SourceLabel
        labels={en.SourceLabel}
        source="manual_entry"
        className="font-bold"
      />,
    );

    expect(screen.getByText('Manual entry')).toHaveClass('font-bold');
  });

  it('should show in a table and in a detail view', () => {
    render(
      <>
        <table>
          <tbody>
            <tr>
              <td>
                <SourceLabel labels={en.SourceLabel} source="platform_api" />
              </td>
              <td>
                <SourceLabel labels={en.SourceLabel} source={null} />
              </td>
            </tr>
          </tbody>
        </table>
        <dl aria-label="shop details">
          <dt>Source</dt>
          <dd>
            <SourceLabel labels={en.SourceLabel} source="manual_entry" />
          </dd>
        </dl>
      </>,
    );

    const cells = screen.getAllByRole('cell');
    expect(cells[0]).toHaveTextContent('Platform sync');
    expect(cells[1]).toHaveTextContent('Unknown source');
    expect(screen.getByRole('definition')).toHaveTextContent('Manual entry');
  });
});
