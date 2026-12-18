import { Router, Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { checkRateLimit } from '../lib/rateLimit';
import { logAudit } from '../lib/audit';
import { logger } from '../lib/logger';
import nodemailer from 'nodemailer';

const router = Router();

const contactSchema = z.object({
    fullName: z.string().trim().min(2, 'Full name is required (min 2 characters).').max(120),
    phone: z.string().trim().min(7, 'Valid phone number is required.').max(30),
    symptom: z.string().trim().max(150).optional().default('General Inquiry'),
    urgency: z.enum(['urgent', 'soon', 'flexible']).optional().default('soon'),
    contactMethod: z.enum(['whatsapp', 'phone']).optional().default('whatsapp'),
    notes: z.string().trim().max(1500).optional().default(''),
});

// POST /api/contact - Public clinic inquiry submission (rate-limited)
router.post('/', async (req: Request, res: Response) => {
    try {
        const rawIp =
            (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
            req.ip ||
            'unknown';

        const rateCheck = checkRateLimit(rawIp, '/api/contact', {
            limit: 5,
            windowMs: 15 * 60 * 1000,
        });
        Object.entries(rateCheck.headers).forEach(([k, v]) => res.setHeader(k, v));
        if (!rateCheck.success) {
            return res.status(429).json({
                success: false,
                error: 'Too many inquiries submitted. Please try again in 15 minutes or call us directly.',
            });
        }

        const parsed = contactSchema.safeParse(req.body);
        if (!parsed.success) {
            const firstErr =
                Object.values(parsed.error.flatten().fieldErrors).flat()[0] || 'Invalid inquiry payload.';
            return res.status(400).json({ success: false, error: firstErr });
        }

        const { fullName, phone, symptom, urgency, contactMethod, notes } = parsed.data;
        const preview = `[${urgency.toUpperCase()}] ${fullName} (${phone}) — ${symptom}${notes ? `: ${notes}` : ''}`.slice(0, 240);

        const settings = await prisma.systemSettings
            .findUnique({ where: { id: 'settings' }, select: { clinicName: true, clinicEmail: true } })
            .catch(() => null);
        const clinicEmail = settings?.clinicEmail || process.env.SMTP_USER || 'info@elitedental.com';

        let emailStatus: 'SENT' | 'SKIPPED' | 'FAILED' = 'SKIPPED';
        let emailError: string | null = 'SMTP not configured';

        if (process.env.SMTP_USER && process.env.SMTP_PASS) {
            try {
                const transporter = nodemailer.createTransport({
                    host: process.env.SMTP_HOST || 'smtp.gmail.com',
                    port: Number(process.env.SMTP_PORT) || 587,
                    secure: false,
                    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
                });
                await transporter.sendMail({
                    from: `"${settings?.clinicName || 'Elite Dental Centre'}" <${process.env.SMTP_USER}>`,
                    to: clinicEmail,
                    subject: `New Clinic Inquiry (${urgency.toUpperCase()}): ${fullName}`,
                    text: `Name: ${fullName}\nPhone: ${phone}\nPreferred Contact: ${contactMethod}\nUrgency: ${urgency}\nTopic: ${symptom}\nNotes: ${notes || 'None'}`,
                });
                emailStatus = 'SENT';
                emailError = null;
            } catch (err) {
                emailStatus = 'FAILED';
                emailError = err instanceof Error ? err.message : 'SMTP delivery failed';
            }
        }

        await Promise.all([
            prisma.notificationLog
                .create({
                    data: {
                        channel: 'EMAIL',
                        recipient: clinicEmail,
                        templateKey: 'contact_inquiry',
                        messagePreview: preview,
                        status: emailStatus,
                        errorMessage: emailError,
                        sentAt: emailStatus === 'SENT' ? new Date() : null,
                    },
                })
                .catch(() => {}),
            logAudit({
                userId: null,
                role: 'GUEST',
                action: 'CONTACT_INQUIRY',
                entity: 'Contact',
                newValue: { fullName, phone, symptom, urgency, contactMethod },
                ipAddress: rawIp,
            }),
        ]);

        return res.status(201).json({
            success: true,
            message: 'Your inquiry has been received. Our reception team will reach out shortly.',
        });
    } catch (err) {
        logger.error({ err }, 'Contact inquiry submission failed');
        return res.status(500).json({ success: false, error: 'Failed to submit inquiry. Please try again.' });
    }
});

export default router;
