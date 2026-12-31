"use client";

import * as React from "react";
import { format, parse, isValid, startOfDay } from "date-fns";
import CalendarTodayOutlinedIcon from "@mui/icons-material/CalendarTodayOutlined";
import ChevronLeftOutlinedIcon from "@mui/icons-material/ChevronLeftOutlined";
import ChevronRightOutlinedIcon from "@mui/icons-material/ChevronRightOutlined";
import { type Matcher } from "react-day-picker";
import { cn } from "@/lib/utils";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface DatePickerProps {
    value: string;
    onChange: (val: string) => void;
    min?: string;
    max?: string;
    placeholder?: string;
    headerLabel?: string;
    disabled?: boolean;
    disabledDays?: (date: Date) => boolean;
    className?: string;
    id?: string;
    compact?: boolean;
    align?: "start" | "center" | "end";
    allowClear?: boolean;
    captionLayout?: "label" | "dropdown";
}

function parseDate(str: string): Date | undefined {
    if (!str) return undefined;
    const d = parse(str, "yyyy-MM-dd", new Date());
    return isValid(d) ? d : undefined;
}

export function DatePicker({
    value,
    onChange,
    min,
    max,
    placeholder = "Pick a date",
    headerLabel = "Select date",
    disabled = false,
    disabledDays,
    className,
    id,
    compact = false,
    align = "start",
    allowClear = true,
    captionLayout = "label",
}: DatePickerProps) {
    const [open, setOpen] = React.useState(false);

    const selectedDate = parseDate(value);
    const minDate = min ? parseDate(min) : undefined;
    const maxDate = max ? parseDate(max) : undefined;

    const disabledMatcher = React.useMemo(() => {
        const matchers: Matcher[] = [];
        if (minDate) matchers.push({ before: minDate });
        if (maxDate) matchers.push({ after: maxDate });
        if (disabledDays) matchers.push(disabledDays);
        return matchers;
    }, [minDate, maxDate, disabledDays]);

    const handleSelect = (date: Date | undefined) => {
        if (!date) return;
        onChange(format(date, "yyyy-MM-dd"));
        setOpen(false);
    };

    const todayDate = startOfDay(new Date());
    const todayKey = format(todayDate, "yyyy-MM-dd");
    const todayBlocked = Boolean(
        (minDate && todayDate < startOfDay(minDate)) ||
            (maxDate && todayDate > startOfDay(maxDate)) ||
            disabledDays?.(todayDate)
    );
    const defaultMonth = selectedDate || minDate || todayDate;

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button
                    id={id}
                    type="button"
                    disabled={disabled}
                    className={cn(
                        "group relative inline-flex items-center gap-2 border text-left font-semibold transition-all duration-150 cursor-pointer",
                        "bg-white border-[#E7E2D8] text-[#111111] shadow-2xs",
                        "hover:bg-[#FAFAF9] hover:border-[#CA8A04]",
                        "focus:outline-none focus:border-[#CA8A04] focus:ring-2 focus:ring-[#CA8A04]/20/15",
                        "disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-[#F5F3EE] disabled:text-[#737373]",
                        compact
                            ? "h-9 px-3 min-w-[138px] rounded-xl text-xs"
                            : "h-11 px-4 min-w-[200px] w-full rounded-2xl text-xs sm:text-sm",
                        className
                    )}
                >
                    <CalendarTodayOutlinedIcon
                        className={cn(
                            "shrink-0 transition-colors duration-150",
                            compact ? "size-3.5" : "size-4",
                            value ? "text-[#8A5E00]" : "text-[#737373] group-hover:text-[#111111]"
                        )}
                    />
                    <span className={cn("flex-1 truncate", value ? "text-[#111111] font-semibold" : "text-[#737373] font-medium")}>
                        {selectedDate ? format(selectedDate, compact ? "MMM d, yyyy" : "EEEE, MMM d, yyyy") : placeholder}
                    </span>
                </button>
            </PopoverTrigger>

            <PopoverContent
                align={align}
                sideOffset={8}
                collisionPadding={12}
                className="w-auto p-0 border-0 bg-transparent shadow-none z-50"
            >
                <div className="rounded-2xl border border-[#E7E2D8] bg-white text-[#111111] shadow-2xl shadow-slate-900/12 overflow-hidden font-sans w-[292px]">
                    <div className="px-3.5 py-2.5 bg-[#FAFAF9]/90 border-b border-[#F0ECE3] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs text-[#525252]">
                            <CalendarTodayOutlinedIcon className="size-3.5 text-[#8A5E00]" />
                            <span className="font-semibold">{headerLabel}</span>
                        </div>
                        {!todayBlocked && (
                            <button
                                type="button"
                                onClick={() => {
                                    onChange(todayKey);
                                    setOpen(false);
                                }}
                                className="text-[11px] font-semibold text-[#8A5E00] hover:text-[#111111] px-2 py-0.5 rounded-md hover:bg-[#FFFDF2] transition-colors cursor-pointer"
                            >
                                Today
                            </button>
                        )}
                    </div>

                    <Calendar
                        mode="single"
                        selected={selectedDate}
                        onSelect={handleSelect}
                        defaultMonth={defaultMonth}
                        captionLayout={captionLayout}
                        startMonth={captionLayout === "dropdown" ? new Date(1930, 0) : undefined}
                        endMonth={captionLayout === "dropdown" ? new Date(new Date().getFullYear() + 5, 11) : undefined}
                        disabled={disabledMatcher}
                        showOutsideDays
                        className="p-3 w-full"
                        classNames={{
                            root: "w-full",
                            months: "relative flex flex-col w-full",
                            month: "space-y-2.5 w-full",
                            month_caption: "flex justify-center items-center h-8 relative px-8",
                            caption_label: "text-xs font-bold text-[#111111] tracking-tight flex items-center gap-1",
                            dropdowns: "flex items-center justify-center gap-1.5 text-xs font-semibold",
                            dropdown_root: "relative border border-[#E7E2D8] rounded-lg bg-white px-2 py-1 text-xs",
                            nav: "flex items-center gap-1 absolute inset-x-0 top-0 justify-between",
                            button_previous: "size-7 inline-flex items-center justify-center rounded-lg bg-[#FAFAF9] border border-[#E7E2D8] text-[#525252] hover:bg-[#FFFDF2] hover:text-[#111111] hover:border-[#EADBC1] transition-colors cursor-pointer",
                            button_next: "size-7 inline-flex items-center justify-center rounded-lg bg-[#FAFAF9] border border-[#E7E2D8] text-[#525252] hover:bg-[#FFFDF2] hover:text-[#111111] hover:border-[#EADBC1] transition-colors cursor-pointer",
                            weekdays: "grid grid-cols-7",
                            weekday: "text-[#737373] font-semibold text-[11px] uppercase tracking-wider text-center py-1",
                            week: "grid grid-cols-7 mt-0.5",
                            day: "relative p-0.5 text-center focus-within:z-20",
                            today: "",
                            outside: "text-[#737373]",
                            disabled: "text-[#737373] cursor-not-allowed",
                            hidden: "invisible",
                        }}
                        components={{
                            Chevron: ({ orientation, ...props }) =>
                                orientation === "left" ? (
                                    <ChevronLeftOutlinedIcon className="size-4" {...props} />
                                ) : (
                                    <ChevronRightOutlinedIcon className="size-4" {...props} />
                                ),
                            DayButton: ({ modifiers, className: _c, ...props }) => {
                                const isSelected = modifiers.selected;
                                const isToday = modifiers.today;
                                const isDisabled = modifiers.disabled;
                                const isOutside = modifiers.outside;
                                return (
                                    <button
                                        type="button"
                                        disabled={isDisabled}
                                        className={cn(
                                            "size-8 rounded-lg text-xs font-semibold transition-all duration-150 flex items-center justify-center mx-auto focus:outline-none focus:ring-2 focus:ring-[#CA8A04]/20/40",
                                            isSelected
                                                ? "bg-[#0A0A0A] text-[#FFD700] shadow-sm shadow-black/20 font-bold cursor-pointer"
                                                : isDisabled
                                                  ? "text-[#737373]/80 line-through cursor-not-allowed bg-[#FAFAF9]"
                                                  : isToday
                                                    ? "bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] font-bold cursor-pointer"
                                                    : isOutside
                                                      ? "text-[#737373] hover:text-[#525252] hover:bg-[#FAFAF9] cursor-pointer"
                                                      : "text-[#262626] hover:bg-[#FFFDF2] hover:text-[#111111] cursor-pointer"
                                        )}
                                        {...props}
                                    />
                                );
                            },
                        }}
                    />

                    {selectedDate && allowClear && (
                        <div className="px-3.5 py-2 bg-[#FAFAF9]/70 border-t border-[#F0ECE3] flex items-center justify-between text-[11px]">
                            <span className="text-[#666666]">
                                Selected: <strong className="text-[#262626]">{format(selectedDate, "MMM d, yyyy")}</strong>
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    onChange("");
                                    setOpen(false);
                                }}
                                className="text-[#666666] hover:text-rose-600 font-semibold px-2 py-0.5 rounded-md hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                                Clear
                            </button>
                        </div>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}
