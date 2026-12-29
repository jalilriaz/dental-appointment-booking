import { requireRole } from "@/lib/auth/permissions";
import { listPaginatedExpenses } from "@/lib/services/expenses";
import ExpensesView from "@/features/expenses/ExpensesView";

export const dynamic = "force-dynamic";

export default async function AdminExpensesPage() {
    await requireRole(["ADMIN"], { callbackUrl: "/admin/expenses" });
    const initialData = await listPaginatedExpenses({ page: 1, pageSize: 15 });
    return <ExpensesView initialData={initialData} />;
}
