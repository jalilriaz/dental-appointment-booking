import type { BookableDoctorOption } from "@/hooks/useBookableDoctors";

interface DoctorSelectorProps {
    doctors: BookableDoctorOption[];
    isMultiDoctor: boolean;
    value: string;
    onChange: (doctorId: string) => void;
    allowFirstAvailable?: boolean;
    label?: string;
    className?: string;
}

export function DoctorSelector({
    doctors,
    isMultiDoctor,
    value,
    onChange,
    allowFirstAvailable = true,
    label = "Doctor",
    className = "",
}: DoctorSelectorProps) {
    if (!isMultiDoctor) return null;

    return (
        <div className={`space-y-1.5 ${className}`}>
            {label && <label className="text-xs font-bold text-slate-700 block">{label}</label>}
            <select
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:border-teal-500 outline-none"
            >
                {allowFirstAvailable && <option value="any">First available</option>}
                {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                        {d.name} — {d.specialty}
                    </option>
                ))}
            </select>
        </div>
    );
}
