// Sample dataset for demos and tests (T-134, spec m1-i18n-theme-seed "Sample data
// and test accounts"). It holds accounts, Businesses, shops and module grants
// only (Q-SEED-2). Every email uses the reserved `.test` domain and no account
// has a password: the dev account picker is the only way in (Q-SEED-3).

export const SAMPLE_BUSINESSES = [
  {
    id: 'biz-moc-mac',
    name: 'Mộc Mạc',
    slug: 'moc-mac',
    sellerTypeCode: 'individual',
    status: 'active',
  },
  {
    // No shops: the empty-workspace case.
    id: 'biz-sac-viet',
    name: 'Sắc Việt Decor',
    slug: 'sac-viet-decor',
    sellerTypeCode: 'household_business',
    status: 'active',
  },
] as const;

export const SAMPLE_SHOPS = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    businessId: 'biz-moc-mac',
    name: 'Mộc Mạc Official',
    platformCode: 'tiktok_shop',
    sourceCode: 'platform_api',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    businessId: 'biz-moc-mac',
    name: 'Mộc Mạc Gốm',
    platformCode: 'tiktok_shop',
    sourceCode: 'platform_api',
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    businessId: 'biz-moc-mac',
    name: 'Mộc Mạc Shopee',
    platformCode: 'shopee',
    sourceCode: 'platform_api',
  },
] as const;

export type SampleRole = 'system_admin' | 'admin' | 'user';

export type SampleAccount = {
  userId: string;
  /** Member row id, or null for the System Admin, who belongs to no Business. */
  memberId: string | null;
  name: string;
  email: string;
  role: SampleRole;
  businessId: string | null;
  /** Module grants at View. An Admin has all modules through the role, so none. */
  modules: readonly string[];
};

export const SAMPLE_ACCOUNTS: readonly SampleAccount[] = [
  {
    userId: 'user-system-admin',
    memberId: null,
    name: 'System Admin',
    email: 'sysadmin@toptop.test',
    role: 'system_admin',
    businessId: null,
    modules: [],
  },
  {
    userId: 'user-thu-lan',
    memberId: 'member-thu-lan',
    name: 'Nguyễn Thu Lan',
    email: 'thu.lan@moc-mac.test',
    role: 'admin',
    businessId: 'biz-moc-mac',
    modules: [],
  },
  {
    userId: 'user-minh',
    memberId: 'member-minh',
    name: 'Trần Minh',
    email: 'minh@moc-mac.test',
    role: 'user',
    businessId: 'biz-moc-mac',
    modules: ['overview', 'sales', 'inventory', 'supplier'],
  },
  {
    userId: 'user-ha',
    memberId: 'member-ha',
    name: 'Lê Hà',
    email: 'ha@moc-mac.test',
    role: 'user',
    businessId: 'biz-moc-mac',
    modules: ['overview', 'sales', 'marketing', 'finance'],
  },
  {
    userId: 'user-son',
    memberId: 'member-son',
    name: 'Đặng Sơn',
    email: 'son@moc-mac.test',
    role: 'user',
    businessId: 'biz-moc-mac',
    modules: ['sales', 'reports'],
  },
  {
    userId: 'user-khang',
    memberId: 'member-khang',
    name: 'Võ Khang',
    email: 'khang@sac-viet.test',
    role: 'admin',
    businessId: 'biz-sac-viet',
    modules: [],
  },
];

// The System Admin role comes from SYSTEM_ADMIN_EMAIL (Q-SYS-1). Local demos set
// that variable to the sample System Admin email above.
export const SAMPLE_SYSTEM_ADMIN_EMAIL = 'sysadmin@toptop.test';

/**
 * Fixed demo numbers for the Overview cards until orders sync (M2): this
 * period and the one before. Cost and profit are not processed in M1
 * (spec Q-ENG-1), so they stay "not entered".
 */
export const SAMPLE_OVERVIEW_METRICS = {
  current: {
    orderCount: 1_284,
    netRevenue: 186_450_000,
    cost: { value: null, reason: 'notEntered' },
    profit: { value: null, reason: 'notEntered' },
  },
  previous: {
    orderCount: 1_172,
    netRevenue: 171_300_000,
    cost: { value: null, reason: 'notEntered' },
    profit: { value: null, reason: 'notEntered' },
  },
} as const;
