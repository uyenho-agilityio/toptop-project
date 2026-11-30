import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import en from '../../../i18n/messages/en.json';
import vi from '../../../i18n/messages/vi.json';
import { SourceLabel } from '.';

const withIntl = (ui: ReactNode, locale: 'en' | 'vi' = 'en') =>
  render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === 'en' ? en : vi}
    >
      {ui}
    </NextIntlClientProvider>,
  );

afterEach(cleanup);

describe('SourceLabel', () => {
  it.each([
    ['platform_api', 'Platform sync'],
    ['import_file', 'File import'],
    ['manual_entry', 'Manual entry'],
  ])('shows the label for %s', (source, label) => {
    withIntl(<SourceLabel source={source} />);

    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['an unknown code', 'legacy_sync'],
  ])('shows "Unknown source" for %s, never a blank', (_, source) => {
    withIntl(<SourceLabel source={source} />);

    expect(screen.getByText('Unknown source')).toBeInTheDocument();
  });

  it('follows the active language', () => {
    withIntl(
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

  it('applies a passed className', () => {
    withIntl(<SourceLabel source="manual_entry" className="font-bold" />);

    expect(screen.getByText('Manual entry')).toHaveClass('font-bold');
  });

  it('shows in a table and in a detail view', () => {
    withIntl(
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
