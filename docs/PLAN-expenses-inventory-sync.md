# PLAN: Expenses History, Pagination & Inventory-to-Profit Sync

> **Mode:** Planning Only (No code changes implemented)  
> **Scope:** `/admin/expenses`, `/admin/inventory`, `expenses.ts`, `ExpensesView.tsx`, `ExpenseFormDialog.tsx`, `InventoryAdminPanel.tsx`, `/api/expenses`, `/api/inventory`

---

## 1. Goals & What This Solves

1. **Complete, Uncapped Expenses History & Server-Side Pagination:** Remove the `take: 300` cap in `listExpenses()` and add Date Range filtering + server-side pagination (`skip`/`take` + `count()`) so admins can audit all historical expenses accurately.
2. **Eliminate Lab Fees Double-Counting Risk:** Warn admins in `ExpenseFormDialog` when selecting `Lab fees` that priced `Lab Orders` are already automatically deducted from Net Profit.
3. **Connect Inventory Purchases to Expenses & Net Profit:** Allow recording a purchase cost (`Supplies` expense) when adding or restocking inventory items, so supply outlays automatically flow into `/admin/expenses`, **Daily Closing** (if Cash), and `/admin/revenue` **Net Profit**.

---

## 2. Before vs. After Comparison

| Feature | Current (Before) | Proposed (After) |
| :--- | :--- | :--- |
| **Expenses History Cap** | Hard-capped at `take: 300` rows; older bills disappear silently. | **Server-side paginated** (`page`, `pageSize` 15/25/50) with accurate `totalAmount` and `cashAmount` aggregates across the full filtered range. |
| **Expenses Date Filtering** | Search + Category pills only (no date range filter in UI). | **Quick Presets** (`All`, `Today`, `7D`, `30D`, `This Month`) + `Start` / `End` `DatePicker`s. |
| **Day-Lock Date Comparison** | `toISOString().slice(0, 10)` (UTC slice). | Uses `getKarachiDateKey()` consistently for Asia/Karachi closing alignment. |
| **Lab Fees Category** | No warning that `LabOrder.cost` is already deducted in Reports. | Inline callout when `LAB_FEES` is selected to prevent double-counting. |
| **Inventory Restock & Cost** | Tracks `quantity` & `minThreshold` only; zero link to Expenses or Net Profit. | Optional **"Record as Supplies Expense"** fields (`Cost PKR`, `Payment Method`, `Vendor`) on Add / Restock that atomically create an `Expense` entry. |

---

## 3. Phased Implementation Plan

### Phase 1: Expenses Server-Side Pagination & Date Filtering
- **Files:** `frontend/lib/services/expenses.ts`, `frontend/app/api/expenses/route.ts`, `frontend/app/admin/expenses/page.tsx`, `frontend/features/expenses/ExpensesView.tsx`.
- **Tasks:**
  1. Add `listPaginatedExpenses({ startDateKey, endDateKey, category, search, page, pageSize })` in `expenses.ts` returning `{ items, total, page, pageSize, totalPages, totalAmount, cashTotal }`.
  2. Replace UTC `.toISOString().slice(0, 10)` day-lock matching with `getKarachiDateKey()`.
  3. Update `GET /api/expenses` to accept `page`, `pageSize`, `search`, `start`, `end`, `category`.
  4. Update `ExpensesView.tsx` to include Quick Date Presets, `DatePicker` range controls, and `ServerPaginationBar` (reusing `frontend/features/reports/ServerPaginationBar.tsx`).

### Phase 2: Lab Fees Double-Counting Guardrail
- **File:** `frontend/features/expenses/ExpenseFormDialog.tsx`.
- **Tasks:**
  1. Display a subtle amber/teal info banner when `category === "LAB_FEES"` explaining that priced `Lab Orders` are already deducted automatically in **Reports & Profit**.

### Phase 3: Inventory Purchase → Expense Sync
- **Files:** `frontend/features/operations/InventoryAdminPanel.tsx`, `frontend/app/api/inventory/route.ts`, `frontend/app/api/inventory/[id]/route.ts`.
- **Tasks:**
  1. Add an optional **"Record as Clinic Expense (Supplies)"** toggle (`purchaseCost`, `paymentMethod`, `vendor`) to the Add Item form and a compact **Restock** dialog in `InventoryAdminPanel.tsx`.
  2. On the backend (`/api/inventory` and `/api/inventory/[id]`), if `purchaseCost > 0`, run `assertDayNotClosed(new Date())` and atomically create the `Expense` (`category: "SUPPLIES"`) inside `prisma.$transaction()` alongside the inventory update, then revalidate `/admin/expenses` and `/admin/revenue`.

### Phase 4: Verification Checklist
- [ ] `npx tsc --noEmit` passes with 0 errors.
- [ ] Adding/filtering/paginating expenses updates KPIs (`Filtered expenses`, `Cash expenses`, `Entries shown`) accurately.
- [ ] Restocking an inventory item with `purchaseCost > 0` creates a `Supplies` expense, respects Daily Closing lock, and deducts from Net Profit in `/admin/revenue`.
