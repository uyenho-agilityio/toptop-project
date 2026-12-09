import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import {
  CHANGE_LOG_PATH,
  IMPORT_PATH,
  MANUAL_ENTRY_PATH,
  MEMBERS_PATH,
  SHOPS_PATH,
} from '@/constants';
import { Link } from '@/i18n';
import { hasPermission, requireAccess } from '@/server';

type SettingsPageProps = {
  params: Promise<{ locale: string }>;
};

// Settings is hidden from Users completely (spec Q-AUTH-12): for anyone but an
// Admin the page does not exist. Each setting is a row you can click; more rows
// are added here as the settings grow.
const SettingsPage = async ({ params }: SettingsPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  if (!(await hasPermission(access, 'admin'))) notFound();
  const tLog = await getTranslations('ChangeLog');
  const tShops = await getTranslations('Shops');
  const tEntry = await getTranslations('ManualEntry');
  const tImport = await getTranslations('Import');
  const tMembers = await getTranslations('Members');

  return (
    <div className="flex justify-center">
      <div className="flex w-full max-w-2xl flex-col gap-xl">
        <ul className="flex flex-col gap-md">
          <li>
            <Link
              href={MEMBERS_PATH}
              className="group border-border bg-surface shadow-xs hover:bg-primary-soft focus-visible:ring-ring flex items-center justify-between gap-md rounded-xl border p-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <span className="flex min-w-0 flex-col gap-xs">
                <span className="font-medium">
                  {tMembers('openFromSettings')}
                </span>
                <span className="text-muted-foreground text-sm">
                  {tMembers('settingsDescription')}
                </span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="text-muted-foreground size-icon-md shrink-0 transition-transform group-hover:translate-x-xs"
              />
            </Link>
          </li>
          <li>
            <Link
              href={SHOPS_PATH}
              className="group border-border bg-surface shadow-xs hover:bg-primary-soft focus-visible:ring-ring flex items-center justify-between gap-md rounded-xl border p-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <span className="flex min-w-0 flex-col gap-xs">
                <span className="font-medium">
                  {tShops('openFromSettings')}
                </span>
                <span className="text-muted-foreground text-sm">
                  {tShops('settingsDescription')}
                </span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="text-muted-foreground size-icon-md shrink-0 transition-transform group-hover:translate-x-xs"
              />
            </Link>
          </li>
          <li>
            <Link
              href={IMPORT_PATH}
              className="group border-border bg-surface shadow-xs hover:bg-primary-soft focus-visible:ring-ring flex items-center justify-between gap-md rounded-xl border p-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <span className="flex min-w-0 flex-col gap-xs">
                <span className="font-medium">
                  {tImport('openFromSettings')}
                </span>
                <span className="text-muted-foreground text-sm">
                  {tImport('settingsDescription')}
                </span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="text-muted-foreground size-icon-md shrink-0 transition-transform group-hover:translate-x-xs"
              />
            </Link>
          </li>
          <li>
            <Link
              href={MANUAL_ENTRY_PATH}
              className="group border-border bg-surface shadow-xs hover:bg-primary-soft focus-visible:ring-ring flex items-center justify-between gap-md rounded-xl border p-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <span className="flex min-w-0 flex-col gap-xs">
                <span className="font-medium">
                  {tEntry('openFromSettings')}
                </span>
                <span className="text-muted-foreground text-sm">
                  {tEntry('settingsDescription')}
                </span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="text-muted-foreground size-icon-md shrink-0 transition-transform group-hover:translate-x-xs"
              />
            </Link>
          </li>
          <li>
            <Link
              href={CHANGE_LOG_PATH}
              className="group border-border bg-surface shadow-xs hover:bg-primary-soft focus-visible:ring-ring flex items-center justify-between gap-md rounded-xl border p-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <span className="flex min-w-0 flex-col gap-xs">
                <span className="font-medium">{tLog('openFromSettings')}</span>
                <span className="text-muted-foreground text-sm">
                  {tLog('settingsDescription')}
                </span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="text-muted-foreground size-icon-md shrink-0 transition-transform group-hover:translate-x-xs"
              />
            </Link>
          </li>
        </ul>
      </div>
    </div>
  );
};

export default SettingsPage;
