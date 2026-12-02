import prisma from "../prisma";

export interface BookableDoctorInfo {
    id: string;
    name: string;
    role: string;
    specialty: string;
    pmdcReg: string;
    operatory: string;
    image: string | null;
    treatmentIds: string[];
}

export async function getBookableDoctors(treatmentId?: string): Promise<{
    doctors: BookableDoctorInfo[];
    count: number;
    isMultiDoctor: boolean;
}> {
    const rows = await prisma.doctor.findMany({
        where: {
            isActive: true,
            acceptingBookings: true,
            ...(treatmentId ? { doctorTreatments: { some: { treatmentId } } } : {}),
        },
        orderBy: [{ isLead: "desc" }, { displayOrder: "asc" }, { createdAt: "asc" }],
        select: {
            id: true,
            name: true,
            role: true,
            specialty: true,
            pmdcReg: true,
            operatory: true,
            image: true,
            doctorTreatments: { select: { treatmentId: true } },
        },
    });
    const doctors = rows.map((d) => ({
        id: d.id,
        name: d.name,
        role: d.role,
        specialty: d.specialty,
        pmdcReg: d.pmdcReg,
        operatory: d.operatory,
        image: d.image,
        treatmentIds: d.doctorTreatments.map((dt) => dt.treatmentId),
    }));
    return { doctors, count: doctors.length, isMultiDoctor: doctors.length >= 2 };
}
