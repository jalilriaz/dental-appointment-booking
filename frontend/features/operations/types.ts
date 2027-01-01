export interface StaffAccountRow {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    role: "ADMIN" | "STAFF";
    isActive: boolean;
    mustChangePassword: boolean;
    createdAt: string;
}

export interface AffectedAppointmentRow {
    id: string;
    startTime: string;
    patientName: string;
    patientPhone: string | null;
    patientEmail: string | null;
    treatmentName: string;
}

export interface DoctorAvailabilityState {
    approvedLeave: { from: string; to: string }[];
    doctors: { id: string; name: string }[];
    id: string;
    name: string;
    isActive: boolean;
    unavailableFrom: string;
    unavailableTo: string;
    unavailableReason: string;
}

export interface NotificationLogRow {
    id: string;
    channel: string;
    recipient: string;
    templateKey: string;
    messagePreview: string | null;
    status: string;
    errorMessage: string | null;
    sentAt: string | null;
    createdAt: string;
    patientName: string | null;
}
