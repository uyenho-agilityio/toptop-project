# Spec: M3 Products, Inventory Items and Platform Links

**Tickets:** T-39, T-64, T-65, T-66, T-135
**Milestone:** M3
**Status:** Approved by the product owner on 2026-12-08.

## Terms

| On screen | Meaning |
| --- | --- |
| Inventory item | A physical thing the shop counts (an internal SKU). Only inventory items hold stock. |
| Platform product | What a buyer orders on a platform. The platform issues its SKU ID; each shop has its own. It holds no stock. |
| Platform link | A recipe: one platform product = one or more inventory items × a quantity. |

## Decisions

| ID | Answer |
| --- | --- |
| Q-CAT-1 | The product catalog is one for the whole Business, shared by all platforms and shops. |
| Q-CAT-2 | A **product** has one or more **inventory items**. Each different variant (size, weight, colour) is its own inventory item. A combo is not an inventory item. |
| Q-CAT-3 | The Admin names variant dimensions and their values, up to 3 dimensions. Each combination is one inventory item. Nothing is hard-coded for any industry. |
| Q-CAT-4 | SKU codes are optional when entering an item. If left empty, the app generates one. A code is unique within the Business. |
| Q-CAT-5 | Categories are a single level, optional. Items without one show "Uncategorised". The database has a parent-category column, left empty in M3. |
| Q-CAT-6 | An item with history can only be **deactivated**, never deleted. |
| Q-CAT-7 | The Admin sets the unit of measure for each item. Quantities are always whole numbers. |
| Q-CAT-8 | Optional: a purchase unit and a conversion factor to the stock unit. |
| Q-MAP-1 | A platform product is identified by shop + the platform's SKU ID. The seller's own SKU code is not a key, because it can be empty or duplicated. |
| Q-MAP-2 | A link has one to many lines of "inventory item × quantity": single units, multi-unit packs, mixed combos, free gifts. |
| Q-MAP-3 | Two sources bring platform products into the app: order files (already in M2) and the **platform product file** (T-135). Same rule for both: a match is linked; no match creates a "Pending confirmation" item. |
| Q-MAP-4 | Import of a platform file records platform products only, in the state **Pending confirmation**, and creates no item in Inventory. The shop owner creates items with the action "Create items from pending platform products". Before it runs, the app shows how many platform products are pending and how many are already standardised, and asks the owner to export a backup first (Q-TPL-3). The action only adds: it creates one draft item per product line of the shop, and links every pending platform product it can match to that item: a single product of the line, or a combo with a pack number ("Combo N", "Lốc N", "Thùng N") linked with quantity N. Each linked product is marked linked, and its platform stock becomes the item's opening count (Q-MAP-5). A pending product it cannot match, or a combo with no pack number, stays pending for the Admin to confirm. It never deletes, renames or changes an existing item or an already linked platform product. The Admin confirms the rest: "single item" or "combo of item X × N" on the platform product; a combo confirmed as such creates no item and has none to remove. | Amended 2026-12-21: bulk confirm covers single items only (P-CAT-3). Amended 2026-12-21 (T-157 review): a combo creates no pending item in Inventory. Amended 2026-12-22: import creates no item; the create action does, as above. Amended 2026-12-22 (Admin decision): the create action links what it can match, so those products are not confirmed one by one. |
| Q-MAP-5 | Stock in a platform file is a figure per platform. When the Admin confirms a link and the item has no stock yet, that platform's stock of the product becomes the item's **opening stock** (one opening entry, not a purchase). Stock of several platforms is never added together. Once the item has stock, the platform figure is shown next to the app's own stock only. The listing price is used only as an **estimated unit cost**, labelled "from listing price", editable by the Admin (P-VAL-5). Amended 2026-12-21 (T-156, T-157). Amended 2026-12-22 (Admin decision: opening stock from one platform, no sum). |
| Q-MAP-6 | A combo is suggested from a platform file only when the name or variant says "Combo N" and the seller SKU ends with "_N", with the same N in both. The suffix is read as a number, so "_8" and "_08" both mean 8. The suggestion is the base item (the seller SKU without the suffix) times N; the Admin confirms it. A row where only one signal is present, or where the two disagree, is not suggested: it goes to the Admin to decide. Added 2026-12-21 (T-156). Amended 2026-12-21 (T-157 file review). |
| Q-MAP-7 | When a platform product is a combo under Q-MAP-6 and exactly one active item has the base code, the product is linked to that item with quantity N, state **linked**, and no new item is created. The seller SKU must also appear on only one platform product (P-CAT-1). If no base item exists, the product stays **Pending confirmation** with no item (Q-MAP-4). The shop owner may change the link later (P-CAT-2). Unlike Q-MAP-6, where the Admin confirms the suggestion, here the shop owner chooses the link first and changes it later. Added 2026-12-22 (Q-MAP-7). |
| Q-TPL-2 | Template files (CSV and .xlsx) for: products and items, opening stock, purchase records, and platform products with their item links. Templates for cost and expenses come in M4. Amended 2026-12-22: the products and items template gains a status column; the platform products template is added (used by the export of Q-TPL-3). |
| Q-TPL-3 | The shop can export its current items (the items already standardised in the Inventory tab) as an .xlsx file in the same layout as the import template, so the export can be imported again to restore. Platform products are not exported: the platform file can always be exported again from TikTok. The Admin can export at any time; the app suggests exporting before the create action runs. Added 2026-12-22. Amended 2026-12-22: items only, as .xlsx (approved by the Admin). |

