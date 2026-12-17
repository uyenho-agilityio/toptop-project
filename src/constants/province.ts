// The 34 provincial units in force since 2025-07-01 and the former provinces merged into
// each (spec m4-sales.md, "Province table", Q-SAL-6). A recipient province is matched to a
// unit by name; see `toProvinceUnit` in `@/utils`.
export const PROVINCE_UNITS = [
  { unit: 'Hà Nội', former: ['Hà Nội'] },
  { unit: 'Huế', former: ['Thừa Thiên Huế'] },
  { unit: 'Hải Phòng', former: ['Hải Phòng', 'Hải Dương'] },
  { unit: 'Đà Nẵng', former: ['Đà Nẵng', 'Quảng Nam'] },
  {
    unit: 'Hồ Chí Minh',
    former: ['Hồ Chí Minh', 'Bình Dương', 'Bà Rịa - Vũng Tàu'],
  },
  {
    unit: 'Cần Thơ',
    former: ['Cần Thơ', 'Sóc Trăng', 'Hậu Giang'],
  },
  { unit: 'Lai Châu', former: ['Lai Châu'] },
  { unit: 'Điện Biên', former: ['Điện Biên'] },
  { unit: 'Sơn La', former: ['Sơn La'] },
  { unit: 'Lạng Sơn', former: ['Lạng Sơn'] },
  { unit: 'Quảng Ninh', former: ['Quảng Ninh'] },
  { unit: 'Thanh Hóa', former: ['Thanh Hóa'] },
  { unit: 'Nghệ An', former: ['Nghệ An'] },
  { unit: 'Hà Tĩnh', former: ['Hà Tĩnh'] },
  { unit: 'Cao Bằng', former: ['Cao Bằng'] },
  { unit: 'Tuyên Quang', former: ['Tuyên Quang', 'Hà Giang'] },
  { unit: 'Lào Cai', former: ['Lào Cai', 'Yên Bái'] },
  { unit: 'Thái Nguyên', former: ['Thái Nguyên', 'Bắc Kạn'] },
  { unit: 'Phú Thọ', former: ['Phú Thọ', 'Vĩnh Phúc', 'Hòa Bình'] },
  { unit: 'Bắc Ninh', former: ['Bắc Ninh', 'Bắc Giang'] },
  { unit: 'Hưng Yên', former: ['Hưng Yên', 'Thái Bình'] },
  { unit: 'Ninh Bình', former: ['Ninh Bình', 'Hà Nam', 'Nam Định'] },
  { unit: 'Quảng Trị', former: ['Quảng Trị', 'Quảng Bình'] },
  { unit: 'Quảng Ngãi', former: ['Quảng Ngãi', 'Kon Tum'] },
  { unit: 'Gia Lai', former: ['Gia Lai', 'Bình Định'] },
  { unit: 'Khánh Hòa', former: ['Khánh Hòa', 'Ninh Thuận'] },
  { unit: 'Lâm Đồng', former: ['Lâm Đồng', 'Đắk Nông', 'Bình Thuận'] },
  { unit: 'Đắk Lắk', former: ['Đắk Lắk', 'Phú Yên'] },
  { unit: 'Đồng Nai', former: ['Đồng Nai', 'Bình Phước'] },
  { unit: 'Tây Ninh', former: ['Tây Ninh', 'Long An'] },
  { unit: 'Vĩnh Long', former: ['Vĩnh Long', 'Bến Tre', 'Trà Vinh'] },
  { unit: 'Đồng Tháp', former: ['Đồng Tháp', 'Tiền Giang'] },
  { unit: 'Cà Mau', former: ['Cà Mau', 'Bạc Liêu'] },
  { unit: 'An Giang', former: ['An Giang', 'Kiên Giang'] },
] as const;

// The payment filter of the province page: All, then the two payment methods (Q-OUT-6).
export const PROVINCE_PAYMENT_FILTERS = ['all', 'cod', 'prepaid'] as const;

export type ProvincePaymentFilter = (typeof PROVINCE_PAYMENT_FILTERS)[number];

// A province with fewer orders in the period is marked "little data" and not ranked (Q-SAL-6).
export const PROVINCE_MIN_ORDERS = 20;

// The first provinces of the page are shown in bold; the rest are greyed out.
export const PROVINCE_TOP_COUNT = 5;

// The return cost of an order is its settlement total in the income file: what the Business
// received for the order, negative when it bore a cost. The file's columns for fees and
// refunds overlap each other, so they are not added one by one (spec m4-profit-engine.md,
// Q-PRF-5, changed by the owner's decision on T-140).
export const RETURN_COST_FIELDS = ['Tổng số tiền quyết toán'] as const;
