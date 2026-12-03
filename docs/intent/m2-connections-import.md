# Milestone 2 Intent: Platform Connection and Data Import

**Milestone:** M2, "Platform connection and data import" (9 tickets, see `docs/tickets/`)
**Source:** Build Plan, section 5 (Milestones and tasks)
**Status:** Approved by the product owner on 2026-12-03.

## Goal

Milestone 2 lets an Admin describe the shops a Business sells from and bring that Business's data into TopTop. An Admin adds shops, connects a TikTok Shop or Shopee account to a shop through the platform's authorization flow, and sees whether each connection works. Data does not arrive from the platforms yet (automatic sync is M9): it arrives by importing the report files the platforms let sellers download, unchanged, or by entering records by hand. Every record carries its source, a file imported twice never doubles the numbers, and every Admin change to business data is written to a change log. Any user can filter the numbers by platform and shop.

M2 keeps every M1 rule: only the Admin enters or changes data, Users are view-only, the Tax tab stays hidden from Users, the System Admin gets no Business data, the app calculates no tax, missing data is shown as "not available yet" instead of 0, and all numbers come from the one metrics engine.

## Definition of done

An Admin adds a shop and connects TikTok Shop and Shopee (or only imports files). Orders, ad spend and platform settlements arrive in the app from the platforms' own export files (or by manual entry), each with a source label; a file with any problem, or one that belongs to another shop, is refused whole. Re-importing a file does not duplicate rows, and every import is listed in the import history. The connection status of each shop is visible, and an expired or failed connection is flagged to the Admin. The Overview numbers follow the platform and shop filters. Every Admin entry and edit appears in the change log. The connection flow counts as done when it works against mock data or the platform test environment; checking with a real shop belongs to M9.

## Changes from the Build Plan

Each one is a decision row in the spec, decided by the product owner on 2026-12-03.

- **M2 imports the platforms' own export files, unchanged.** The Admin downloads reports from TikTok Shop Seller Center or Shopee Seller Centre and imports them as they are. M2 defines a fixed format per file kind so the app can read it, and stores every column of every row. M2 builds no metrics from them: each module takes the data it needs when it ships (Q-IMP-1). This needs real export files from a seller account before T-37 starts. M2 adds the tables that hold orders, ad spend and settlements; the M1 intent said M4 adds the orders table, so M4 now adds only the cost tables.
- **A file is imported whole or not at all.** One wrong row refuses the whole file, with every problem listed, so the Admin fixes the file and imports it in one go (Q-IMP-3).
- **A file must belong to the chosen shop.** A seller with several shops or accounts cannot put one shop's data into another; a mismatch refuses the file and says which shop it belongs to (Q-IMP-8).
- **Templates and CSV export leave M2.** The platform files need no template, and export has no module screen to live on yet. T-39 (templates for data the platforms do not export) moves to M3 and T-41 (CSV export) to M4, the modules that use them (Q-TPL-1, Q-EXP-1). M2 goes from 11 tickets to 9.
- **The engine reads orders from the database in M2.** The Overview's Orders and Revenue cards switch from the M1 demo numbers to the imported orders, so the platform and shop filters have something to filter. Q-ENG-2 said M4 adds the database read; it moves to M2 (Q-FLT-3).
- **"Trigger a connection-error alert" means an in-app notice in M2.** The alert engine and notification delivery come in M6; M2 shows an Admin-only notice and the M6 alert reuses the same condition (Q-CON-6).
- **Manual entry creates records; it does not edit them.** Editing and deleting single records come with the module lists (Sales order list in M4, and so on). An imported record is corrected by importing the fixed file again (Q-MAN-2).

## Out of scope for M2

- Template files (T-39, now M3) and CSV export (T-41, now M4).
- Pulling orders, ad spend, settlements or fees from the platforms, webhooks and scheduled sync (M9). M2 stores tokens and keeps them fresh; it calls no data API.
- Checking the connection flow with a real shop (M9).
- Products, SKUs and SKU mapping (M3); purchases and suppliers (M3); cost of goods, expenses and cost or profit processing (M4).
- Module screens with real data beyond the Overview cards: Sales, Marketing and Finance screens (M4, M5).
- Alert rules, thresholds and notification delivery (M6).
- Business settings such as name, currency and time zone (M6, ticket `setbiz`).
- Several Businesses per account and the Business switcher (M8).

## Where the details are

- Capability specs: `docs/spec/m2-shops-connections.md` (T-23, T-30, T-31A, T-32A, T-36) and `docs/spec/m2-import-entry.md` (T-08, T-37, T-38, T-39, T-40, T-41), each starting with its decisions.
- Tickets: `docs/tickets/T-xx.md`.
- The M1 rules M2 builds on: `docs/spec/m1-*.md`, the data model in `docs/design/m1-data-model.md`, and the UI rules in `docs/design/ui-ux.md`.
