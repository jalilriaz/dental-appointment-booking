"use client";

import TableRowsOutlined from "@mui/icons-material/TableRowsOutlined";
import GridViewOutlined from "@mui/icons-material/GridViewOutlined";
import { FilterBar, SearchInput } from "@/components/admin/shared";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SERVICE_CATEGORIES, type ServiceSort } from "./types";

interface ServicesToolbarProps {
    search: string;
    onSearchChange: (v: string) => void;
    statusFilter: "ALL" | "ACTIVE" | "HIDDEN";
    onStatusFilterChange: (v: "ALL" | "ACTIVE" | "HIDDEN") => void;
    sortBy: ServiceSort;
    onSortChange: (v: ServiceSort) => void;
    viewMode: "table" | "grid";
    onViewModeChange: (v: "table" | "grid") => void;
    category: string;
    onCategoryChange: (v: string) => void;
}

export default function ServicesToolbar(p: ServicesToolbarProps) {
    return (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <SearchInput value={p.search} onChange={p.onSearchChange} placeholder="Search service or category..." className="sm:w-72" />
                <div className="flex flex-wrap items-center gap-2">
                    <Select value={p.statusFilter} onValueChange={(v) => p.onStatusFilterChange(v as "ALL" | "ACTIVE" | "HIDDEN")}>
                        <SelectTrigger size="sm" aria-label="Filter visibility" className="w-40 h-9 text-xs">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="ALL" className="text-xs">All visibility</SelectItem>
                            <SelectItem value="ACTIVE" className="text-xs">Public &amp; active</SelectItem>
                            <SelectItem value="HIDDEN" className="text-xs">Hidden or inactive</SelectItem>
                        </SelectContent>
                    </Select>
                    <Select value={p.sortBy} onValueChange={(v) => p.onSortChange(v as ServiceSort)}>
                        <SelectTrigger size="sm" aria-label="Sort services" className="w-40 h-9 text-xs">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="name" className="text-xs">Sort: Name</SelectItem>
                            <SelectItem value="price_asc" className="text-xs">Fee: Low to high</SelectItem>
                            <SelectItem value="price_desc" className="text-xs">Fee: High to low</SelectItem>
                            <SelectItem value="duration" className="text-xs">Shortest duration</SelectItem>
                            <SelectItem value="bookings" className="text-xs">Most booked</SelectItem>
                        </SelectContent>
                    </Select>
                    <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-50">
                        <button type="button" onClick={() => p.onViewModeChange("table")} aria-label="Table view" className={`p-1.5 rounded-lg cursor-pointer ${p.viewMode === "table" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}><TableRowsOutlined sx={{ fontSize: 16 }} /></button>
                        <button type="button" onClick={() => p.onViewModeChange("grid")} aria-label="Grid view" className={`p-1.5 rounded-lg cursor-pointer ${p.viewMode === "grid" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}><GridViewOutlined sx={{ fontSize: 16 }} /></button>
                    </div>
                </div>
            </div>
            <FilterBar value={p.category} onChange={p.onCategoryChange} options={[{ value: "ALL", label: "All categories" }, ...SERVICE_CATEGORIES.map((c) => ({ value: c, label: c }))]} />
        </div>
    );
}
