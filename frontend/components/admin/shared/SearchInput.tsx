"use client";

import SearchOutlined from "@mui/icons-material/SearchOutlined";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import { cn } from "@/lib/utils";

interface SearchInputProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    ariaLabel?: string;
    className?: string;
}

export default function SearchInput({
    value,
    onChange,
    placeholder = "Search...",
    ariaLabel = "Search records",
    className,
}: SearchInputProps) {
    return (
        <div className={cn("relative min-w-0", className)}>
            <SearchOutlined
                sx={{ fontSize: 16 }}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#737373] pointer-events-none"
            />
            <input
                type="text"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                aria-label={ariaLabel}
                className="w-full pl-9 pr-8 py-1.5 text-xs sm:text-sm bg-[#FAFAF9] border border-[#E7E2D8] rounded-xl text-[#262626] placeholder-[#737373] focus:bg-white focus:border-[#CA8A04] focus:ring-2 focus:ring-[#CA8A04]/20 outline-none font-medium transition-colors"
            />
            {value && (
                <button
                    type="button"
                    onClick={() => onChange("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md text-[#737373] hover:text-[#404040] focus-visible:ring-2 focus-visible:ring-[#CA8A04] cursor-pointer"
                >
                    <CloseOutlined sx={{ fontSize: 14 }} />
                </button>
            )}
        </div>
    );
}
