"use client";

import ChevronLeftOutlined from "@mui/icons-material/ChevronLeftOutlined";
import ChevronRightOutlined from "@mui/icons-material/ChevronRightOutlined";

interface ServerPaginationBarProps {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    loading?: boolean;
    onPageChange: (nextPage: number) => void;
    onPageSizeChange?: (nextSize: number) => void;
}

export default function ServerPaginationBar({
    page,
    pageSize,
    total,
    totalPages,
    loading = false,
    onPageChange,
    onPageSizeChange,
}: ServerPaginationBarProps) {
    if (total === 0) return null;

    const startRow = (page - 1) * pageSize + 1;
    const endRow = Math.min(total, page * pageSize);

    // Build compact page window around current page
    const pages: number[] = [];
    const startPage = Math.max(1, page - 2);
    const endPage = Math.min(totalPages, page + 2);
    for (let p = startPage; p <= endPage; p++) pages.push(p);

    return (
        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 no-print">
            <div className="flex items-center gap-3">
                <span>
                    Showing <strong className="text-slate-900">{startRow}–{endRow}</strong> of{" "}
                    <strong className="text-slate-900">{total}</strong>
                </span>
                {onPageSizeChange && (
                    <label className="inline-flex items-center gap-1.5">
                        <span className="text-slate-500">Rows:</span>
                        <select
                            value={pageSize}
                            disabled={loading}
                            onChange={(e) => onPageSizeChange(Number(e.target.value))}
                            className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                        >
                            {[5, 10, 15, 25, 50].map((size) => (
                                <option key={size} value={size}>
                                    {size}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
            </div>

            <div className="flex items-center gap-1">
                <button
                    type="button"
                    disabled={loading || page <= 1}
                    onClick={() => onPageChange(page - 1)}
                    aria-label="Previous page"
                    className="inline-flex items-center gap-0.5 h-7 px-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed font-medium"
                >
                    <ChevronLeftOutlined sx={{ fontSize: 15 }} />
                    <span>Prev</span>
                </button>

                {startPage > 1 && (
                    <>
                        <button
                            type="button"
                            disabled={loading}
                            onClick={() => onPageChange(1)}
                            className="h-7 min-w-7 px-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer font-medium"
                        >
                            1
                        </button>
                        {startPage > 2 && <span className="px-1 text-slate-400">…</span>}
                    </>
                )}

                {pages.map((p) => (
                    <button
                        key={p}
                        type="button"
                        disabled={loading}
                        onClick={() => onPageChange(p)}
                        className={`h-7 min-w-7 px-2 rounded-lg border font-semibold cursor-pointer transition-colors ${
                            p === page
                                ? "bg-teal-600 text-white border-teal-600"
                                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                        }`}
                    >
                        {p}
                    </button>
                ))}

                {endPage < totalPages && (
                    <>
                        {endPage < totalPages - 1 && <span className="px-1 text-slate-400">…</span>}
                        <button
                            type="button"
                            disabled={loading}
                            onClick={() => onPageChange(totalPages)}
                            className="h-7 min-w-7 px-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer font-medium"
                        >
                            {totalPages}
                        </button>
                    </>
                )}

                <button
                    type="button"
                    disabled={loading || page >= totalPages}
                    onClick={() => onPageChange(page + 1)}
                    aria-label="Next page"
                    className="inline-flex items-center gap-0.5 h-7 px-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed font-medium"
                >
                    <span>Next</span>
                    <ChevronRightOutlined sx={{ fontSize: 15 }} />
                </button>
            </div>
        </div>
    );
}
