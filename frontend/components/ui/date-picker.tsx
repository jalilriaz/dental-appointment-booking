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
                        "bg-white border-slate-200/90 text-slate-900 shadow-2xs",
                        "hover:bg-slate-50/80 hover:border-teal-400",
                        "focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/15",
                        "disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400",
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
                            value ? "text-teal-600" : "text-slate-400 group-hover:text-teal-600"
                        )}
                    />
                    <span className={cn("flex-1 truncate", value ? "text-slate-900 font-semibold" : "text-slate-400 font-medium")}>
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
                <div className="rounded-2xl border border-slate-200/90 bg-white text-slate-900 shadow-2xl shadow-slate-900/12 overflow-hidden font-sans w-[292px]">
                    <div className="px-3.5 py-2.5 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs text-slate-600">
                            <CalendarTodayOutlinedIcon className="size-3.5 text-teal-600" />
                            <span className="font-semibold">{headerLabel}</span>
                        </div>
                        {!todayBlocked && (
                            <button
                                type="button"
                                onClick={() => {
                                    onChange(todayKey);
                                    setOpen(false);
                                }}
                                className="text-[11px] font-semibold text-teal-700 hover:text-teal-800 px-2 py-0.5 rounded-md hover:bg-teal-50 transition-colors cursor-pointer"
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
                            caption_label: "text-xs font-bold text-slate-900 tracking-tight flex items-center gap-1",
                            dropdowns: "flex items-center justify-center gap-1.5 text-xs font-semibold",
                            dropdown_root: "relative border border-slate-200 rounded-lg bg-white px-2 py-1 text-xs",
                            nav: "flex items-center gap-1 absolute inset-x-0 top-0 justify-between",
                            button_previous: "size-7 inline-flex items-center justify-center rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-200 transition-colors cursor-pointer",
                            button_next: "size-7 inline-flex items-center justify-center rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-200 transition-colors cursor-pointer",
                            weekdays: "grid grid-cols-7",
                            weekday: "text-slate-400 font-semibold text-[11px] uppercase tracking-wider text-center py-1",
                            week: "grid grid-cols-7 mt-0.5",
                            day: "relative p-0.5 text-center focus-within:z-20",
                            today: "",
                            outside: "text-slate-400",
                            disabled: "text-slate-400 cursor-not-allowed",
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
                                            "size-8 rounded-lg text-xs font-semibold transition-all duration-150 flex items-center justify-center mx-auto focus:outline-none focus:ring-2 focus:ring-teal-500/40",
                                            isSelected
                                                ? "bg-teal-600 text-white shadow-sm shadow-teal-600/30 font-bold cursor-pointer"
                                                : isDisabled
                                                  ? "text-slate-400/80 line-through cursor-not-allowed bg-slate-50/50"
                                                  : isToday
                                                    ? "bg-teal-50 text-teal-800 border border-teal-300 font-bold cursor-pointer"
                                                    : isOutside
                                                      ? "text-slate-400 hover:text-slate-600 hover:bg-slate-50 cursor-pointer"
                                                      : "text-slate-800 hover:bg-teal-50 hover:text-teal-800 cursor-pointer"
                                        )}
                                        {...props}
                                    />
                                );
                            },
                        }}
                    />

                    {selectedDate && allowClear && (
                        <div className="px-3.5 py-2 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-[11px]">
                            <span className="text-slate-500">
                                Selected: <strong className="text-slate-800">{format(selectedDate, "MMM d, yyyy")}</strong>
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    onChange("");
                                    setOpen(false);
                                }}
                                className="text-slate-500 hover:text-rose-600 font-semibold px-2 py-0.5 rounded-md hover:bg-rose-50 transition-colors cursor-pointer"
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
