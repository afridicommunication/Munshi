# Munshi — Mobile Phones & Accessories Management OS

**Munshi** is a full-spectrum store, inventory, billing, and ledger management system built for mobile phone (IMEI-serialized) and accessories businesses. It unifies fast counter POS billing, serialized phone lot tracking (PTA / Non-PTA / JV), rack-level accessories warehousing, dealer credit (*baqi*) and cash-loan ledgers, financial reporting, role-based staff controls, and offline-first PWA resilience in one responsive web application.

---

## Visual Tour

### Overview Dashboard
Real-time daily pulse with exact PKR KPIs, interactive revenue and phone stock charts, recent bills, pending *baqi*, low-stock alerts, and quick actions.

![Overview Dashboard](docs/screenshots/dashboard.png)

### Point of Sale (POS) — Phones & Accessories
Desktop split-pane POS with a sticky, independently scrolling **Phones / Accessories** catalog on the left and a scrollable **Cart, Dealer Credit & Checkout** pane on the right. Supports barcode/IMEI camera scanning, parked bills (`F6`), multi-unit pricing (`Pc` / `Doz` / `Ctn`), inline rate & discount editing, and one-tap add/remove (`×`) directly on catalog cards.

| Phones (IMEI) Catalog & Live Cart | Accessories Catalog & Cart Item Controls |
| :---: | :---: |
| ![POS Phones View](docs/screenshots/pos.png) | ![POS Accessories View](docs/screenshots/pos-accessories.png) |

### Serialized Mobile Phones (IMEI) & Accessories Inventory
Track individual phones by 15-digit IMEI, lot number, storage, color, battery health, and PTA status alongside multi-unit accessories and physical rack locations.

| Mobile Phones (IMEI & Lots) | Accessories Stock Catalog |
| :---: | :---: |
| ![Phones IMEI Inventory](docs/screenshots/phones-imei.png) | ![Accessories Stock](docs/screenshots/accessories.png) |

### Physical Racks & Shelves
Shelf-by-shelf stock visibility across display shelves (`SH-01`–`SH-12`) and phone vaults (`VLT-01`) with instant stock transfers, adjustments, and low-stock drawers.

![Racks and Shelves](docs/screenshots/racks.png)

### Dealers, Baqi & Ledger Statements
Complete dealer directory with clickable KPI quick-filters (*Total Dealers*, *Total Due*, *Over Limit*) and per-dealer ledger profiles combining bills, cash loans, payments, credit limit meters, print statements, and WhatsApp follow-ups.

| Dealers & Baqi Directory | Dealer Ledger & Credit Profile |
| :---: | :---: |
| ![Dealers Directory](docs/screenshots/dealers.png) | ![Dealer Ledger Profile](docs/screenshots/dealer-ledger.png) |

### Billing, Payments & Analytics
Full invoice history, cash collection logs, and interactive business analytics — all equipped with date-range presets, customizable column views, and printable views.

| Bills & Invoices | Cash In / Payments |
| :---: | :---: |
| ![Bills and Invoices](docs/screenshots/bills.png) | ![Cash In Payments](docs/screenshots/payments.png) |

| Reports Hub | Settings & Hybrid Sync |
| :---: | :---: |
| ![Reports Hub](docs/screenshots/reports.png) | ![Settings and Backend Sync](docs/screenshots/settings.png) |

### Mobile-First Responsive UI
Clean mobile navigation, full-width 50/50 action grids (including the 2 / 1 / 2 Overview action strip), bottom-sheet drawers on mobile (side drawers on desktop), and dedicated **Products / Cart** tabs on POS.

| Mobile Overview | Mobile POS |
| :---: | :---: |
| <img src="docs/screenshots/mobile-overview.png" alt="Mobile Overview" width="320" /> | <img src="docs/screenshots/mobile-pos.png" alt="Mobile POS" width="320" /> |

---

## Key Features

### 1. Dual-Catalog Point of Sale (POS)
- **Phones & Accessories in One Bill**: Sell unique IMEI-tracked phones (`PTA Approved`, `Non-PTA`, `JV / Locked`) alongside accessories by **Piece (`Pc`)**, **Dozen (`Doz`)**, or **Carton (`Ctn`)**.
- **Fast Catalog Controls**: Tap anywhere on a card to add to cart; tap the quick-remove (`×`) button on in-cart phone or accessory cards to undo without switching tabs.
- **Redesigned Cart Item Cards**: Clear hierarchy with full-width product names, rack & stock info, right-aligned line subtotals, single-row unit/quantity steppers, and clean `Rate` / `Discount` inputs.
- **Parked Bills Queue**: Park up to 6 active customer bills (`F6`) during rush hours and resume any bill seamlessly while keeping parked IMEIs protected from double-selling.
- **Camera & USB Barcode / IMEI Scanner**: Built-in camera scanner (`Alt + C`) plus keyboard-wedge scanner support.
- **Keyboard Shortcuts**: `F4` (focus cash received), `F6` (park bill), `F10` (instant cash & print), `Ctrl + Enter` (save bill & print), `Cmd/Ctrl + K` (global command palette).
- **Credit Limit Enforcement**: Real-time projected dealer balance check with manager override approval when a sales worker exceeds a dealer's credit limit.

