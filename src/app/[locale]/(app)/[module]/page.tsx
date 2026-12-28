import {
  Boxes,
  FileChartColumn,
  Package,
  ShoppingCart,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound, redirect } from 'next/navigation';
import { Link } from '@/i18n';
import { Tabs } from '@/components/commons';
import {
  ComingSoon,
  InventoryList,
  SerialLookup,
  WaitingSerials,
  InventoryOverview,
  InventoryReports,
  InventoryTabs,
  MetricCard,
  OrderList,
  PlatformProducts,
  ReorderList,
  StockReturns,
  PurchaseRecords,
  Payables,
  SupplierAnalysis,
  SupplierList,
  SupplierTabs,
  AbcProducts,
  SalesOverview,
  CustomerCohort,
  CustomerRfm,
  ProblemProducts,
  SlowProducts,
  TopProducts,
} from '@/components';
import {
  APP_MODULES,
  CUSTOM_PERIOD,
  DEFAULT_LOCALE,
  INVENTORY_PAGE_SIZE_DEFAULT,
  INVENTORY_PAGE_SIZES,
  LOCALES,
  SLOW_MOVING_WINDOW_DEFAULT,
} from '@/constants';
import {
  filterParamsSchema,
  orderListSearchSchema,
  topProductsSearchSchema,
  inventoryListSearchSchema,
  movementFilterSchema,
  reportPagingSchema,
  reportSectionSchema,
  salesViewSchema,
  slowMovingWindowSchema,
} from '@/schemas';
import {
  hasPermission,
  loadAbcProductsForUser,
  loadCustomerCohortForUser,
  loadCustomerRfmForUser,
  loadFilterShopsForUser,
  loadInventoryOverview,
  loadOrderListPageForUser,
  loadSalesOverviewForUser,
  loadProblemProductsForUser,
  loadSlowProductsForUser,
  loadTopProductsForUser,
  loadInventoryPage,
  loadMovementHistory,
  loadActiveItemOptions,
  loadPlatformListings,
  loadPurchaseItemOptions,
  loadPurchaseRecordPage,
  loadReorderList,
  loadStockAgeReport,
  loadStockReport,
  loadHasSerialProducts,
  loadWaitingReturns,
  loadOverviewForUser,
  loadVariableCostsForUser,
  loadSupplierPage,
  permittedModulesFor,
  requireAccess,
} from '@/server';
import type { Locale, MetricName, ModuleCode } from '@/types';
import {
  formatMoneyCompact,
  formatNumber,
  getCustomPeriodRange,
  getModuleRedirect,
  getPeriodRange,
  parsePeriodMode,
  sumVariableCosts,
  resolveShopFilter,
  resolveSlowAsOf,
  vietnamToday,
} from '@/utils';

// The URL params the Overview reads: the period (Q-PER-4) and the platform and shop (Q-FLT-2).
type OverviewQuery = {
  period?: string;
  from?: string;
  to?: string;
  platform?: string;
  shop?: string;
  view?: string;
  status?: string;
  slow?: string;
  section?: string;
  top?: string;
  asOf?: string;
  abcPage?: string;
  abcPageSize?: string;
};

type ModulePageProps = {
  params: Promise<{ locale: string; module: string }>;
  searchParams: Promise<OverviewQuery>;
};

const isModuleCode = (code: string): code is ModuleCode =>
  (APP_MODULES as readonly string[]).includes(code);

export const generateStaticParams = () =>
  APP_MODULES.map(module => ({ module }));

type OverviewCard = {
  metric: MetricName;
  label: 'orders' | 'revenue' | 'profit' | 'cost';
  icon: LucideIcon;
  /** The module the card opens, and must be allowed to open. */
  module: ModuleCode;
  isMoney: boolean;
};

const OVERVIEW_CARDS: readonly OverviewCard[] = [
  {
    metric: 'orderCount',
    label: 'orders',
    icon: ShoppingCart,
    module: 'sales',
    isMoney: false,
  },
  {
    metric: 'netRevenue',
    label: 'revenue',
    icon: Wallet,
    module: 'sales',
    isMoney: true,
  },
  {
    metric: 'profit',
    label: 'profit',
    icon: FileChartColumn,
    module: 'finance',
    isMoney: true,
  },
  {
    metric: 'cost',
    label: 'cost',
    icon: Package,
    module: 'finance',
    isMoney: true,
  },
];

