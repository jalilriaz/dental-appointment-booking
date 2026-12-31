"use client";

import { useEffect, useState } from "react";
import LocalHospitalOutlinedIcon from "@mui/icons-material/LocalHospitalOutlined";
import { fetchApi } from "@/lib/api-client";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

export interface DoctorSelectItem {
    id: string;
    name: string;
    specialty: string;
    isLead?: boolean;
}

interface DoctorSelectorProps {
    value?: string;
    onChange: (doctorId: string) => void;
    label?: string;
    anyLabel?: string;
    className?: string;
    labelClassName?: string;
    doctors?: DoctorSelectItem[];
}

/**
 * Reusable active-doctor dropdown using the clinic's Radix Select design language.
 */
export function DoctorSelector({
    value = "any",
    onChange,
    label = "Attending Doctor",
    anyLabel = "Any Available Doctor",
    className,
    labelClassName = "text-xs font-extrabold text-[#404040] flex items-center gap-1.5 mb-1.5",
    doctors: providedDoctors,
}: DoctorSelectorProps) {
    const [fetchedDoctors, setFetchedDoctors] = useState<DoctorSelectItem[]>([]);

    useEffect(() => {
        if (providedDoctors) return;
        let mounted = true;
        fetchApi("/api/doctors")
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (mounted && Array.isArray(data?.doctors)) {
                    setFetchedDoctors(data.doctors);
                }
            })
            .catch(() => {});
        return () => {
            mounted = false;
        };
    }, [providedDoctors]);

    const doctors = providedDoctors ?? fetchedDoctors;

    return (
        <div>
            {label && (
                <label className={labelClassName}>
                    <LocalHospitalOutlinedIcon sx={{ fontSize: 14 }} className="text-[#8A5E00]" />
                    <span>{label}</span>
                </label>
            )}
            <Select value={value || "any"} onValueChange={onChange}>
                <SelectTrigger
                    className={
                        className ||
                        "h-11 w-full rounded-2xl border-[#E7E2D8] bg-white px-4 text-xs sm:text-sm font-semibold text-[#111111] shadow-2xs hover:border-[#CA8A04] focus:border-[#CA8A04] focus:ring-2 focus:ring-[#CA8A04]/20/15"
                    }
                >
                    <SelectValue placeholder={anyLabel} />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-[#E7E2D8] bg-white shadow-xl">
                    <SelectItem value="any" className="rounded-xl text-xs sm:text-sm font-semibold text-[#262626] focus:bg-[#FFFDF2] focus:text-[#8A5E00] cursor-pointer">
                        {anyLabel}
                    </SelectItem>
                    {doctors.map((doc) => (
                        <SelectItem
                            key={doc.id}
                            value={doc.id}
                            className="rounded-xl text-xs sm:text-sm font-semibold text-[#262626] focus:bg-[#FFFDF2] focus:text-[#8A5E00] cursor-pointer"
                        >
                            {doc.name} — {doc.specialty}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );
}
