---
name: spp-dashboard-architect
description: Comprehensive design system, component architecture, and implementation guidelines for modern SaaS admin dashboards tailored for TA SPP QRIS (School Tuition Payment System).
---

# SPP Dashboard Architecture & Design Skill

## 1. Core Visual Design Principles
- **Minimalist Neutral Foundation:** Light backgrounds (`#F8FAFC` or `#F9FAFB`) paired with crisp white cards (`#FFFFFF`) to eliminate visual fatigue.
- **Controlled Contrast & Hierarchy:** Restrained color palette. Avoid excessive gradients, heavy shadows, and unnecessary decorative elements. Use 1px borders (`#E2E8F0`) and soft, diffused shadows (`shadow-xs` / `shadow-sm`) instead of loud floating effects.
- **Intentional Restraint:** Every component must serve a functional purpose for a school financial administrator. No empty placeholder fluff or fake widgets.
- **Data Clarity:** Typography must prioritize tabular readability, clear financial figures, and distinct status differentiation (Paid, Unpaid, Overdue).

---

## 2. Design System Tokens

### Colors
- **Background:** `#F8FAFC` (Slate 50)
- **Surfaces/Cards:** `#FFFFFF` (Pure White)
- **Borders:** `#E2E8F0` (Slate 200)
- **Primary Text:** `#0F172A` (Slate 900)
- **Secondary/Muted Text:** `#64748B` (Slate 500)
- **Primary Accent (SaaS Blue):** `#2563EB` (Blue 600) / Hover `#1D4ED8` (Blue 700)
- **Status - Paid / Success:** `#10B981` (Emerald 500 text), Background `#D1FAE5` (Emerald 100)
- **Status - Unpaid / Pending:** `#F59E0B` (Amber 500 text), Background `#FEF3C7` (Amber 100)
- **Status - Overdue / Failed:** `#EF4444` (Red 500 text), Background `#FEE2E2` (Red 100)

### Typography
- **Font Family:** Inter, system-ui, -apple-system, sans-serif
- **Headings:** Bold (`font-bold`), tightly tracked, high contrast (`text-slate-900`).
- **Body / Labels:** Medium/Regular (`font-medium` / `font-normal`), optimized for readability at 12px–14px.
- **Financial Figures:** Monospaced or tabular numerals (`font-semibold tracking-tight`) to ensure clean vertical alignment in tables and KPI cards.

### Spacing & Layout Structure
- **Container Padding:** `p-6` to `p-8` on desktop, `p-4` on mobile.
- **Border Radius:** `rounded-xl` (12px) for cards and containers, `rounded-lg` (8px) for buttons, inputs, and badges.
- **Grid Systems:** CSS Grid and Flexbox for responsive multi-column layouts (e.g., 4-column KPI row, 2-column analytics split).

---

## 3. Reusable Dashboard Components

1. **Persistent Sidebar (`app-sidebar`):**
   - Fixed width on desktop (`w-64`), collapsible/hidden behind a drawer on mobile.
   - Contains Brand identity ("TA SPP QRIS"), core navigation items with inline icons, and active state indicators.
2. **Compact Header (`app-header`):**
   - Dynamic greeting, current academic year/term selector, notification bell with unread badge, and admin profile dropdown.
3. **KPI Summary Cards (`app-kpi-card`):**
   - Displays key metrics: Total Students, Total Invoices Issued, Collected Payments (QRIS), and Overdue Balance.
   - Includes trend indicators (e.g., `+2.5% vs last month`) using green/red semantic indicators.
4. **Analytics Section (`app-payment-trend-chart`):**
   - Line/Bar chart representation of monthly tuition collections vs. targets.
   - Integrated timeframe selector (1W, 1M, 6M, 1Y).
5. **Recent Transactions Table (`app-transaction-table`):**
   - Columns: Transaction ID, Student Name, Class/Grade, Amount, Payment Channel (Midtrans Snap / QRIS), Timestamp, and Status Badge.
   - Built-in search input and status filter dropdowns.
6. **Status Distribution Panel (`app-payment-distribution`):**
   - Donut or progress bar breakdown mapping Paid vs. Unpaid vs. Overdue proportions.

---

## 4. Guidelines for Data Integrity & Business Logic

- **Invoices vs. Payments:** Never conflate generated invoices with successful transactions. Invoices represent financial obligations; payments represent settled cash via Midtrans QRIS.
- **Financial Metrics:** Ensure calculations for overdue and collected revenue account for partial payments and voided transactions strictly according to the backend schema.
- **Mock Data Handling:** Clearly isolate mock data interfaces during development with explicit TypeScript typings and `/* MOCK DATA */` banners. Never pass mock states as production truths.

---

## 5. Angular Implementation Guidelines (Angular 22)

- **Architecture:** Leverage modern Angular features (Standalone Components, Signals where reactive state management is needed, typed reactive forms).
- **Styling Integration:** Strictly adhere to the project's existing styling approach (Tailwind CSS configuration or global styles). Do not introduce redundant CSS preprocessors or conflicting UI libraries.
- **Service Layer:** Abstract all API communications into dedicated services (`DashboardService`, `TransactionService`) communicating with the Node.js/Express backend endpoints.
- **Error & Loading States:** Every asynchronous component must handle `loading`, `empty`, and `error` states gracefully using skeleton loaders or clean fallback UI blocks.

---

## 6. Pre-Modification Inspection Rules

Before writing or modifying any code in an existing project, you must:
1. **Inspect Directory Structure:** Verify module/component placement and routing setup.
2. **Check Dependencies:** Verify installed packages (`package.json`) for charting libraries, icon packs, and utility classes before importing them.
3. **Review API Contracts:** Cross-reference existing Express/MySQL route handlers to match payload structures and authentication models.
4. **Preserve Functionality:** Never strip out existing routing, authentication guards, or working features to simplify your task.

---

## 7. Accessibility, Performance, & Responsive Design

- **Accessibility (a11y):** Ensure all interactive elements have proper `aria-labels`, focus states, and semantic HTML tags. Color contrast ratios must meet WCAG AA standards.
- **Performance:** Avoid heavy unoptimized bundle imports. Lazy load feature routes where applicable.
- **Responsive Breakpoints:**
  - *Desktop:* Fixed sidebar, dense multi-column layout, full data tables.
  - *Tablet:* Collapsed sidebar or icon-only navigation, responsive grid wrapping.
  - *Mobile:* Stacked KPI cards, hamburger drawer navigation, horizontal scroll protection for tables (`overflow-x-auto`).
