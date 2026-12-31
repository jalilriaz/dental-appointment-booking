"use client";

import ChevronLeftOutlined from "@mui/icons-material/ChevronLeftOutlined";
import ChevronRightOutlined from "@mui/icons-material/ChevronRightOutlined";

interface PaginationProps {
    page: number;
    totalPages: number;
    totalItems: number;
    pageSize: number;
    onPageChange: (page: number) => void;
}

export default function Pagination({
    page,
    totalPages,
    totalItems,
    pageSize,
    onPageChange,
}: PaginationProps) {
    if (totalItems === 0) return null;

    const start = (page - 1) * pageSize + 1;
    const end = Math.min(page * pageSize, totalItems);

    return (
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-t border-[#F0ECE3] bg-[#FAFAF9] text-xs">
            <span className="text-[#666666] font-medium">
                Showing {start}–{end} of {totalItems}
            </span>
            <div className="flex items-center gap-1.5">
                <button
                    type="button"
                    onClick={() => onPageChange(Math.max(1, page - 1))}
                    disabled={page <= 1}
                    aria-label="Previous page"
                    className="p-1.5 rounded-lg border border-[#E7E2D8] bg-white text-[#525252] hover:bg-[#FAFAF9] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus-visible:ring-2 focus-visible:ring-[#CA8A04]"
                >
                    <ChevronLeftOutlined sx={{ fontSize: 16 }} />
                </button>
                <span className="px-2 font-semibold text-[#404040]">
                    {page} / {Math.max(1, totalPages)}
                </span>
                <button
                    type="button"
                    onClick={() => onPageChange(Math.min(totalPages, page + 1))}
                    disabled={page >= totalPages}
                    aria-label="Next page"
                    className="p-1.5 rounded-lg border border-[#E7E2D8] bg-white text-[#525252] hover:bg-[#FAFAF9] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus-visible:ring-2 focus-visible:ring-[#CA8A04]"
                >
                    <ChevronRightOutlined sx={{ fontSize: 16 }} />
                </button>
            </div>
        </div>
    );
}