## Behaviour

### Item list (Inventory tab, T-64)

- Columns: name, variant, SKU code, category, selling price, main supplier, stock, threshold, status. Money columns follow the permissions in `m3-suppliers.md` (Q-PERM-1).
- Search by name or code. Filter by category, status, "Pending confirmation", "Opening stock not entered".
- The Admin adds, edits, and deactivates. The form requires only the product name and the unit of measure.

### Configuration attributes (T-66)

Unit of measure, purchase unit, variants, tracking mode, own lead time, safety stock, manual reorder threshold. Pick from lists wherever possible.

### Platform links (T-65)

1. After an import, if new platform products appear, the app takes the Admin to the confirmation screen.
2. Each row shows the platform product name, variant, code, shop, and the number of orders waiting.
3. Actions: **Single item**, **Combo**, **Link to an existing item**. Several rows can be selected.
4. Once confirmed, the app deducts stock for the orders that were waiting.

### Import platform product files (T-135)

- Reuses the M2 import flow: pick the shop, upload, preview, confirm; one bad row refuses the whole file.
- M3 supports only platforms that have a template file. Other platforms are **skipped for now** until their template is available.

### Templates (T-39)

Downloaded from the import screen. The same validation rules as the manual entry form.

## Edge cases

- Two platform products with the same seller SKU code: no automatic link; both go to "Pending confirmation".
- Changing a link that is in use: applies to new orders; orders already deducted keep their result (P-CAT-2).
- Importing the same file again: creates no new items and does not deduct twice.
- Deactivating an item that sits in a link: warn before saving.

## Additional decisions (approved 2026-12-08)

| ID | Answer |
| --- | --- |
| P-CAT-1 | Automatic linking happens only when the seller's SKU code matches exactly one item and that code appears on only one platform product. Otherwise the product stays "Pending confirmation". |
| P-CAT-2 | Changing a link does not recalculate old orders. To correct old figures, the Admin recounts stock. |
| P-CAT-3 | Bulk confirm handles single items only. A row that is a suggested combo is confirmed one by one. Added 2026-12-21 (T-155). |
| P-CAT-4 | "Select all" on the pending list selects the rows on the current page only (list pagination rule). Added 2026-12-21 (T-155). |

## Acceptance criteria

- [ ] One inventory item receives orders from several platforms and holds one stock figure.
- [ ] A combo deducts the right quantity from each component item.
- [ ] An unknown platform product creates a "Pending confirmation" item shown on the confirmation screen.
- [ ] Two items cannot share a SKU code within one Business.
- [ ] A User cannot add, edit or confirm anything (checked in the API).
