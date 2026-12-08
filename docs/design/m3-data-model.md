# M3 Data Model

**Status:** Approved by the product owner on 2026-12-08. Table and column names are in English because the code uses them.

## General rules

- Every table has `business_id` and RLS; composite foreign keys `(business_id, id)` as in M2.
- Money is `bigint` VND; quantities are whole numbers.
- The stock ledger and payment records are append-only: rows are added, never updated or deleted (a cancelled payment is marked, not removed).

## Tables

| Table | Main columns | Notes |
| --- | --- | --- |
| `product_category` | name, parent_id | `parent_id` left empty in M3 |
| `product` | name, category_id, tracking_mode (`quantity`, `lot`, `serial`), option_names (up to 3), status | |
| `sku` | product_id, code, option_values, unit, sale_price, safety_stock, manual_reorder_level, lead_time_days, status (`draft`, `active`, `inactive`) | Inventory item; `code` unique within the Business |
| `sku_purchase_unit` | sku_id, name, factor | Purchase unit |
| `listing` | shop_id, platform_sku_id, seller_sku, name, variation, status (`pending`, `linked`) | Platform product; key shop + platform_sku_id |
| `listing_component` | listing_id, sku_id, quantity | The platform link recipe |
| `stock_location` | name, is_default | One default row per Business |
| `stock_movement` | sku_id, location_id, lot_id, type, quantity (signed), cost_amount, occurred_at, order_line_id, purchase_line_id, reason, created_by | Stock ledger |
| `stock_count` | sku_id, location_id, counted_quantity, counted_at | Checkpoint |
| `sku_stock` | sku_id, location_id, quantity, stock_value | Balance, updated in the same transaction as the ledger |
| `lot` | sku_id, code, expiry_date, manufactured_date | |
| `serial_unit` | sku_id, serial, status (`in_stock`, `sold`, `returned`, `damaged`), purchase_line_id, order_line_id | Unique per sku |
| `return_item` | order_line_id, sku_id, quantity, outcome (`pending`, `sellable`, `damaged`, `not_received`), resolved_at | Returns awaiting receipt |
| `inventory_setting` | sales_average_days, expiry_warning_days, slow_moving_days | One row per Business |
| `supplier` | name, contact, phone, email, address, notes, lead_time_days, credit_days, status | |
| `sku_supplier` | sku_id, supplier_id, is_primary | One main supplier per sku |
| `purchase` | supplier_id, status (`waiting`, `received`, `cancelled`), ordered_at, received_at, due_date | |
| `purchase_line` | purchase_id, sku_id, unit_name, factor, quantity, received_quantity, unit_price, line_amount | |
| `supplier_payment` | purchase_id, amount, paid_at, method_id, note, voided_at, void_reason | |
| `payment_method` | name | List of payment sources |

## Links to M2 tables

- `order_line.sku` of an order from a file holds the platform's SKU ID, so it joins to `listing` through the order's shop. An order entered by hand holds the code the Admin typed; codes that do not match go to "Pending confirmation".
- The seller's SKU code and the time of shipment are in the order's `raw` data; M3 reads them from there.
- Orders imported before M3 are added to `listing` once at deployment, with no re-import.

## Extensions that need no rebuild

- Several stock locations: add rows to `stock_location` and the screen.
- Multi-level categories: fill `parent_id`.
- Deliveries in several parts: add a receiving table under `purchase_line`.
- API sync (M9): writes to `listing` and orders, the same as the file import does now.