type OverviewProps = {
  locale: Locale;
  userId: string;
  modules: readonly ModuleCode[];
  query: OverviewQuery;
};

// The Overview's Orders and Revenue come from the imported orders through the
// engine (spec Q-FLT-3); Cost and Profit stay "not entered" (Q-ENG-1).
const Overview = async ({ locale, userId, modules, query }: OverviewProps) => {
  const t = await getTranslations('Overview');
  const today = vietnamToday(new Date());
  const mode = parsePeriodMode(query.period);
  const range =
    mode === CUSTOM_PERIOD
      ? getCustomPeriodRange(query.from, query.to, today)
      : getPeriodRange(mode, today);
  const filter = resolveShopFilter(
    { platform: query.platform, shop: query.shop },
    await loadFilterShopsForUser(userId),
  );
  // Without Sales access the orders are not read at all (their cards are hidden).
  const shopIds = modules.includes('sales') ? filter.shopIds : [];
  const comparison = await loadOverviewForUser(userId, {
    current: range.current,
    previous: range.previous,
    shopIds,
  });
  // The products-to-reorder count (T-71) is read only with Inventory access; it shows no money.
  // The platform fees and shipping (T-26) are money: read only for a person with Finance access.
  const isFinanceOpen = modules.includes('finance');
  const platformCosts = isFinanceOpen
    ? await loadVariableCostsForUser(userId, {
        current: range.current,
        previous: range.previous,
        shopIds,
      })
    : null;
  const platformCostTotal = platformCosts
    ? sumVariableCosts(platformCosts)
    : null;
  const isReorderOpen = modules.includes('inventory');
  const reorderCount = isReorderOpen
    ? (
        await loadReorderList(userId, {
          page: 1,
          pageSize: INVENTORY_PAGE_SIZE_DEFAULT,
        })
      ).paging.total
    : null;

  return (
    <div className="grid grid-cols-1 gap-lg sm:grid-cols-2 lg:grid-cols-4">
      {OVERVIEW_CARDS.map(card => {
        const isOpen = modules.includes(card.module);
        const { current, change } = comparison[card.metric];
        const isMissing = typeof current !== 'number';
        return (
          <MetricCard
            key={card.metric}
            label={t(card.label)}
            icon={card.icon}
            value={isOpen && !isMissing ? current : null}
            missingReason={
              !isOpen ? 'noAccess' : isMissing ? current.reason : 'notSynced'
            }
            format={(value: number) =>
              card.isMoney
                ? formatMoneyCompact(value, locale)
                : formatNumber(value, locale)
            }
            change={isOpen ? change : undefined}
            explanation={t(`${card.label}Hint`)}
            href={`/${card.module}`}
            isOpen={isOpen}
          />
        );
      })}
      <MetricCard
        label={t('platformCosts')}
        icon={Wallet}
        value={
          platformCostTotal && typeof platformCostTotal.value === 'number'
            ? platformCostTotal.value
            : null
        }
        missingReason={
          !isFinanceOpen
            ? 'noAccess'
            : platformCostTotal && typeof platformCostTotal.value !== 'number'
              ? platformCostTotal.reason
              : 'notSynced'
        }
        format={(value: number) => formatMoneyCompact(value, locale)}
        explanation={t('platformCostsHint')}
        details={
          isFinanceOpen ? (
            <>
              <span>{t('platformCostsDetailFee')}</span>
              <span>{t('platformCostsDetailTransaction')}</span>
              <span>{t('platformCostsDetailShipping')}</span>
              <span>{t('platformCostsDetailAffiliate')}</span>
              <span>{t('platformCostsDetailEstimate')}</span>
              <Link href="/finance/cost-settings" className="text-primary-text">
                {t('platformCostsSettings')}
              </Link>
              <Link href="/finance/fee-check" className="text-primary-text">
                {t('feeCheckLink')}
              </Link>
            </>
          ) : undefined
        }
        isOpen={isFinanceOpen}
      />
      <MetricCard
        label={t('reorder')}
        icon={Boxes}
        value={reorderCount}
        missingReason="noAccess"
        format={(value: number) => formatNumber(value, locale)}
        explanation={t('reorderHint')}
        href="/inventory?view=reorder"
        isOpen={isReorderOpen}
      />
    </div>
  );
};

