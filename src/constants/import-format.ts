// The columns of each platform file format (spec m2-import-entry.md, "Platform
// file formats", Q-IMP-1, Q-IMP-6). A format lists the headers of the file; the
// required ones must be present. `descriptionRow` tells the reader to skip the
// platform's own line under the header, which describes the columns and is not data.

export type FormatColumn = { name: string; required: boolean };

export type FileFormat = {
  /** The file kind code (`import_batch` records it). */
  code: string;
  /** The platform the kind comes from. */
  platform: 'tiktok_shop';
  /** True when the second line of the file describes the columns, not data. */
  descriptionRow: boolean;
  /** The line of the header, counted from 1; the lines above it are not data. Default 1. */
  headerRow?: number;
  /** Lines under the header that are not data, when more than the one description line. */
  skipLines?: number;
  columns: readonly FormatColumn[];
};

// TikTok Shop orders export (SKU list), sample checked 2026-12-07. Required columns
// are proposed in the spec and wait for the product owner's confirmation.
export const TIKTOK_ORDERS_FORMAT: FileFormat = {
  code: 'tiktok_shop_orders',
  platform: 'tiktok_shop',
  descriptionRow: true,
  columns: [
    { name: 'Order ID', required: true },
    { name: 'Order Status', required: true },
    { name: 'Order Substatus', required: false },
    { name: 'Cancelation/Return Type', required: false },
    { name: 'Normal or Pre-order', required: false },
    { name: 'SKU ID', required: true },
    { name: 'Seller SKU', required: false },
    { name: 'Product Name', required: false },
    { name: 'Variation', required: false },
    { name: 'Quantity', required: true },
    { name: 'Sku Quantity of return', required: false },
    { name: 'SKU Unit Original Price', required: true },
    { name: 'SKU Subtotal Before Discount', required: false },
    { name: 'SKU Platform Discount', required: false },
    { name: 'SKU Seller Discount', required: false },
    { name: 'SKU Subtotal After Discount', required: false },
    { name: 'Shipping Fee After Discount', required: false },
    { name: 'Original Shipping Fee', required: false },
    { name: 'Shipping Fee Seller Discount', required: false },
    { name: 'Shipping Fee Platform Discount', required: false },
    { name: 'Payment platform discount', required: false },
    { name: 'Taxes', required: false },
    { name: 'Order Amount', required: false },
    { name: 'Order Refund Amount', required: false },
    { name: 'Created Time', required: true },
    { name: 'Paid Time', required: false },
    { name: 'RTS Time', required: false },
    { name: 'Shipped Time', required: false },
    { name: 'Delivered Time', required: false },
    { name: 'Cancelled Time', required: false },
    { name: 'Cancel By', required: false },
    { name: 'Cancel Reason', required: false },
    { name: 'Fulfillment Type', required: false },
    { name: 'Warehouse Name', required: false },
    { name: 'Tracking ID', required: false },
    { name: 'Delivery Option', required: false },
    { name: 'Shipping Provider Name', required: false },
    { name: 'Buyer Message', required: false },
    { name: 'Buyer Username', required: false },
    { name: 'Recipient', required: false },
    { name: 'Phone #', required: false },
    { name: 'Country', required: false },
    { name: 'Province', required: false },
    { name: 'District', required: false },
    { name: 'Commune', required: false },
    { name: 'Detail Address', required: false },
    { name: 'Additional address information', required: false },
    { name: 'Payment Method', required: false },
    { name: 'Weight(kg)', required: false },
    { name: 'Product Category', required: false },
    { name: 'Package ID', required: false },
    { name: 'Seller Note', required: false },
    { name: 'Checked Status', required: false },
    { name: 'Checked Marked by', required: false },
    { name: 'Order Channel', required: false },
    { name: 'Creator Handle', required: false },
  ],
};

// TikTok Shop settlement (income) statement, sheet `Chi tiết đơn hàng`, sample checked
// 2026-12-07. The header is row 1 and every row below it is data. Required columns are
// proposed in the spec and wait for the product owner's confirmation.
export const TIKTOK_INCOME_FORMAT: FileFormat = {
  code: 'tiktok_shop_income',
  platform: 'tiktok_shop',
  descriptionRow: false,
  columns: [
    { name: 'ID đơn hàng/điều chỉnh', required: true },
    { name: 'Loại giao dịch', required: true },
    { name: 'Thời gian tạo đơn hàng', required: false },
    { name: 'Thời gian quyết toán đơn hàng', required: true },
    { name: 'Đơn vị tiền tệ', required: false },
    { name: 'Tổng số tiền quyết toán', required: true },
    { name: 'Tổng doanh thu', required: false },
    { name: 'Tổng phí', required: false },
  ],
};

// TikTok Shop unsettled-orders file, sheet `Đơn hàng chưa quyết toán và kho`, sample
// checked 2026-12-07. Rows 1-4 are the disclaimer, the download time and the count; the
// header is row 5 and the data starts on row 6.
export const TIKTOK_UNSETTLED_FORMAT: FileFormat = {
  code: 'tiktok_shop_unsettled',
  platform: 'tiktok_shop',
  descriptionRow: false,
  headerRow: 5,
  columns: [
    { name: 'Loại giao dịch', required: true },
    { name: 'ID đơn hàng/điều chỉnh', required: true },
    { name: 'Ngày tạo giao dịch', required: false },
    { name: 'Số tiền quyết toán ước tính', required: true },
    { name: 'Thời gian quyết toán dự kiến', required: true },
    { name: 'Lý do chưa quyết toán', required: false },
    { name: 'ID SKU', required: true },
    { name: 'Số lượng', required: false },
    { name: 'Tổng doanh thu', required: false },
    { name: 'Tổng phí', required: false },
  ],
};