### 2. Mobile Phones (IMEI) & Lot Management
- **Lot Intake & Bulk Scanning**: Receive Dubai/supplier lots with batch IMEI scanning, purchase cost, selling price, storage, color, battery health, and PTA status.
- **Lifecycle Tracking**: Tracks every unit across `available`, `sold`, and `returned` states with buyer/invoice traceability.
- **Interactive Quick-Filter Stat Cards**: Click KPI cards (*Total Units*, *Available*, *Sold*, *Stock Value*) to filter tables instantly.

### 3. Accessories & Multi-Rack Warehouse
- **Shelf-Wise Stock Ledger**: Map every SKU across multiple physical racks and storage bays.
- **Stock Movements & Adjustments**: Transfer quantities between shelves or record audited stock fixes with reasons.
- **Low-Stock Alerts**: Live reorder counts in the sidebar, header, and slide-over Low Stock Drawer.

### 4. Dealers, Baqi & Cash Loans
- **Unified Dealer Account**: Tracks billed sales, cash/bank/Easypaisa/JazzCash/cheque payments, and standalone **Cash Loans** (with reversal support) in a single running ledger.
- **Credit Meters & Quick Actions**: Instant balance status, one-click *Collect Cash*, *New Bill*, *Give Loan*, *Print Statement*, and *WhatsApp Reminder*.
- **Walk-in Cash Default**: POS defaults to Walk-in Cash with one-tap toggle to named dealers or inline *New Dealer* creation.

### 5. Universal Filtering, Column Views & Date Ranges
- **Date Range Filter**: Reusable presets across Dashboard, Phones, Dealers, Dealer Ledger, Bills, Payments, Reports, Stock Movements, Stock Adjustments, and Activity Log — *Today*, *Yesterday*, *This Week*, *Last 7 Days*, *Last 30 Days*, *This Month*, *All Year*, *All Time*, and *Custom Range*.
- **Customizable Table Columns**: Show/hide columns, reorder columns, click column headers to sort, and automatically persist preferences per table in `localStorage`.

### 6. Role-Based Access Control (RBAC) & Audit Trail
- **Three Built-in Roles**: `Owner / Admin`, `Store Manager`, and `Sales Worker` with granular route and action permissions.
- **Activity Log**: Immutable audit trail covering sales, voided bills, payments, cash loans, IMEI intake, and stock movements.

### 7. Offline-First PWA, Hybrid Sync & Production Hardening
- **Local-First & Hybrid REST Mode**: Works immediately with zero backend using local persistence, or switches to Hybrid Live API mode (`Settings → Backend & Sync`) with `Idempotency-Key` outbox queuing and memory-only session tokens.
- **Offline Simulation & Integrity Audit**: Test offline POS/IMEI workflows from Settings and run full ledger reconciliation checks.
- **Hardened UI & Stress Testing**: Exact tabular PKR formatting (no `K`/`M`/`B` abbreviations), double-submit locking, input bounds validation, `ErrorBoundary` crash recovery, English + Urdu (`dir="auto"`) input safety, an in-app **1,386-record Stress Test dataset** in Settings, and automated unit tests.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4
- **Charts & Icons**: Recharts, Lucide React
- **Scanning & Motion**: `html5-qrcode`, Motion
- **PWA**: `vite-plugin-pwa`, Web App Manifest & Service Worker
- **Testing**: Node Test Runner via `tsx`

---

## Project Structure

```text
├── docs/screenshots/          # Up-to-date desktop & mobile application screenshots
├── public/                    # PWA manifest, service worker, favicons & static assets
├── src/
│   ├── components/
│   │   ├── drawers/           # Slide-over / bottom-sheet drawers (Phone intake, Cash collect, Loans, Sync, etc.)
│   │   ├── layout/            # Sidebar, Topbar, NotificationDropdown
│   │   ├── pos/               # SplitPosPicker, InlineCartItemRow, DealerCreditCard, ParkedBillsBar, OfflineBanner
│   │   ├── print/             # Printable invoice & dealer statement layouts
│   │   ├── shared/            # DataTable, FilterBar, DateRangeFilter, ColumnViewControl, StatCard, PtaBadge, ErrorBoundary
│   │   └── ui/                # Base UI primitives (Button, Card, Drawer, Modal, Input, Select, Tabs, Badge)
│   ├── config/                # Branding configuration
│   ├── context/               # AppContext (state, RBAC, ledger math, offline sync outbox)
│   ├── data/                  # Realistic demo seed & 1,386-record stress-test dataset generator
│   ├── lib/                   # Hardening utilities, date-range helpers, financial integrity checks, API client
│   ├── pages/                 # All application views (Dashboard, POS, Phones, Accessories, Racks, Dealers, Reports, Settings, etc.)
│   └── types/                 # Domain TypeScript models
└── tests/                     # Automated hardening & business-logic unit tests
```

---

## Getting Started

### Prerequisites
- Node.js 20+ and npm

### Installation & Local Development

```bash
# Install dependencies
npm install

# Start development server on http://localhost:3000
npm run dev
```

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Vite dev server on port `3000` |
| `npm run build` | Builds the production bundle to `dist/` |
| `npm run preview` | Previews the production build locally |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Executes the automated unit test suite (`tests/**/*.test.ts`) |

### Environment Variables (Optional)
Copy `.env.example` to `.env` if connecting to a live REST backend:

```env
VITE_DATA_MODE=local          # "local" (default) or "hybrid"
VITE_API_BASE_URL=            # e.g. https://api.yourdomain.com
```
