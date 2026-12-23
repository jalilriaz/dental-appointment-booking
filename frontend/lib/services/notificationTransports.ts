import nodemailer from "nodemailer";

export interface TransportResult {
    status: "SENT" | "FAILED" | "SKIPPED";
    errorMessage?: string;
}

export async function sendEmailNotification(params: {
    clinicName: string;
    to: string;
    subject: string;
    text: string;
    html?: string;
}): Promise<TransportResult> {
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
        return { status: "SKIPPED", errorMessage: "SMTP credentials not configured in frontend/.env" };
    }
    try {
        const port = Number(process.env.SMTP_PORT) || 587;
        const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST || "smtp.gmail.com",
            port,
            secure: port === 465,
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        });
        await transporter.sendMail({
            from: `"${params.clinicName}" <${process.env.SMTP_USER}>`,
            to: params.to,
            subject: params.subject,
            text: params.text,
            ...(params.html ? { html: params.html } : {}),
        });
        return { status: "SENT" };
    } catch (err) {
        return {
            status: "FAILED",
            errorMessage: err instanceof Error ? err.message : "Email dispatch failed",
        };
    }
}

export function buildPasswordInviteEmail(params: {
    clinicName: string;
    recipientName: string;
    roleLabel: string;
    inviteLink: string;
    isReset?: boolean;
}): { subject: string; text: string; html: string } {
    const actionPhrase = params.isReset ? "reset your password" : "set up your account password";
    const subject = params.isReset
        ? `Reset your ${params.clinicName} ${params.roleLabel} password`
        : `Set up your ${params.clinicName} ${params.roleLabel} account`;
    const text = `Hello ${params.recipientName},\n\nPlease ${actionPhrase} for your ${params.roleLabel} account at ${params.clinicName}.\nThis secure one-time link expires in 24 hours:\n${params.inviteLink}\n\nIf you did not expect this email, please contact your clinic administrator.`;
    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 16px;">
            <h2 style="margin: 0 0 8px; color: #0b1528;">${params.clinicName}</h2>
            <p style="margin: 0 0 16px; color: #475569; font-size: 14px;">Hello <strong>${params.recipientName}</strong>,</p>
            <p style="margin: 0 0 20px; color: #334155; font-size: 14px; line-height: 1.6;">
                Please ${actionPhrase} for your <strong>${params.roleLabel}</strong> account. Click the button below to choose your personal password:
            </p>
            <p style="margin: 0 0 24px;">
                <a href="${params.inviteLink}" style="display: inline-block; background: #0d9488; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 22px; border-radius: 10px;">
                    ${params.isReset ? "Reset Password" : "Set Up Password"}
                </a>
            </p>
            <p style="margin: 0 0 8px; color: #64748b; font-size: 12px;">
                This link is valid for <strong>24 hours</strong> and can only be used once. If the button does not work, copy and paste this link:
            </p>
            <p style="margin: 0; font-size: 12px; word-break: break-all; color: #0f766e;">${params.inviteLink}</p>
        </div>
    `.trim();
    return { subject, text, html };
}

export async function sendWhatsAppN8nNotification(params: {
    recipient: string;
    message: string;
    templateKey: string;
    patientId?: string | null;
    appointmentId?: string | null;
    n8nEvent?: string;
    webhookEnvKey?: "N8N_BOOKING_WEBHOOK_URL" | "N8N_RECALL_WEBHOOK_URL";
}): Promise<TransportResult> {
    const digits = params.recipient.replace(/[^0-9]/g, "");
    const phone = digits.startsWith("0") && digits.length === 11 ? `92${digits.slice(1)}` : digits;
    const url =
        (params.webhookEnvKey && process.env[params.webhookEnvKey]) ||
        process.env.N8N_BOOKING_WEBHOOK_URL ||
        process.env.N8N_WEBHOOK_URL ||
        "http://localhost:5678/webhook/elite-dental-booking";

    try {
        const res = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                ...(process.env.N8N_SECRET_KEY ? { Authorization: `Bearer ${process.env.N8N_SECRET_KEY}` } : {}),
            },
            body: JSON.stringify({
                event: params.n8nEvent || params.templateKey.toUpperCase(),
                templateKey: params.templateKey,
                phone,
                message: params.message,
                patientId: params.patientId || null,
                appointmentId: params.appointmentId || null,
            }),
            signal: AbortSignal.timeout(5000),
        });
        return res.ok
            ? { status: "SENT" }
            : { status: "FAILED", errorMessage: `Webhook HTTP ${res.status}` };
    } catch (err) {
        return {
            status: "FAILED",
            errorMessage: err instanceof Error ? err.message : "n8n dispatch unreachable",
        };
    }
}