// TikTok Shop affiliate orders (creator commission), sheet `Sheet1`, sample checked
// 2026-12-07. The header is row 1 and every row below it is data. Required columns are
// proposed in the spec and wait for the product owner's confirmation.
export const TIKTOK_AFFILIATE_FORMAT: FileFormat = {
  code: 'tiktok_shop_affiliate',
  platform: 'tiktok_shop',
  descriptionRow: false,
  columns: [
    { name: 'ID đơn hàng', required: true },
    { name: 'ID sản phẩm', required: false },
    { name: 'Tên sản phẩm', required: false },
    { name: 'ID SKU', required: true },
    { name: 'Tên SKU', required: false },
    { name: 'SKU người bán', required: false },
    { name: 'Giá', required: false },
    { name: 'Số tiền thanh toán', required: false },
    { name: 'Đơn vị tiền tệ', required: false },
    { name: 'Số lượng', required: false },
    { name: 'Đã trả hàng hoặc hoàn tiền đầy đủ', required: false },
    { name: 'Phương thức thanh toán', required: false },
    { name: 'Trạng thái đơn hàng', required: true },
    { name: 'Tên người dùng nhà sáng tạo', required: false },
    { name: 'Loại nội dung', required: false },
    { name: 'Bài xoay vòng', required: false },
    { name: 'Id nội dung', required: false },
    { name: 'commission model', required: false },
    { name: 'Tỷ lệ khấu trừ Thuế TNCN', required: false },
    { name: 'Thuế TNCN ước tính', required: false },
    { name: 'Thuế TNCN thực tế', required: false },
    { name: 'Tỷ lệ hoa hồng tiêu chuẩn', required: false },
    { name: 'Cơ sở hoa hồng ước tính', required: false },
    { name: 'Thanh toán hoa hồng tiêu chuẩn ước tính', required: false },
    { name: 'Cơ sở hoa hồng thực tế', required: false },
    { name: 'Thanh toán hoa hồng tiêu chuẩn thực tế', required: false },
    { name: 'Tỷ lệ hoa hồng Quảng cáo cửa hàng', required: false },
    {
      name: 'Thanh toán hoa hồng Quảng cáo cửa hàng ước tính',
      required: false,
    },
    { name: 'Thanh toán hoa hồng Quảng cáo cửa hàng thực tế', required: false },
    { name: 'Thưởng đồng chi trả cho nhà sáng tạo ước tính', required: false },
    { name: 'Thưởng đồng chi trả cho nhà sáng tạo thực tế', required: false },
    { name: 'Thời gian đã tạo', required: false },
    { name: 'Thời gian thanh toán', required: false },
    { name: 'Thời gian giao hàng', required: false },
    { name: 'Thời gian hoa hồng đã thanh toán', required: false },
    { name: 'Platform', required: false },
  ],
};

// TikTok Shop product batch-edit file (T-135, spec m3-catalog, Q-MAP-1, Q-MAP-5). The
// English header is on line 1; lines 2 to 5 are the platform's own rows (a technical
// row, the Vietnamese header, the required markers and the hints), so data starts on
// line 6. Only the required columns identify a row; price and stock are kept, never used.
export const TIKTOK_PRODUCTS_FORMAT: FileFormat = {
  code: 'tiktok_shop_products',
  platform: 'tiktok_shop',
  descriptionRow: false,
  headerRow: 1,
  skipLines: 4,
  columns: [
    { name: 'product_id', required: true },
    { name: 'category', required: false },
    { name: 'product_name', required: true },
    { name: 'product_status', required: false },
    { name: 'sku_id', required: true },
    { name: 'variation_name', required: false },
    { name: 'variation_value', required: false },
    { name: 'price', required: false },
    { name: 'seller_sku', required: false },
  ],
};

export const FILE_FORMATS: readonly FileFormat[] = [
  TIKTOK_ORDERS_FORMAT,
  TIKTOK_INCOME_FORMAT,
  TIKTOK_AFFILIATE_FORMAT,
];

// Every platform file kind the import recognises, each with the row its header sits on.
export const KNOWN_FILE_FORMATS: readonly FileFormat[] = [
  TIKTOK_ORDERS_FORMAT,
  TIKTOK_INCOME_FORMAT,
  TIKTOK_UNSETTLED_FORMAT,
  TIKTOK_AFFILIATE_FORMAT,
  TIKTOK_PRODUCTS_FORMAT,
];

// Buyer columns of an orders file that are read and then dropped, never stored, in any
// column or in `raw` (spec Q-IMP-10). Province and country are kept.
export const BUYER_DROPPED_COLUMNS = [
  'Buyer Message',
  'Buyer Username',
  'Recipient',
  'Phone #',
  'District',
  'Commune',
  'Detail Address',
  'Additional address information',
] as const;

// The order status wordings of the TikTok Shop orders file, as the sample shows them,
// mapped to ORDER_STATUSES (spec Q-IMP-7). Only the wordings seen so far are listed;
// a wording not listed here refuses the file with `invalidStatus` until it is added.
export const TIKTOK_ORDER_STATUS_TEXT: Readonly<Record<string, string>> = {
  'Đã vận chuyển': 'shipping',
  'Đã hủy': 'cancelled',
  'Đã hoàn tất': 'completed',
};