// Every module opens a "coming soon" page until it ships (Q-FND-7); the
// Overview shows its key numbers. A module the person may not open (no grant,
// or Tax for a User) is not shown: they go to their first allowed module
// instead (spec "Edge cases"). With no module at all, the shell shows its
// no-access state.
const ModulePage = async ({ params, searchParams }: ModulePageProps) => {
  const { locale, module } = await params;
  if (!isModuleCode(module)) notFound();
  setRequestLocale(locale);
  const access = await requireAccess();
  const query = await searchParams;
  const modules = await permittedModulesFor(access);
  const target = getModuleRedirect(modules, module);
  // No module at all: the shell shows its no-access state. Otherwise redirect.
  if (target === undefined) return null;
  if (target) redirect(`/${target}`);

  if (module === 'overview') {
    return (
      <Overview
        locale={hasLocale(LOCALES, locale) ? locale : DEFAULT_LOCALE}
        userId={access.session.user.id}
        modules={modules}
        query={query}
      />
    );
  }

  if (module === 'sales') {
    // The order list (T-54): the search, filters, sort and page come from the URL and are
    // read on the server. The Sales module check runs in the read (a 403 without the grant).
    // The Sales overview (T-48) sits above the list and reads the same period and shop or
    // platform filters from the URL. Both reads refuse a scope without the Sales grant.
    const userId = access.session.user.id;
    const parsedQuery = orderListSearchSchema.parse(query);
    const today = vietnamToday(new Date());
    const mode = parsePeriodMode(query.period);
    const range =
      mode === CUSTOM_PERIOD
        ? getCustomPeriodRange(query.from, query.to, today)
        : getPeriodRange(mode, today);
    // The list follows the same period as the overview unless its own from/to is set, so the
    // two numbers on this page match (spec m4-sales.md, the Overview rule).
    const orderQuery =
      parsedQuery.from || parsedQuery.to
        ? parsedQuery
        : { ...parsedQuery, from: range.current.from, to: range.current.to };
    const salesFilters = filterParamsSchema.parse({
      platform: query.platform,
      shop: query.shop,
    });
    // The top-products lists (T-51): N from the URL, the same period and filters as the overview.
    const { top } = topProductsSearchSchema.parse({ top: query.top });
    // The day the slow-selling windows end on: from the URL, today by default (T-52).
    const slowAsOf = resolveSlowAsOf(query.asOf, today);
    // The ABC list (T-141): its page and rows per page come from the URL (list-pagination rule).
    const abcSize = Number(query.abcPageSize);
    const abcRequest = {
      page:
        Number.isInteger(Number(query.abcPage)) && Number(query.abcPage) > 0
          ? Number(query.abcPage)
          : 1,
      pageSize: (INVENTORY_PAGE_SIZES as readonly number[]).includes(abcSize)
        ? abcSize
        : INVENTORY_PAGE_SIZE_DEFAULT,
    };
    // The cohort section (T-150) covers the months of the period: the first order month of each buyer.
    const cohortMonths = {
      from: range.current.from.slice(0, 7),
      to: range.current.to.slice(0, 7),
    };
    // Only the data of the open tab is loaded (spec m4-sales.md, Q-SAL-12).
    const { view } = salesViewSchema.parse({ view: query.view });
    const [overview, cohort, rfm, products, page, canEdit] = await Promise.all([
      view === 'overview'
        ? loadSalesOverviewForUser(
            userId,
            range.current,
            salesFilters,
            range.previous,
          )
        : null,
      view === 'customers'
        ? loadCustomerCohortForUser(userId, cohortMonths, salesFilters)
        : null,
      // The RFM and CLV section (T-151) counts valid orders up to the end of the period.
      view === 'customers'
        ? loadCustomerRfmForUser(userId, { to: range.current.to }, salesFilters)
        : null,
      view === 'products'
        ? Promise.all([
            loadTopProductsForUser(userId, range.current, salesFilters, top),
            loadSlowProductsForUser(userId, slowAsOf),
            loadProblemProductsForUser(userId, slowAsOf),
            loadAbcProductsForUser(
              userId,
              range.current,
              salesFilters,
              abcRequest,
            ),
          ]).then(
            ([topProducts, slowProducts, problemProducts, abcProducts]) => ({
              topProducts,
              slowProducts,
              problemProducts,
              abcProducts,
            }),
          )
        : null,
      view === 'orders' ? loadOrderListPageForUser(userId, orderQuery) : null,
      hasPermission(access, 'admin'),
    ]);
    // The period and filters of this page, so the tabs and the attention card keep them.
    const periodParams = new URLSearchParams();
    for (const [key, value] of Object.entries({
      period: query.period,
      from: query.from,
      to: query.to,
      platform: query.platform,
      shop: query.shop,
    })) {
      if (value) periodParams.set(key, value);
    }
    const tabLabels = await getTranslations('SalesTabs');
    const tabItems = (
      ['overview', 'products', 'customers', 'orders'] as const
    ).map(key => {
      const params = new URLSearchParams(periodParams);
      params.set('view', key);
      return { key, label: tabLabels(key), href: `/sales?${params}` };
    });
    const overviewParts =
      overview &&
      (({ attention, changes, ...summary }) => ({
        attention,
        changes,
        summary,
      }))(overview);
    // The overview cards, the cohort, the product lists and the order table are stacked with a gap.
    return (
      <div className="flex flex-col gap-6">
        <Tabs items={tabItems} activeKey={view} />
        {overviewParts && (
          <SalesOverview
            summary={overviewParts.summary}
            attention={overviewParts.attention}
            changes={overviewParts.changes}
            periodQuery={periodParams.toString()}
          />
        )}
        {cohort && (
          <CustomerCohort summary={cohort.summary} keysFrom={cohort.keysFrom} />
        )}
        {rfm && <CustomerRfm rfm={rfm.rfm} clv={rfm.clv} />}
        {products && (
          <>
            <TopProducts page={products.topProducts} />
            <SlowProducts
              page={products.slowProducts}
              asOf={slowAsOf}
              today={today}
            />
            <ProblemProducts
              page={products.problemProducts}
              asOf={slowAsOf}
              today={today}
            />
            <AbcProducts page={products.abcProducts} />
          </>
        )}
        {page && (
          <OrderList
            key={JSON.stringify(orderQuery)}
            page={page}
            query={orderQuery}
            canEdit={canEdit}
          />
        )}
      </div>
    );
  }

  if (module === 'inventory') {
    // The filters come from the URL; a bad value is ignored (the list shows every item).
    const parsed = inventoryListSearchSchema.safeParse(query);
    const filter = parsed.success ? parsed.data : {};
    const page = await loadInventoryPage(access.session.user.id, filter);
    // The rows per page and the page of the list tables below (list-pagination rule).
    // Read on its own: a status such as `pending` must not drop the page from the URL.
    const pagingParsed = reportPagingSchema.safeParse(query);
    const listPaging = {
      page: pagingParsed.success ? (pagingParsed.data.page ?? 1) : 1,
      pageSize: pagingParsed.success
        ? (pagingParsed.data.pageSize ?? INVENTORY_PAGE_SIZE_DEFAULT)
        : INVENTORY_PAGE_SIZE_DEFAULT,
    };
    const canEdit = await hasPermission(access, 'admin');
    // The Overview tab (T-74 review): the figures of the Inventory, read on the server. Each
    // figure links to the tab it counts; the stock value is left out without the Suppliers permission.
    if (query.view === 'overview') {
      const slow = slowMovingWindowSchema.safeParse(query.slow);
      const overview = await loadInventoryOverview(
        access.session.user.id,
        slow.success ? slow.data : SLOW_MOVING_WINDOW_DEFAULT,
      );
      return (
        <>
          <InventoryTabs active="overview" />
          <InventoryOverview overview={overview} canEdit={canEdit} />
        </>
      );
    }
    // The Reports tab (T-75): one section at a time; only that section's figures are read.
    if (query.view === 'reports') {
      const sectionParsed = reportSectionSchema.safeParse(query.section);
      const section = sectionParsed.success ? sectionParsed.data : 'low';
      const windowParsed = slowMovingWindowSchema.safeParse(query.slow);
      const windowDays = windowParsed.success
        ? windowParsed.data
        : SLOW_MOVING_WINDOW_DEFAULT;
      const pagingParsed = reportPagingSchema.safeParse(query);
      const paging = pagingParsed.success
        ? pagingParsed.data
        : { page: 1, pageSize: INVENTORY_PAGE_SIZE_DEFAULT };
      const filterParsed = movementFilterSchema.safeParse(query);
      const filter = filterParsed.success ? filterParsed.data : paging;
      const userId = access.session.user.id;
      const isList =
        section === 'low' || section === 'out' || section === 'slow';
      const listPage = isList
        ? await loadStockReport(userId, section, windowDays, paging)
        : null;
      const stockAge =
        section === 'age' ? await loadStockAgeReport(userId, paging) : null;
      const movements =
        section === 'movements'
          ? await loadMovementHistory(userId, filter)
          : null;
      return (
        <>
          <InventoryTabs active="reports" />
          <InventoryReports
            section={section}
            windowDays={windowDays}
            listPage={listPage}
            stockAge={stockAge}
            movements={movements}
            filter={filter}
          />
        </>
      );
    }
    // Returns awaiting receipt (T-73): the Admin chooses; a User reads the list.
    if (query.view === 'returns') {
      const returns = await loadWaitingReturns(
        access.session.user.id,
        listPaging,
      );
      return (
        <>
          <InventoryTabs active="returns" />
          <StockReturns
            rows={returns.returns}
            paging={returns.paging}
            canEdit={canEdit}
          />
        </>
      );
    }
    // The Platform products view (T-65): the links of platform products to items.
    if (query.view === 'platform') {
      const status = query.status === 'linked' ? 'linked' : 'pending';
      const listed = await loadPlatformListings(
        access.session.user.id,
        status,
        listPaging,
      );
      const items = await loadActiveItemOptions(access.session.user.id);
      return (
        <>
          <InventoryTabs active="platform" />
          <PlatformProducts
            rows={listed.rows}
            paging={listed.paging}
            status={status}
            items={items}
            canEdit={canEdit}
          />
        </>
      );
    }
    // Products to reorder (T-71): the Admin starts a purchase from a row; a User reads it.
    if (query.view === 'reorder') {
      const userId = access.session.user.id;
      const reorder = await loadReorderList(userId, listPaging);
      const suppliers = canEdit
        ? (await loadSupplierPage(userId)).suppliers.filter(
            supplier => supplier.status === 'active',
          )
        : [];
      const items = canEdit ? await loadPurchaseItemOptions(userId) : [];
      return (
        <>
          <InventoryTabs active="reorder" />
          <ReorderList
            page={reorder}
            suppliers={suppliers}
            items={items}
            canEdit={canEdit}
          />
        </>
      );
    }
    // The serial box appears only when the Business tracks serials (T-136).
    const hasSerialProducts = await loadHasSerialProducts(
      access.session.user.id,
    );
    return (
      <>
        <InventoryTabs active="items" />
        {hasSerialProducts && <SerialLookup />}
        <WaitingSerials />
        <InventoryList page={page} filter={filter} canEdit={canEdit} />
      </>
    );
  }

  if (module === 'supplier') {
    // The Suppliers module: a User sees it only with the Suppliers permission (the module
    // check above); only the Admin edits. Three tabs: the suppliers, the purchase records, the analysis.
    if (query.view === 'analysis') {
      // The analysis (T-81): its figures and lists load in the client for the URL's filters.
      return (
        <>
          <SupplierTabs active="analysis" />
          <SupplierAnalysis />
        </>
      );
    }
    const userId = access.session.user.id;
    const canEdit = await hasPermission(access, 'admin');
    const page = await loadSupplierPage(userId);
    const activeTab = query.view === 'purchases' ? 'purchases' : 'suppliers';
    if (activeTab === 'purchases') {
      const purchases = await loadPurchaseRecordPage(userId);
      const items = canEdit ? await loadPurchaseItemOptions(userId) : [];
      return (
        <>
          <SupplierTabs active="purchases" />
          <PurchaseRecords
            page={purchases}
            suppliers={page.suppliers.filter(
              supplier => supplier.status === 'active',
            )}
            items={items}
            canEdit={canEdit}
          />
        </>
      );
    }
    return (
      <>
        <SupplierTabs active="suppliers" />
        <Payables />
        <SupplierList page={page} canEdit={canEdit} />
      </>
    );
  }

  const t = await getTranslations('Shell');
  return (
    <ComingSoon
      title={t(`modules.${module}`)}
      status={t('comingSoonTitle')}
      body={t('comingSoonBody')}
    />
  );
};

export default ModulePage;
