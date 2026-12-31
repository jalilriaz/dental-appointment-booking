"use client";

import EditOutlined from "@mui/icons-material/EditOutlined";
import ArchiveOutlined from "@mui/icons-material/ArchiveOutlined";
import DeleteOutlineOutlined from "@mui/icons-material/DeleteOutlineOutlined";
import { formatPKR } from "@/lib/format";
import { totalRefs, type ServiceItem } from "./types";

interface ServicesGridProps {
    services: ServiceItem[];
    busyId: string | null;
    onEdit: (item: ServiceItem) => void;
    onRequestRemove: (item: ServiceItem) => void;
}

export default function ServicesGrid({
    services,
    busyId,
    onEdit,
    onRequestRemove,
}: ServicesGridProps) {
    if (services.length === 0) {
        return (
            <div className="bg-white rounded-2xl border border-[#E7E2D8] p-10 text-center text-xs text-[#666666]">
                No services match the current filters.
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {services.map((s) => {
                const refs = totalRefs(s);
                const busy = busyId === s.id;
                return (
                    <div key={s.id} className="bg-white rounded-2xl border border-[#E7E2D8] p-4 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <span className="text-[11px] font-semibold text-[#8A5E00]">{s.category}</span>
                                    <h3 className="text-sm font-bold text-[#111111]">{s.name}</h3>
                                </div>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${s.showOnWeb ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
                                    {s.showOnWeb ? "Web" : "Hidden"}
                                </span>
                            </div>
                            <p className="text-xs text-[#666666] line-clamp-2">{s.description || "No clinical description added."}</p>
                        </div>

                        <div className="pt-3 border-t border-[#F0ECE3] flex items-center justify-between gap-2">
                            <div className="text-xs">
                                <span className="font-bold text-[#111111]">
                                    {formatPKR(s.discountedPrice && s.discountedPrice < s.price ? s.discountedPrice : s.price)}
                                </span>
                                {s.discountedPrice && s.discountedPrice < s.price && (
                                    <span className="ml-1.5 line-through text-[#737373]">{formatPKR(s.price)}</span>
                                )}
                                <span className="text-[#737373] ml-2">· {s.durationMin}m</span>
                            </div>
                            <div className="flex items-center gap-1">
                                <button type="button" onClick={() => onEdit(s)} aria-label={`Edit ${s.name}`} className="p-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] hover:bg-[#F5F3EE] cursor-pointer">
                                    <EditOutlined sx={{ fontSize: 15 }} />
                                </button>
                                <button type="button" disabled={busy} onClick={() => onRequestRemove(s)} aria-label={refs > 0 ? `Archive ${s.name}` : `Delete ${s.name}`} className="p-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] hover:bg-[#F5F3EE] cursor-pointer">
                                    {refs > 0 ? <ArchiveOutlined sx={{ fontSize: 15 }} /> : <DeleteOutlineOutlined sx={{ fontSize: 15 }} />}
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
