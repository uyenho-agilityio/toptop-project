import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { SourceLabel } from '.';

afterEach(cleanup);

describe('SourceLabel', () => {
  it.each([
    ['platform_api', 'Platform sync'],
    ['import_file', 'File import'],
    ['manual_entry', 'Manual entry'],
  ])('should show the label for %s', (source, label) => {
    renderWithIntl(<SourceLabel source={source} />);

    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['an unknown code', 'legacy_sync'],
  ])('should show "Unknown source" for %s, never a blank', (_, source) => {
    renderWithIntl(<SourceLabel source={source} />);

    expect(screen.getByText('Unknown source')).toBeInTheDocument();
  });

  it('should follow the active language', () => {
    renderWithIntl(
      <>
        <SourceLabel source="platform_api" />
        <SourceLabel source="import_file" />
        <SourceLabel source="manual_entry" />
        <SourceLabel source={null} />
      </>,
      'vi',
    );

    expect(screen.getByText('Đồng bộ từ sàn')).toBeInTheDocument();
    expect(screen.getByText('Nhập từ file')).toBeInTheDocument();
    expect(screen.getByText('Nhập tay')).toBeInTheDocument();
    expect(screen.getByText('Không rõ nguồn')).toBeInTheDocument();
  });

  it('should apply a passed className', () => {
    renderWithIntl(<SourceLabel source="manual_entry" className="font-bold" />);

    expect(screen.getByText('Manual entry')).toHaveClass('font-bold');
  });

  it('should show in a table and in a detail view', () => {
    renderWithIntl(
      <>
        <table>
          <tbody>
            <tr>
              <td>
                <SourceLabel source="platform_api" />
              </td>
              <td>
                <SourceLabel source={null} />
              </td>
            </tr>
          </tbody>
        </table>
        <dl aria-label="shop details">
          <dt>Source</dt>
          <dd>
            <SourceLabel source="manual_entry" />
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
