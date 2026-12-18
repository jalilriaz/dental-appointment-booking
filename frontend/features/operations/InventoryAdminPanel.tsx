"use client";

import { useState } from "react";
import { toast } from "sonner";
import { fetchApi } from "@/lib/api-client";
import { PageHeader } from "@/components/admin/shared";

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
    const [saving, setSaving] = useState(false);

    async function handleAdd(e: React.FormEvent) {
        e.preventDefault();
        if (!itemName.trim()) return;
        setSaving(true);
        try {
            const res = await fetchApi("/api/inventory", {
                method: "POST",
                body: JSON.stringify({
                    itemName: itemName.trim(),
                    quantity: Math.max(0, parseInt(quantity, 10) || 0),
                    minThreshold: Math.max(0, parseInt(minThreshold, 10) || 5),
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to add item");
            setItems((prev) => [...prev, data.item].sort((a, b) => a.itemName.localeCompare(b.itemName)));
            setItemName("");
            setQuantity("10");
            setMinThreshold("5");
            toast.success("Inventory item added.");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to add item");
        } finally {
            setSaving(false);
        }
    }

    async function adjustQty(item: InventoryRow, delta: number) {
        const nextQty = Math.max(0, item.quantity + delta);
        try {
            const res = await fetchApi(`/api/inventory/${item.id}`, {
                method: "PATCH",
                body: JSON.stringify({ quantity: nextQty }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Update failed");
            setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, quantity: data.item.quantity } : row)));
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Update failed");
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
                subtitle="Track clinical supplies, stock quantities, and low-stock reorder alerts."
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
                className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs"
            >
                <div className="sm:col-span-2">
                    <label className="font-bold text-slate-700 block mb-1">Supply / Item Name *</label>
                    <input
                        required
                        value={itemName}
                        onChange={(e) => setItemName(e.target.value)}
                        placeholder="e.g. Nitrile Gloves (Box)"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                </div>
                <div>
                    <label className="font-bold text-slate-700 block mb-1">Quantity</label>
                    <input
                        type="number"
                        min={0}
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                </div>
                <div>
                    <label className="font-bold text-slate-700 block mb-1">Min Threshold</label>
                    <input
                        type="number"
                        min={0}
                        value={minThreshold}
                        onChange={(e) => setMinThreshold(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                </div>
                <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                    {saving ? "Adding..." : "+ Add Item"}
                </button>
            </form>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                        <tr>
                            <th className="px-4 py-3">Item</th>
                            <th className="px-4 py-3">Quantity</th>
                            <th className="px-4 py-3">Reorder Threshold</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {items.length === 0 ? (
                            <tr>
                                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                                    No inventory items recorded yet.
                                </td>
                            </tr>
                        ) : (
                            items.map((item) => {
                                const isLow = item.quantity <= item.minThreshold;
                                return (
                                    <tr key={item.id} className="hover:bg-slate-50/70">
                                        <td className="px-4 py-3 font-bold text-slate-900">{item.itemName}</td>
                                        <td className="px-4 py-3 font-mono font-bold text-slate-800">{item.quantity}</td>
                                        <td className="px-4 py-3 text-slate-500">{item.minThreshold}</td>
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
                                        <td className="px-4 py-3 text-right space-x-1.5">
                                            <button
                                                type="button"
                                                onClick={() => adjustQty(item, -1)}
                                                className="px-2.5 py-1 rounded-lg border border-slate-200 font-bold hover:bg-slate-100 cursor-pointer"
                                            >
                                                −
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => adjustQty(item, 1)}
                                                className="px-2.5 py-1 rounded-lg border border-slate-200 font-bold hover:bg-slate-100 cursor-pointer"
                                            >
                                                +
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(item)}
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
        </div>
    );
}
