"use client";

import { DatePicker } from "@/components/ui/date-picker";

interface QueueDateFilterProps {
    dateFilter: string;
    todayKey: string;
    onChange: (next: string) => void;
}

export default function QueueDateFilter({
    dateFilter,
    todayKey,
    onChange,
}: QueueDateFilterProps) {
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <DatePicker
                value={dateFilter === "ALL" ? "" : dateFilter}
                onChange={(val) => onChange(val || todayKey)}
                placeholder="Select date"
                headerLabel="Filter queue date"
                compact
                allowClear={false}
                className="h-9 min-w-[155px]"
            />
            {dateFilter !== todayKey && (
                <button
                    type="button"
                    onClick={() => onChange(todayKey)}
                    className="px-2.5 py-1.5 rounded-lg border border-teal-200 bg-teal-50 text-teal-800 text-xs font-semibold cursor-pointer"
                >
                    Today
                </button>
            )}
        </div>
    );
}
