"use client";

import { useState } from "react";
import { toast } from "sonner";
import { fetchApi } from "@/lib/api-client";
import { ConfirmDialog, PageHeader } from "@/components/admin/shared";
import { ALL_PAYMENT_METHODS } from "@/lib/constants/payment-methods";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface InventoryRow {
    id: string;
    itemName: string;
    quantity: number;
    minThreshold: number;
    updatedAt: string;
}

export default function InventoryAdminPanel({ initialItems }: { initialItems: InventoryRow[] }) {
    const [items, setItems] = useState<InventoryRow[]>(initialItems);
    const [itemName, setItemName] = useState("");
    const [quantity, setQuantity] = useState("10");
    const [minThreshold, setMinThreshold] = useState("5");
    const [recordExpenseOnAdd, setRecordExpenseOnAdd] = useState(false);
    const [addCost, setAddCost] = useState("");
    const [addMethod, setAddMethod] = useState("CASH");
    const [addVendor, setAddVendor] = useState("");
    const [saving, setSaving] = useState(false);

    // Restock modal state
    const [deleteTarget, setDeleteTarget] = useState<InventoryRow | null>(null);
    const [restockTarget, setRestockTarget] = useState<InventoryRow | null>(null);
    const [restockQty, setRestockQty] = useState("10");
    const [restockRecordExpense, setRestockRecordExpense] = useState(true);
    const [restockCost, setRestockCost] = useState("");
    const [restockMethod, setRestockMethod] = useState("CASH");
    const [restockVendor, setRestockVendor] = useState("");
    const [restockSaving, setRestockSaving] = useState(false);

    async function handleAdd(e: React.FormEvent) {
        e.preventDefault();
        if (!itemName.trim()) return;
        const parsedCost = recordExpenseOnAdd ? Math.max(0, Number(addCost) || 0) : 0;
        if (recordExpenseOnAdd && parsedCost <= 0) {
            toast.error("Enter a valid purchase cost (PKR) or uncheck Record as Expense.");
            return;
        }
        setSaving(true);
        try {
            const res = await fetchApi("/api/inventory", {
                method: "POST",
                body: JSON.stringify({
                    itemName: itemName.trim(),
                    quantity: Math.max(0, parseInt(quantity, 10) || 0),
                    minThreshold: Math.max(0, parseInt(minThreshold, 10) || 5),
                    ...(parsedCost > 0
                        ? { purchaseCost: parsedCost, paymentMethod: addMethod, vendor: addVendor.trim() || undefined }
                        : {}),
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to add item");
            setItems((prev) => [...prev, data.item].sort((a, b) => a.itemName.localeCompare(b.itemName)));
            setItemName("");
            setQuantity("10");
            setMinThreshold("5");
            setRecordExpenseOnAdd(false);
            setAddCost("");
            setAddVendor("");
            toast.success(
                data.expenseRecorded
                    ? "Inventory item added & Supplies expense recorded."
                    : "Inventory item added."
            );
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to add item");
        } finally {
            setSaving(false);
        }
    }

    async function adjustQty(item: InventoryRow, delta: number) {
        try {
            const res = await fetchApi(`/api/inventory/${item.id}`, {
                method: "PATCH",
                body: JSON.stringify({ adjustBy: delta }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Update failed");
            setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, quantity: data.item.quantity } : row)));
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Update failed");
        }
    }

    async function handleRestockSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!restockTarget) return;
        const qtyToAdd = Math.max(1, parseInt(restockQty, 10) || 0);
        const parsedCost = restockRecordExpense ? Math.max(0, Number(restockCost) || 0) : 0;
        if (restockRecordExpense && parsedCost <= 0) {
            toast.error("Enter the purchase cost (PKR) or uncheck Record as Expense.");
            return;
        }
        setRestockSaving(true);
        try {
            const res = await fetchApi(`/api/inventory/${restockTarget.id}`, {
                method: "PATCH",
                body: JSON.stringify({
                    restockQty: qtyToAdd,
                    ...(parsedCost > 0
                        ? { purchaseCost: parsedCost, paymentMethod: restockMethod, vendor: restockVendor.trim() || undefined }
                        : {}),
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Restock failed");
            setItems((prev) =>
                prev.map((row) => (row.id === restockTarget.id ? { ...row, quantity: data.item.quantity } : row))
            );
            toast.success(
                data.expenseRecorded
                    ? `Restocked +${qtyToAdd} & recorded Supplies expense.`
                    : `Restocked +${qtyToAdd} units.`
            );
            setRestockTarget(null);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Restock failed");
        } finally {
            setRestockSaving(false);
        }
    }

    async function handleDelete(item: InventoryRow) {
        try {
            const res = await fetchApi(`/api/inventory/${item.id}`, { method: "DELETE" });
            if (!res.ok) throw new Error("Failed to delete item");
            setItems((prev) => prev.filter((row) => row.id !== item.id));
            toast.success(`${item.itemName} removed.`);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Delete failed");
        }
    }

    const lowStockCount = items.filter((i) => i.quantity <= i.minThreshold).length;

    return (
        <div className="space-y-6">
            <PageHeader
                title="Clinic Inventory"
                subtitle="Track clinical supplies, stock quantities, low-stock alerts, and optionally sync purchases to Clinic Expenses."
                badge={
                    lowStockCount > 0 ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            {lowStockCount} low stock
                        </span>
                    ) : undefined
                }
            />

            <form
                onSubmit={handleAdd}
                className="bg-white rounded-2xl border border-[#E7E2D8] p-4 space-y-3 text-xs"
            >
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                    <div className="sm:col-span-2">
                        <label className="font-bold text-[#404040] block mb-1">Supply / Item Name *</label>
                        <input
                            required
                            value={itemName}
                            onChange={(e) => setItemName(e.target.value)}
                            placeholder="e.g. Nitrile Gloves (Box)"
                            className="w-full px-3 py-2 rounded-xl border border-[#E7E2D8]"
                        />
                    </div>
                    <div>
                        <label className="font-bold text-[#404040] block mb-1">Quantity</label>
                        <input
                            type="number"
                            min={0}
                            value={quantity}
                            onChange={(e) => setQuantity(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-[#E7E2D8]"
                        />
                    </div>
                    <div>
                        <label className="font-bold text-[#404040] block mb-1">Min Threshold</label>
                        <input
                            type="number"
                            min={0}
                            value={minThreshold}
                            onChange={(e) => setMinThreshold(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-[#E7E2D8]"
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={saving}
                        className="px-4 py-2 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-bold cursor-pointer disabled:opacity-50"
                    >
                        {saving ? "Adding..." : "+ Add Item"}
                    </button>
                </div>

                <div className="pt-2 border-t border-[#F0ECE3] space-y-2">
                    <label className="inline-flex items-center gap-2 font-semibold text-[#404040] cursor-pointer">
                        <input
                            type="checkbox"
                            checked={recordExpenseOnAdd}
                            onChange={(e) => setRecordExpenseOnAdd(e.target.checked)}
                            className="rounded border-[#D6D0C4] text-[#8A5E00] focus:ring-[#CA8A04]/20"
                        />
                        <span>Record initial purchase as Clinic Expense (Supplies) — deducts from Net Profit</span>
                    </label>

                    {recordExpenseOnAdd && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                            <div>
                                <label className="font-bold text-[#404040] block mb-1">Purchase Cost (PKR) *</label>
                                <input
                                    type="number"
                                    min={1}
                                    required
                                    value={addCost}
                                    onChange={(e) => setAddCost(e.target.value)}
                                    placeholder="e.g. 2500"
                                    className="w-full px-3 py-2 rounded-xl border border-[#E7E2D8]"
                                />
                            </div>
                            <div>
                                <label className="font-bold text-[#404040] block mb-1">Payment Method</label>
                                <select
                                    value={addMethod}
                                    onChange={(e) => setAddMethod(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl border border-[#E7E2D8] bg-white"
                                >
                                    {ALL_PAYMENT_METHODS.map((m) => (
                                        <option key={m.value} value={m.value}>
                                            {m.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="font-bold text-[#404040] block mb-1">Vendor (optional)</label>
                                <input
                                    value={addVendor}
                                    onChange={(e) => setAddVendor(e.target.value)}
                                    placeholder="e.g. MedSupply G-8"
                                    className="w-full px-3 py-2 rounded-xl border border-[#E7E2D8]"
                                />
                            </div>
                        </div>
                    )}
                </div>
            </form>

            <div className="bg-white rounded-2xl border border-[#E7E2D8] overflow-x-auto">
                <table className="w-full text-xs text-left">
                    <thead className="bg-[#FAFAF9] border-b border-[#E7E2D8] text-[10px] uppercase text-[#666666]">
                        <tr>
                            <th className="px-4 py-3">Item</th>
                            <th className="px-4 py-3">Quantity</th>
                            <th className="px-4 py-3">Reorder Threshold</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE3]">
                        {items.length === 0 ? (
                            <tr>
                                <td colSpan={5} className="px-4 py-8 text-center text-[#737373]">
                                    No inventory items recorded yet.
                                </td>
                            </tr>
                        ) : (
                            items.map((item) => {
                                const isLow = item.quantity <= item.minThreshold;
                                return (
                                    <tr key={item.id} className="hover:bg-[#FAFAF9]/70">
                                        <td className="px-4 py-3 font-bold text-[#111111]">{item.itemName}</td>
                                        <td className="px-4 py-3 font-mono font-bold text-[#262626]">{item.quantity}</td>
                                        <td className="px-4 py-3 text-[#666666]">{item.minThreshold}</td>
                                        <td className="px-4 py-3">
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                    isLow
                                                        ? "bg-amber-50 text-amber-800 border border-amber-200"
                                                        : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                                }`}
                                            >
                                                {isLow ? "Low Stock" : "In Stock"}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                                            <button
                                                type="button"
                                                onClick={() => adjustQty(item, -1)}
                                                className="px-2.5 py-1 rounded-lg border border-[#E7E2D8] font-bold hover:bg-[#F5F3EE] cursor-pointer"
                                            >
                                                −
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => adjustQty(item, 1)}
                                                className="px-2.5 py-1 rounded-lg border border-[#E7E2D8] font-bold hover:bg-[#F5F3EE] cursor-pointer"
                                            >
                                                +
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setRestockTarget(item);
                                                    setRestockQty("10");
                                                    setRestockRecordExpense(true);
                                                    setRestockCost("");
                                                    setRestockMethod("CASH");
                                                    setRestockVendor("");
                                                }}
                                                className="px-2.5 py-1 rounded-lg bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] font-semibold hover:bg-[#FEF3C7] cursor-pointer"
                                            >
                                                Restock
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setDeleteTarget(item)}
                                                className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-semibold hover:bg-rose-100 cursor-pointer"
                                            >
                                                Delete
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            <Dialog open={Boolean(restockTarget)} onOpenChange={(open) => !open && setRestockTarget(null)}>
                <DialogContent className="sm:max-w-md bg-white">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold text-[#111111]">
                            Restock {restockTarget?.itemName}
                        </DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleRestockSubmit} className="space-y-3 text-xs">
                        <div>
                            <label className="font-bold text-[#404040] block mb-1">Units to add *</label>
                            <input
                                type="number"
                                min={1}
                                required
                                value={restockQty}
                                onChange={(e) => setRestockQty(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-[#E7E2D8]"
                            />
                        </div>

                        <label className="inline-flex items-center gap-2 font-semibold text-[#404040] cursor-pointer pt-1">
                            <input
                                type="checkbox"
                                checked={restockRecordExpense}
                                onChange={(e) => setRestockRecordExpense(e.target.checked)}
                                className="rounded border-[#D6D0C4] text-[#8A5E00] focus:ring-[#CA8A04]/20"
                            />
                            <span>Record purchase as Clinic Expense (Supplies)</span>
                        </label>

                        {restockRecordExpense && (
                            <div className="space-y-2.5 p-3 rounded-xl bg-[#FAFAF9] border border-[#E7E2D8]">
                                <div>
                                    <label className="font-bold text-[#404040] block mb-1">Purchase Cost (PKR) *</label>
                                    <input
                                        type="number"
                                        min={1}
                                        required
                                        value={restockCost}
                                        onChange={(e) => setRestockCost(e.target.value)}
                                        placeholder="e.g. 1500"
                                        className="w-full px-3 py-2 rounded-xl border border-[#E7E2D8] bg-white"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className="font-bold text-[#404040] block mb-1">Method</label>
                                        <select
                                            value={restockMethod}
                                            onChange={(e) => setRestockMethod(e.target.value)}
                                            className="w-full px-2.5 py-2 rounded-xl border border-[#E7E2D8] bg-white"
                                        >
                                            {ALL_PAYMENT_METHODS.map((m) => (
                                                <option key={m.value} value={m.value}>
                                                    {m.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="font-bold text-[#404040] block mb-1">Vendor (optional)</label>
                                        <input
                                            value={restockVendor}
                                            onChange={(e) => setRestockVendor(e.target.value)}
                                            placeholder="Supplier"
                                            className="w-full px-2.5 py-2 rounded-xl border border-[#E7E2D8] bg-white"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        <DialogFooter>
                            <button
                                type="button"
                                onClick={() => setRestockTarget(null)}
                                className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] font-semibold cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={restockSaving}
                                className="px-4 py-1.5 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold cursor-pointer disabled:opacity-50"
                            >
                                {restockSaving ? "Saving..." : "Confirm Restock"}
                            </button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
            <ConfirmDialog
                open={Boolean(deleteTarget)}
                onOpenChange={(open) => !open && setDeleteTarget(null)}
                title="Delete inventory item?"
                description={`"${deleteTarget?.itemName || ""}" and its stock count (${deleteTarget?.quantity ?? 0}) will be removed. This cannot be undone.`}
                confirmLabel="Delete item"
                variant="danger"
                onConfirm={() => {
                    if (deleteTarget) void handleDelete(deleteTarget);
                    setDeleteTarget(null);
                }}
            />
        </div>
    );
}
