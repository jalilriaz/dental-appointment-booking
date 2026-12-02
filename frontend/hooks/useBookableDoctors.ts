import { useEffect, useState } from "react";
import { fetchApi } from "@/lib/api-client";

export interface BookableDoctorOption {
    id: string;
    name: string;
    role: string;
    specialty: string;
    pmdcReg: string;
    operatory: string;
    image: string | null;
    treatmentIds: string[];
}

export function useBookableDoctors(treatmentId?: string) {
    const [doctors, setDoctors] = useState<BookableDoctorOption[]>([]);
    const [isMultiDoctor, setIsMultiDoctor] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        const qs = treatmentId ? `?treatmentId=${encodeURIComponent(treatmentId)}` : "";
        fetchApi(`/api/doctors/bookable${qs}`)
            .then((r) => (r.ok ? r.json() : { doctors: [], isMultiDoctor: false }))
            .then((data) => {
                if (!active) return;
                setDoctors(data.doctors || []);
                setIsMultiDoctor(Boolean(data.isMultiDoctor));
            })
            .catch(() => {
                if (active) { setDoctors([]); setIsMultiDoctor(false); }
            })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [treatmentId]);

    return { doctors, isMultiDoctor, loading };
}
