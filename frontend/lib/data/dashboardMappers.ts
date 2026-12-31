import { getKarachiDateKey } from "@/lib/format";
import type { fetchDashboardRawData } from "@/lib/data/dashboardQueries";
import type {
    DashboardQueueAppointment,
    UpcomingScheduleItem,
} from "@/features/dashboard/types";

type RawData = Awaited<ReturnType<typeof fetchDashboardRawData>>;

export function mapQueueAppointments(
    queueAppts: RawData["queueAppts"],
    canSeeFees: boolean
): DashboardQueueAppointment[] {
    return queueAppts.map((apt) => {
        const fin = apt as { price?: number; discount?: number | null; amountPaid?: number | null; plannedFee?: number | null };
        return {
            id: apt.id,
            startTime: apt.startTime.toISOString(),
            endTime: apt.endTime.toISOString(),
            dateKey: getKarachiDateKey(apt.startTime),
            status: apt.status,
            isEmergency: apt.isEmergency,
            notes: apt.notes,
            ...(canSeeFees
                ? { price: fin.price, discount: fin.discount ?? undefined, amountPaid: fin.amountPaid ?? 0, plannedFee: fin.plannedFee ?? undefined }
                : {}),
            patient: apt.patient
                ? {
                      id: apt.patient.id,
                      name: apt.patient.name,
                      phone: apt.patient.phone,
                      patientCode: apt.patient.patientCode,
                      medicalAlerts: apt.patient.medicalAlerts,
                      allergies: Array.isArray(apt.patient.allergies) ? apt.patient.allergies.map(String) : [],
                      medications: Array.isArray(apt.patient.medications) ? apt.patient.medications.map(String) : [],
                      noShowCount: apt.patient.noShowCount,
                      isFirstVisit: (apt.patient._count?.appointments ?? 1) <= 1,
                  }
                : null,
            treatment: apt.treatment,
            doctor: apt.doctor,
            patientTreatment: apt.patientTreatment,
        };
    });
}

export function mapUpcomingAppointments(
    upcomingAppts: RawData["upcomingAppts"]
): UpcomingScheduleItem[] {
    return upcomingAppts.map((apt) => ({
        id: apt.id,
        startTime: apt.startTime.toISOString(),
        endTime: apt.endTime.toISOString(),
        dateKey: getKarachiDateKey(apt.startTime),
        status: apt.status,
        isEmergency: apt.isEmergency,
        patient: apt.patient
            ? {
                  id: apt.patient.id,
                  name: apt.patient.name,
                  phone: apt.patient.phone,
                  isFirstVisit: (apt.patient._count?.appointments ?? 1) <= 1,
              }
            : null,
        treatment: apt.treatment,
    }));
}
