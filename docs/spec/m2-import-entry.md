# Spec: M2 Data Import, Manual Entry, Export and Change Log

**Tickets:** T-37, T-38, T-40, T-08 (M2); T-39 (M3) and T-41 (M4), moved out of M2
**Milestone:** M2
**Status:** Approved by the product owner on 2026-12-03. T-39 moves to M3 and T-41 to M4 (Q-TPL-1, Q-EXP-1); their sections stay here so those tickets keep one spec.

## Decisions

| ID | Answer | Date |
| --- | --- | --- |
| Q-IMP-1 | **M2 imports the report files exactly as the platforms export them.** The Admin downloads a report from TikTok Shop Seller Center (and Shopee Seller Centre) and imports that file unchanged. M2 defines one fixed format per supported file kind (its columns, their types and which are required) so the app can read and understand it, and stores **every column of every row**: the fields needed for keys and filters as columns, the whole row as `raw` data. M2 builds no metrics from it; each module (M3 onward) takes the data it needs from what is stored, so nothing has to be imported again. The buyer columns are the exception: they are not stored (Q-IMP-10). The list of file kinds and their columns is filled in from real export files before T-37 starts (see "Platform file formats"). | 2026-12-03, product owner |
| Q-IMP-2 | One file holds one file kind for one shop. The Admin picks the shop before uploading; the file kind is detected from the column headers (Prototype `IMP_TYPES`). | 2026-12-03, product owner accepted the proposed default |
| Q-IMP-3 | **All or nothing.** Every row of the file must be valid before anything is written. If any row or column is wrong, the whole file is refused and every problem is listed (row, column, reason), so the Admin fixes the whole file and imports it in one go. There is no partial import. | 2026-12-03, product owner |
| Q-IMP-8 | **The file must belong to the chosen shop, or it is refused.** A seller with several shops or accounts must not put shop A's data into shop B. Checks, in order: (1) when the file carries the platform shop id or name, it must match the chosen shop (its connected platform shop, or the identity stored from its first import); (2) a platform order id already stored under another shop of the Business means the file belongs to that shop; (3) on a shop's first import with no identity in the file, the Admin confirms the shop in a separate step and the identity found is stored. Any mismatch refuses the whole file with a message naming the shop the data appears to belong to. Which of these the real files allow is confirmed from the sample files. | 2026-12-03, product owner |
| Q-IMP-9 | **The Admin picks the shop; a file with no shop identity is not matched to a shop by its content.** The Admin chooses the shop before upload (Q-IMP-2). On a shop's first import with no identity in the file (Q-IMP-8, step 3), the Admin confirms the shop in a dialog that names the shop and its platform, so it can be checked against the shop name shown in Seller Center. A shop connected by API (T-31A, T-32A) has its platform shop id stored, but a file without that id is checked by Q-IMP-8 steps 2 and 3 only. A wrong choice on a shop's first import cannot be caught by the file itself; the confirmation is the protection. | 2026-12-07, product owner |
| Q-IMP-10 | **Buyer personal data is not stored.** The buyer columns of an order file (buyer name, username, buyer message, phone, street address, district, commune, additional address information) are read as known columns and dropped on import: they are not stored in any column or in `raw`. Province and country are kept for shipping and region views. A file with these columns is still accepted. Dropping is by design and cannot be undone for rows already imported; the seller's own file remains in Seller Center. **Changed 2026-12-16 (spec `m4-customers.md`, Q-CUS-2):** the buyer username is no longer just dropped; it is replaced by a keyed hash (`buyer_key`) and the username itself is still not stored. | 2026-12-07, product owner; changed 2026-12-16 |
| Q-IMP-4 | Accepted files: `.csv` (UTF-8, with or without BOM; comma, semicolon or tab, detected) and `.xlsx` (the Admin picks the sheet when there are several). Not `.xls`. Limits: 10 MB and 20,000 data rows per file. | 2026-12-03, product owner accepted the proposed default |
| Q-IMP-5 | The file is read in the browser (Papa Parse for CSV, SheetJS for Excel, as in the Plan's Architecture), checked and previewed there, then the rows go to the server in one request. The server validates every row again and writes the whole import in one transaction. The original file is never stored. | 2026-12-03, product owner accepted the proposed default |
| Q-IMP-6 | No manual column mapping: a file must match one of the defined formats (Q-IMP-1). The headers are compared with each format in English and Vietnamese, ignoring case, accents and column order. A missing required column, an unknown file kind or an extra column the format does not know is reported; extra columns are still kept in `raw`. When a platform changes its export, a new format version is added. | 2026-12-03, product owner accepted the proposed default |
| Q-IMP-7 | Values: dates as `d/m/yyyy`, `yyyy-mm-dd` (with an optional time) or an Excel date number, read in Vietnam time (Q-FND-5); money as whole VND, accepting `1.234.567`, `1,234,567`, `1234567` and a `₫` or `VND` mark (a fractional part other than zeros is an error, Q-ENG-7); quantities as whole numbers above 0; order status from a list of English, Vietnamese and platform wordings mapped to `ORDER_STATUSES`. | 2026-12-03, product owner accepted the proposed default |
| Q-IMP-11 | **Ids are text.** Order, SKU, product and settlement ids are read and stored as text, never as numbers. A value in scientific notation (`5.77E+17`), with a decimal part, or (for TikTok Shop order and SKU ids) with characters other than digits is a row problem: the spreadsheet changed the id, so the file must be downloaded again and imported without opening it in Excel. In an `.xlsx`, a numeric id cell longer than 15 digits is refused for the same reason (T-147). | 2026-12-16, product owner |
| Q-IMP-12 | **File period.** On import the server stores the first and last date of the file's rows on `import_batch` (`period_start`, `period_end`), from the date column of its kind: order creation time, settlement time, expected settlement time, affiliate order time; the product file has none. The preview and the import history show it; batches imported before show a dash (T-148). | 2026-12-16, product owner |
| Q-DUP-1 | The key that says "the same record": order = shop + platform order id (its lines are replaced as a whole on update); ad spend = shop + date + campaign id (campaign name when there is no id); settlement line = shop + settlement id + platform order id (+ line reference for lines with no order). | 2026-12-03, product owner accepted the proposed default |
| Q-DUP-2 | Each row of a valid file is classified: **new** (key not stored), **updated** (key stored and a value differs), or **unchanged** (key stored and every value the same, so nothing is written). A key that appears twice in one file is a problem that refuses the file (Q-IMP-3), except for orders, where rows with the same order id are the lines of one order.  **Added 2026-12-07 (product owner):** the line key of an order is order id + SKU ID + variation. Two rows of one file with the same line key refuse the whole file (Q-IMP-3); the problem names both rows, for example "Row 14 and row 17 are the same line (order X, SKU Y): fix the file and upload it again". A row whose line key is stored from an earlier import is not an error: the preview shows the stored and the new values side by side as **changed**, and the Admin checks them before confirming. A stored line that is missing from the new file is never deleted: the preview shows it as **not in this file**, it is kept, and the confirmation counts it. | 2026-12-07, product owner |
| Q-DUP-3 | An imported row whose key is stored from another source. **Chosen: (a).** An import updates records from an earlier import or from manual entry, and the source label becomes `import_file`; it leaves records from the platform API (M9) as they are, counted as unchanged. (b) An import never changes a record from another source. | 2026-12-03, product owner chose (a) |
| Q-DUP-4 | Undo. **Chosen: (a).** No undo in M2: an import never deletes records, and a mistake is fixed by importing the corrected file. The preview names the shop and data type in large type before confirming. (b) "Undo this import" removes its new rows and restores the rows it updated, within 24 hours, and needs the previous values kept per import. | 2026-12-03, product owner chose (a) |
| Q-TPL-1 | The platform files need no template, since they are imported as downloaded (Q-IMP-1). **Chosen: (a).** Move T-39 out of M2: a TopTop template is made only for data the platforms do not export (cost of goods, purchases, expenses), with the module that uses it (M3, M4). In M2 the import page instead shows, for each supported file kind, where to download it in Seller Center. (b) Keep T-39 in M2 with templates for those types now. | 2026-12-03, product owner chose (a) |
| Q-MAN-1 | The standard manual form covers the M2 data types: one order with its lines, one ad spend line, one settlement line. Later milestones add their own record types (product cost, expense, supplier, stock adjustment, Brief 7) with the same form pattern. | 2026-12-03, product owner accepted the proposed default |
| Q-MAN-2 | **Chosen: (a).** M2 creates records only. Editing and deleting a single record come with the module lists (the Sales order list in M4, and so on), because M2 has no screen that lists records. (b) M2 adds a simple record list in Settings > Data with edit and delete for records from manual entry. | 2026-12-03, product owner chose (a) |
| Q-LOG-1 | The change log records every Admin change to Business data and settings: shops (add, rename, deactivate, reactivate), connections (connect, refresh failure, disconnect, reconnect), imports (one entry per import with its counts, not one per row), manual entries, member access changes, invitations and member removal. Each entry: who, when, action, the record type and id, and the changed fields before and after. Tokens and secrets are never written. | 2026-12-03, product owner accepted the proposed default |
| Q-LOG-2 | The change log is append-only: the app's database role can insert and read it, never update or delete it. It is kept for as long as the Business exists in M2 (a retention rule may come with M8). Only the Admin views it. | 2026-12-03, product owner accepted the proposed default |
| Q-EXP-1 | Export exists because Users are view-only and may still take their modules' data into a spreadsheet (Brief 7, Plan Roles), for example for an accountant or their own analysis. M2 has no module screens yet. **Chosen: (a).** Move T-41 out of M2: each module adds "Export CSV" to its own screen when it ships (Sales and Finance in M4, Marketing in M5), using one shared helper built with the first of them. (b) Keep T-41 in M2 with an export action on the placeholder pages of Sales, Marketing and Finance. | 2026-12-03, product owner chose (a) |
| Q-EXP-2 | The server checks the module grant and the filters, then returns the rows; the browser builds the CSV (Plan, Architecture "File export"). The file uses clear English or Vietnamese headers and whole-number amounts. At most 50,000 rows per file; above that, the user is asked to pick a shorter period. | 2026-12-03, product owner accepted the proposed default |

## Sources

- Brief 7 (Data sources: CSV and Excel import "for business records the APIs do not provide", "Importing the same file again never duplicates records", manual input by the Admin, CSV export "limited to the modules the user can open", one common structure, the source shown), 2.2 and 2.3 (only the Admin enters data, Users may export), 6 (Settings).
- Prototype: `importPanel()`, `IMP_TYPES`, `parseCsv()`, `CHG.impfile`, `ACT['imp-go']`, `ACT['imp-sample']`, `IMPORTS` (the import history columns), `ACT['exp-orders']` and the other `exp-*` actions, `exportCsv()`.
- Plan: Architecture ("File import": Papa Parse and SheetJS in the browser, preview then write, original file not kept; "File export": CSV built in the browser), Testing (Playwright flow "CSV import"), Data rules, milestone M2 done-when.
- M1: `m1-foundation.md` (T-03 source label, T-04 "not available yet", Q-SEC-*), `m1-metrics-engine.md` (Q-ENG-4 order value, Q-ENG-7 integer VND), `m1-data-model.md` ("Record source", "Extending the model").

## Platform file formats

Filled in before T-37 starts, from real export files downloaded from a seller account (the product owner arranges access). For each file kind: where it is downloaded in Seller Center, the file type (CSV or Excel), the header row in each language, one line per column (name, meaning, type, required), the key that identifies a row, and whether it carries the shop id or name (Q-IMP-8). Expected kinds, to confirm:

| Platform | File kind | Status |
| --- | --- | --- |
| TikTok Shop | Orders export | Columns written below (sample checked 2026-12-07); Q-IMP-6 headers and the Vietnamese names still to confirm |
| TikTok Shop | Ads (campaign) report | To check |
| TikTok Shop | Settlement (income) statement | Columns written below (sample checked 2026-12-07); Q-IMP-6 headers still to confirm |
| TikTok Shop | Unsettled orders (on hold) | Columns written below (sample checked 2026-12-07); Q-IMP-6 headers still to confirm |
| TikTok Shop | Affiliate orders (creator commission) | Columns written below (sample checked 2026-12-07); Q-IMP-6 headers still to confirm |
| Shopee | Orders export | To check |
| Shopee | Ads report | To check |
| Shopee | Income (payout) report | To check |

#### TikTok Shop orders export (sample checked 2026-12-07)

Downloaded from TikTok Shop Seller Center as an order SKU list: one row per SKU of an order, so an order id repeats over its lines. The file is a sheet with a header row, a description row (not data, skipped on import), then data rows. Only English headers were seen in the sample; the Vietnamese headers, the header matching of Q-IMP-6 and the file's shop identity are still to be confirmed. Required columns below are proposed, for the product owner to confirm.

| Column | Meaning (from the file's description row) | Type | Required (proposed) | Notes |
| --- | --- | --- | --- | --- |
| Order ID | Platform unique order ID. | text | Yes | Key with shop (Q-DUP-1); rows with the same Order ID are the lines of one order |
| Order Status | Current order status. | text | Yes | Mapped to ORDER_STATUSES once the full platform list is known |
| Order Substatus | Order substatus in Vietnamese. | text | No |  |
| Cancelation/Return Type | Cancellation or return/refund type. | text | No |  |
| Normal or Pre-order | Order type. | text | No |  |
| SKU ID | Platform SKU ID; the line key within an order. | text | Yes |  |
| Seller SKU | SKU the seller entered in its own product system. | text | No |  |
| Product Name | Platform product name. | text | No |  |
| Variation | Platform SKU variation. | text | No |  |
| Quantity | SKU sold quantity in the order. | whole number above 0 | Yes |  |
| Sku Quantity of return | SKU returned quantity in the order. | whole number, 0 or more | No |  |
| SKU Unit Original Price | One SKU's original price. | whole VND | Yes |  |
| SKU Subtotal Before Discount | Original price x quantity. | whole VND | No |  |
| SKU Platform Discount | Total platform discount on this SKU. | whole VND | No |  |
| SKU Seller Discount | Total seller discount on this SKU. | whole VND | No |  |
| SKU Subtotal After Discount | Subtotal before discount minus both discounts. | whole VND | No |  |
| Shipping Fee After Discount | Original shipping fee minus both shipping discounts. | whole VND | No |  |
| Original Shipping Fee | The order's original shipping fee. | whole VND | No |  |
| Shipping Fee Seller Discount | Shipping discount from the seller. | whole VND | No |  |
| Shipping Fee Platform Discount | Shipping discount from the platform. | whole VND | No |  |
| Payment platform discount | Discount from a third-party payment platform. | whole VND | No |  |
| Taxes | Taxes on the line (no description in the sample). | whole VND | No |  |
| Order Amount | Order total paid by the buyer. | whole VND | No |  |
| Order Refund Amount | Order total refund of all returned SKUs. | whole VND | No |  |
| Created Time | Order created time. | date and time, d/m/yyyy hh:mm:ss | Yes | Read in Vietnam time (Q-IMP-7) |
| Paid Time | Order paid time. | date and time | No |  |
| RTS Time | When the seller arranged shipment. | date and time | No |  |
| Shipped Time | When the order became In Transit. | date and time | No |  |
| Delivered Time | When the order became Delivered. | date and time | No |  |
| Cancelled Time | When the order became Cancelled. | date and time | No |  |
| Cancel By | Who cancelled the order. | text | No |  |
| Cancel Reason | Cancellation reason. | text | No |  |
| Fulfillment Type | Who fulfils the order (no description in the sample). | text | No |  |
| Warehouse Name | Warehouse name (no description in the sample). | text | No |  |
| Tracking ID | Order tracking number. | text | No |  |
| Delivery Option | Delivery option. | text | No |  |
| Shipping Provider Name | Shipping provider name. | text | No |  |
| Buyer Message | Buyer message (no description in the sample). | text | No | Not stored (Q-IMP-10) |
| Buyer Username | Buyer username. | text | No | Not stored (Q-IMP-10) |
| Recipient | Recipient name. | text | No | Not stored (Q-IMP-10) |
| Phone # | Recipient phone, partly masked by the platform. | text | No | Not stored (Q-IMP-10) |
| Country | Recipient country. | text | No | Buyer data, kept: province or country only (Q-IMP-10) |
| Province | Recipient province. | text | No | Buyer data, kept: province or country only (Q-IMP-10) |
| District | Recipient district. | text | No | Not stored (Q-IMP-10) |
| Commune | Recipient commune. | text | No | Not stored (Q-IMP-10) |
| Detail Address | Recipient street address, partly masked by the platform. | text | No | Not stored (Q-IMP-10) |
| Additional address information | Extra address information. | text | No | Not stored (Q-IMP-10) |
| Payment Method | Payment method. | text | No |  |
| Weight(kg) | Product weight in kg. | decimal number | No |  |
| Product Category | SKU product category. | text | No |  |
| Package ID | Package ID. | text | No |  |
| Seller Note | Seller note (no description in the sample). | text | No |  |
| Checked Status | Checked status (no description in the sample). | text | No |  |
| Checked Marked by | Who marked it checked (no description in the sample). | text | No |  |
| Order Channel | Order channel. | text | No |  |
| Creator Handle | Creator handle (no description in the sample). | text | No |  |

- **Key:** shop + Order ID for the order (Q-DUP-1); SKU ID identifies the line within the order.
- **Shop identity (Q-IMP-8):** the file has no shop id or shop name column, so Q-IMP-8 steps 2 and 3 apply (Q-IMP-9).
- **Buyer data:** the buyer columns are dropped on import, except province and country (Q-IMP-10).

Real files used for the formats are kept out of the repository, because they hold buyer data; the tests use files rebuilt with fake values.

#### TikTok Shop settlement (income) statement (sample checked 2026-12-07)

File `income_T10&11.xlsx`, downloaded from TikTok Shop Seller Center as the income export. The file has several sheets; only `Chi tiết đơn hàng` holds transaction lines and is imported. `Báo cáo` (period), `Lịch sử rút tiền` (withdrawals) and `Giải thích về phí` (fee names) are skipped. The sheet has a header row 1 and no description row; each data row is one order or adjustment, with the platform's Vietnamese headers. The sample has 68 columns, all kept in `raw`. Required columns (proposed, to confirm): `ID đơn hàng/điều chỉnh`, `Loại giao dịch`, `Thời gian quyết toán đơn hàng`, `Tổng số tiền quyết toán`. The file has no settlement id and no SKU column.

Key (Q-DUP-1): shop + `ID đơn hàng/điều chỉnh` + `Thời gian quyết toán đơn hàng` + `Tổng số tiền quyết toán`. The sample has 277 data rows for 267 ids. Five ids appear on two or three rows (10 extra rows), and no two of those rows are identical: they differ in the settled date or the settled amount, while the created time and the type are the same. Each such row is kept as its own record (decided 2026-12-07, product owner: option A, keep every row). A re-import of a row whose amount changed is stored as a new row; this risk is noted for review.

#### TikTok Shop unsettled orders (sample checked 2026-12-07)

File `Onhold-unsettled-orders-T10&11.xlsx`, downloaded from TikTok Shop Seller Center. One sheet, `Đơn hàng chưa quyết toán và kho`. Row 1 is the platform's disclaimer, row 2 the download time, row 3 the transaction count; row 5 is the header row and the data starts on row 6. Each row is one SKU of an order, so an order id repeats over its lines (as in the orders export). Required columns (proposed, to confirm): `ID đơn hàng/điều chỉnh`, `Loại giao dịch`, `Số tiền quyết toán ước tính`, `Thời gian quyết toán dự kiến`, `Lý do chưa quyết toán`, `ID SKU`, `Số lượng`.

Key (Q-DUP-1): shop + `ID đơn hàng/điều chỉnh`. The lines of one order are replaced as a whole, as for the orders export. When the order later appears in the settlement statement, its unsettled lines are replaced by the settled one.

#### TikTok Shop affiliate orders (sample checked 2026-12-07)

File `affiliate_orders_T10&11.xlsx`, one sheet `Sheet1`, header row 1, data from row 2. One row is one SKU of an order paid to a creator (affiliate). The sample has 127 rows, 127 distinct order and SKU pairs, all `Đã quyết toán`, all VND, all platform TTS. The sheet's declared range is shorter than its cells; the reader widens it (see the settlement file). Columns kept in `raw`. Required columns (proposed, to confirm): `ID đơn hàng`, `ID SKU`, `Trạng thái đơn hàng`. Used columns: `Số tiền thanh toán`, `Thanh toán hoa hồng tiêu chuẩn ước tính`, `Thanh toán hoa hồng tiêu chuẩn thực tế` (blank is null), `Thanh toán hoa hồng Quảng cáo cửa hàng ước tính`, `Thanh toán hoa hồng Quảng cáo cửa hàng thực tế`, `Thời gian thanh toán`, `Tên người dùng nhà sáng tạo`, `Tên sản phẩm`, `Tên SKU`.

Key (Q-DUP-1): shop + `ID đơn hàng` + `ID SKU`. Two rows with the same key refuse the file. A stored row with the same key is updated when an amount changed, unchanged otherwise.

Stored in `affiliate_line` (M2 tables, see the data model).

## Records added in M2

M2 adds these tenant tables with one new migration. The fields below are the first guess; they are corrected once the platform file formats are known. Each has `business_id` with RLS (Q-FND-2), `shop_id` with a composite foreign key to `shop (business_id, id)`, `source_code` (`record_source`), `import_id` (the import that last wrote it, nullable), `created_at`, `updated_at`, and money as `bigint` VND. The exact columns are added to `docs/design/m1-data-model.md` (a new section "M2 tables") as the first step of T-37 and reviewed there.

| Table | Fields (required in bold) | Key (Q-DUP-1) |
| --- | --- | --- |
| `sales_order` | **platform order id**, **order time**, **status** (`ORDER_STATUSES`), buyer note | shop + platform order id |
| `order_line` | **SKU** (platform SKU text; mapped to products in M3), product name, **quantity**, **unit price**, discount (default 0) | replaced with its order |
| `ad_spend` | **date**, campaign id, **campaign name**, **spend**, impressions, clicks, attributed revenue | shop + date + campaign |
| `settlement_line` | **settlement id**, **settled date**, platform order id, line reference, gross amount, platform fee, transaction fee, shipping fee, adjustments, withheld tax, **net amount** | shop + settlement id + order id or line reference |
| `import_batch` | file kind and format version, shop, file name, file size, sheet, row counts (total, new, updated, unchanged), status, imported by, time | (history, T-38) |
| `data_change_log` | actor, action, record type, record id, before and after (`jsonb`), time | (append-only, T-08) |

- Every imported row also keeps its whole original row as `raw` (`jsonb`, column names as in the file), so a later module can use a column M2 did not map (Q-IMP-1).
- `shop` gains the platform shop identity found in files (Q-IMP-8), in a new migration.
- `sales_order` avoids the SQL reserved word `order`. Order value stays quantity x unit price - discount (Q-ENG-4); the engine computes it, no total is stored.
- Withheld tax is stored as the platform reports it; the app calculates no tax.
- Missing optional numbers are stored as null, not 0, so the screens can show "not available yet" (T-04).

## Behavior

### Import a file (T-37)

Settings > **Data import**, Admin only. The steps, as one page with a step indicator:

1. **Choose the shop** (active shops only). The platform follows from the shop.
2. **Upload:** pick or drop one file downloaded from the platform, unchanged (Q-IMP-4). File-level checks run at once: type, size, rows, readable text.
3. **Check:** the app detects the file kind from its headers (Q-IMP-6), checks that the file belongs to the chosen shop (Q-IMP-8) and validates every row. If anything is wrong, the file is refused (Q-IMP-3): the page lists every problem with row number, column and reason in plain words (for example "Row 14, Quantity: must be a whole number above 0"), the list downloads as CSV or as Excel (`.xlsx`), with the same rows and formula protection, and the Admin fixes the file and uploads it again.
4. **Preview** (only for a file with no problem): the shop, platform and file kind in large type, the first 20 rows, and the counts the import will give: new, updated, unchanged (T-38).
5. **Confirm:** a dialog repeats the shop, file kind and counts, then "Import N rows" (solid primary). Nothing is written before this.
6. **Result:** the counts and a link to the import history.

- The server checks the Admin role, the shop and every row again (Q-SEC-2) and repeats the shop check (Q-IMP-8). It writes all rows of the file in one transaction with source `import_file` (Q-IMP-5), or none: a problem found on the server, or a server failure, writes nothing and says so.
- One import at a time per Business: a second confirm while one is running gets "An import is already running".

### Duplicates and import history (T-38)

- Classification and keys: Q-DUP-1, Q-DUP-2, Q-DUP-3. The preview already shows the expected new, updated and unchanged counts, computed by the server from the keys without writing.
- An import never deletes a stored record that is missing from the file.
- **Import history** under the import steps: time, data type, shop, file name, rows, new / updated / unchanged, who imported (Prototype `IMPORTS`). Newest first, 20 per page.
- Each import also writes one change-log entry (Q-LOG-1).

### Template files (T-39, moved to M3)

- Q-TPL-1. When T-39 ships in M3: templates for the data the platforms do not export, in CSV (UTF-8 with BOM) and `.xlsx`, the header row only in the active language, and a "Guide" sheet in the `.xlsx` with each column's meaning, format and whether it is required.

### Standard manual entry form (T-40)

- Settings > Data import has a second action, "Add by hand", next to "Import a file". The Admin picks the data type and shop, fills the form (Q-MAN-1), and sees a confirmation summary before saving.
- The form uses the same Zod schema as the import rows, so a value valid in one is valid in the other. Field errors show under the field when it loses focus and again on submit.
- Saving writes the record with source `manual_entry` and a change-log entry. A record whose key already exists is refused with "This order already exists" (no silent update).
- An order form adds and removes lines; it needs at least one line.
- Edit and delete: Q-MAN-2.

### Export CSV (T-41, moved to M4)

- Q-EXP-1 and Q-EXP-2. Built with the first module screen in M4 (Sales, Finance), then reused by Marketing in M5. Admins and Users both export; a User only from modules granted to them (orders need Sales, ad spend needs Marketing, settlements need Finance). The API checks the grant (Q-SEC-1, T-14), not only the button.
- The export follows the selected period, platform and shop. Orders are in range by order time, ad spend by date, settlements by settled date.
- File name: `toptop-{type}-{from}-{to}.csv`. UTF-8 with BOM.
- Missing values are empty cells, never 0. Amounts are whole numbers with no separators, so spreadsheets read them as numbers.

### Data change log (T-08)

- Q-LOG-1 and Q-LOG-2. The log is written in the same transaction as the change, so a change never happens without its entry.
- Settings > **Change log**, Admin only: time, who, action, record (type and name or id), and a "Details" disclosure with the changed fields before and after. Newest first, 50 per page, filters by record type and date range.
- System Admin actions stay in `system_audit_log` (Q-SYS-6); the two logs are separate.

## UI

Follows `docs/design/ui-ux.md` and the shell in `m1-foundation.md`.

- **Import steps:** one `surface` card; the step indicator is a row of numbered pills, the current step `soft` primary, finished steps with a check. On phones the indicator shows "Step 2 of 6" and the current label only.
- **One solid primary button per step** (Continue, then Import N rows). Back and Cancel are `ghost`; Download problem list is `outline`.
- **File drop zone:** a dashed-border area that also works as a button (keyboard and screen reader), naming the accepted types and limits.
- **Problem list:** an error `Alert` at the top ("The file was not imported: 12 problems to fix"), then a table of row, column and reason; below `md` each problem becomes a stacked card. Nothing on this step offers a partial import.
- **Preview table:** horizontal scroll is allowed inside the table card only, never on the page; numbers use `tabular-nums`; error cells use the `error` text shade with the reason in a `title` and in the error list.
- **Counts** are `Badge`s: new `success`, updated `secondary` (soft primary is reserved for selection), unchanged `secondary`.
- **Source label:** the shared `SourceLabel` (T-03) shows on every record in previews and later lists.
- **Missing values** in previews and forms show the "not available yet" note (T-04), never 0.
- **Confirmation dialogs** repeat the shop and data type; the confirm button is solid primary for import and save.
- **Change log:** a table on desktop, stacked cards below `md`; the before and after details use a definition list, not raw JSON.
- **Export action (M4 onward):** an `outline` button with a download icon in the page header area of each module screen; disabled with a note when the range has no rows.
- **Text and access:** every string from the catalogs in both languages; long file and shop names cut with an ellipsis and a `title`; every step works by keyboard; check every screen in Vietnamese and English, light and dark, on a phone and a desktop width.

## Security baseline

M1's measures apply unchanged (Q-FND-2, Q-SEC-1 to Q-SEC-7). M2 adds:

- **Authorization:** import, manual entry, templates, the import history and the change log are Admin only, deny by default; export needs the module grant of the data type. The System Admin reaches none of them (T-17).
- **Tenant isolation:** every new table has `business_id`, RLS and composite foreign keys to `shop`; the shop id in an import or entry is checked against the Business before writing.
- **Validation:** the server never trusts the browser's parse: every row is checked again with the same Zod schema. Unknown fields are dropped. The request body is capped (rows and bytes, Q-IMP-4).
- **Spreadsheet formula injection:** exported cells and the error-list CSV that start with `=`, `+`, `-`, `@`, tab or carriage return are prefixed with `'`. Imported text is stored as text and escaped on display.
- **Files:** the file is parsed in the browser and never uploaded or stored (Q-IMP-5). Excel files are read as data only; macros and formulas are not evaluated (SheetJS reads stored values).
- **Rate limits:** confirming an import is limited to 30 per hour per Admin; export to 60 per hour per user. Over the limit: HTTP 429.
- **Change log integrity:** append-only for the app role (Q-LOG-2); no token, secret or invitation token is written to it.

## Edge cases

Import and duplicates:

- The same file is imported twice: the second import shows every row as unchanged and writes nothing new.
- The same order appears in two files with a changed status: the second import updates it and replaces its lines.
- A row's key exists from manual entry or the platform API: Q-DUP-3.
- The Admin picks the wrong shop, or a seller with several shops or accounts mixes up their files: the file is refused with a message naming the shop it appears to belong to (Q-IMP-8).
- A file that holds rows of two shops: refused (Q-IMP-2, Q-IMP-8).
- The first import of a shop whose file carries no shop identity: the Admin must confirm the shop in an extra step (Q-IMP-8) (Q-IMP-8, Q-IMP-9).
- One wrong row in a file of 5,000: the whole file is refused with that one problem listed (Q-IMP-3).
- The platform changes its export columns: the file is refused as an unknown or incomplete format until a new format version is added (Q-IMP-6).
- A file with no data rows: refused at the file check.
- A CSV saved by Excel in a legacy Vietnamese encoding (not UTF-8): accented letters break; the preview warns "The file is not UTF-8; save it as CSV UTF-8" when it finds replacement characters.
- Ambiguous dates such as `03/04/2026`: read as day/month (Q-IMP-7); `yyyy-mm-dd` is never ambiguous.
- Amounts with decimals (`12.5`), negative quantities, a future order time more than one day ahead, or an unknown status: listed problems that refuse the file.
- An order with lines spread over non-adjacent rows: grouped by order id; lines of the same order with different order times or statuses are a problem that refuses the file.
- Very large files (over the limits): refused before reading the whole file.
- The shop is deactivated between preview and confirm: the confirm is refused, "This shop is inactive".
- Two Admin tabs confirm imports at once: the second waits or is refused (one import at a time).

Manual entry, export and change log:

- A manual order with an id that exists: refused, no update.
- A User opens the import or entry URL or calls its API: hidden in the UI and HTTP 403 from the API.
- A User exports from a module they were not granted, or edits the export URL: HTTP 403, no rows.
- An export over 50,000 rows: refused with the request to pick a shorter period (Q-EXP-2).
- A value starting with `=` in an exported cell: prefixed with `'`.
- A change that fails after its log entry: the transaction rolls back both.
- An Admin tries to edit or delete a change-log entry through the API: there is no route; the database role cannot either.

## Acceptance criteria

- [ ] An Admin can pick a shop, upload a TikTok Shop or Shopee export file unchanged (`.csv` or `.xlsx`), see its kind detected, preview, and save only after confirming; a User can do none of it, in the UI or the API.
- [ ] Each supported file kind has a written format (columns, types, required) in this spec, and every column of every row is stored, the unmapped ones in `raw`.
- [ ] A file with any problem is refused as a whole; every problem is listed with row, column and reason, and the list downloads as CSV; nothing is written.
- [ ] A file that belongs to another shop is refused with a message naming that shop (Q-IMP-8); an automated test covers each check.
- [ ] The server re-validates every row and writes an import in one transaction with source `import_file`; the original file is not stored.
- [ ] Each row is classified new, updated or unchanged by the keys of Q-DUP-1; importing the same file twice adds nothing; an automated test proves it for each file kind.
- [ ] The import history shows time, data type, shop, file, row counts and who imported.
- [ ] The manual form validates with the same schema as the import, shows a confirmation before saving, and stores the source `manual_entry`.
- [ ] Every Admin entry and edit listed in Q-LOG-1 writes a change-log entry in the same transaction; the Admin can view and filter the log; the app role cannot update or delete entries.
- [ ] The new tables have RLS; the isolation test shows an Admin of Business A cannot read or write Business B's records, imports or log.
- [ ] Every new route has a permission check and a validation schema, and the permission-matrix test covers Admin, User and System Admin.
- [ ] The Playwright "CSV import" flow passes (Plan, Testing).
- [ ] Every screen works in Vietnamese and English, light and dark, on a phone and a desktop width, with no page-level sideways scroll.

## Out of scope for M2

- Platform product files (the TikTok Shop product batch-edit template with SKU, price and warehouse quantity): not imported in M2; reviewed for the product and SKU mapping in M3.
- Metrics and screens built from the imported data: each module does this when it ships (M3 onward).
- Templates for data the platforms do not export (T-39, M3) and CSV export (T-41, M4).
- Editing and deleting single records (Q-MAN-2).
- Reports and their export (M7).
- Platform data pulled by API (M9).
- PDF export (M7 reports).
