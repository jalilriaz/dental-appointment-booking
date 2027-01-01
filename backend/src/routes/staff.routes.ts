import { Router, Request, Response } from 'express';
import { getKarachiDayBoundaries, getKarachiTodayStr } from "../lib/timezone";
import prisma from '../lib/prisma';
import bcrypt from 'bcryptjs';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { logAudit } from '../lib/audit';
import { z } from 'zod';

const router = Router();

const createStaffSchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters'),
    email: z.string().email('Invalid email format'),
    phone: z.string().optional().nullable(),
    password: z.string().min(8, 'Password must be at least 8 characters').optional().or(z.literal('')),
    role: z.enum(['ADMIN', 'STAFF', 'PATIENT']).optional(),
});

const updateStaffSchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').optional(),
    email: z.string().email('Invalid email').optional(),
    phone: z.string().optional().nullable(),
    password: z.string().min(8, 'Password must be at least 8 characters').optional().or(z.literal('')),
    role: z.enum(['ADMIN', 'STAFF', 'PATIENT']).optional(),
});

// GET /api/staff/dashboard - Real-time reception telemetry
router.get('/dashboard', requireAuth, requireRole('ADMIN', 'STAFF'), async (_req: Request, res: Response) => {
    try {
        const now = new Date();
        const todayStart = getKarachiDayBoundaries(getKarachiTodayStr()).startOfDay;
        const todayEnd = new Date(todayStart.getTime() + 86400000);
        const tomorrowStart = new Date(todayEnd);
        const tomorrowEnd = new Date(tomorrowStart.getTime() + 86400000);
        const sevenDaysAgo = new Date(todayStart.getTime() - 6 * 86400000);

        const [
            todayAppointments,
            tomorrowAppointments,
            todayCompleted,
            totalPatients,
            pastWeekAppointments,
            allCompletedCount,
            allNoShowCount,
        ] = await Promise.all([
            prisma.appointment.findMany({
                where: { startTime: { gte: todayStart, lt: todayEnd }, status: { not: 'CANCELLED' } },
                select: {
                    id: true,
                    startTime: true,
                    endTime: true,
                    status: true,
                    isEmergency: true,
                    notes: true,
                    patient: {
                        select: {
                            id: true,
                            name: true,
                            phone: true,
                            email: true,
                            patientCode: true,
                            gender: true,
                            dateOfBirth: true,
                            medicalAlerts: true,
                        },
                    },
                    doctor: { select: { id: true, name: true, role: true, operatory: true } },
                    treatment: { select: { name: true, durationMin: true, isMultiSession: true, defaultSessions: true } },
                    patientTreatment: {
                        select: {
                            id: true,
                            totalSessions: true,
                            clinicalStatus: true,
                        },
                    },
                },
                orderBy: { startTime: 'asc' },
            }),
            prisma.appointment.findMany({
                where: { startTime: { gte: tomorrowStart, lt: tomorrowEnd }, status: { not: 'CANCELLED' } },
                select: {
                    id: true,
                    startTime: true,
                    endTime: true,
                    status: true,
                    patient: { select: { id: true, name: true, phone: true } },
                    treatment: { select: { name: true, durationMin: true } },
                },
                orderBy: { startTime: 'asc' },
            }),
            prisma.appointment.count({
                where: { startTime: { gte: todayStart, lt: todayEnd }, status: 'COMPLETED' },
            }),
            prisma.user.count({ where: { role: 'PATIENT' } }),
            prisma.appointment.findMany({
                where: { startTime: { gte: sevenDaysAgo, lte: todayEnd } },
                select: { startTime: true, status: true },
            }),
            prisma.appointment.count({ where: { status: 'COMPLETED' } }),
            prisma.appointment.count({ where: { status: 'Not_Visited' } }),
        ]);

        const todayTotal = todayAppointments.length;
        const remainingToday = todayAppointments.filter(
            (a) => new Date(a.startTime) >= now && a.status === 'SCHEDULED'
        ).length;
        const tomorrowTotal = tomorrowAppointments.length;

        const totalAttendedOrMissed = allCompletedCount + allNoShowCount;
        const attendanceRate = totalAttendedOrMissed > 0
            ? Math.round((allCompletedCount / totalAttendedOrMissed) * 100)
            : null;

        // 7-day trend curve
        const daysMap: Record<string, { count: number; completed: number }> = {};
        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        // Pakistan has no daylight saving, so clinic time is always UTC+5
        const inKarachi = (value: Date) => new Date(value.getTime() + 5 * 60 * 60 * 1000);
        for (let i = 6; i >= 0; i--) {
            const d = new Date(now.getTime() - i * 86400000);
            const label = days[inKarachi(d).getUTCDay()];
            daysMap[label] = { count: 0, completed: 0 };
        }

        for (const apt of pastWeekAppointments) {
            const label = days[inKarachi(apt.startTime).getUTCDay()];
            if (daysMap[label]) {
                daysMap[label].count += 1;
                if (apt.status === 'COMPLETED') daysMap[label].completed += 1;
            }
        }

        const weeklyTrend = Object.keys(daysMap).map((day) => ({
            day,
            count: daysMap[day].count,
            completed: daysMap[day].completed,
        }));

        // Hourly chair load (12 PM to 8 PM)
        const hours = ['12 PM', '1 PM', '2 PM', '3 PM', '4 PM', '5 PM', '6 PM', '7 PM'];
        const hourlyMap: Record<string, number> = {
            '12 PM': 0, '1 PM': 0, '2 PM': 0, '3 PM': 0, '4 PM': 0, '5 PM': 0, '6 PM': 0, '7 PM': 0,
        };

        for (const apt of todayAppointments) {
            const h = inKarachi(apt.startTime).getUTCHours();
            if (h >= 12 && h <= 19) {
                const label = h === 12 ? '12 PM' : `${h - 12} PM`;
                if (hourlyMap[label] !== undefined) hourlyMap[label] += 1;
            }
        }

        const hourlyDistribution = hours.map((hour) => ({
            hour,
            count: hourlyMap[hour] || 0,
            active: hourlyMap[hour] > 0,
        }));

        return res.json({
            todayTotal,
            remainingToday,
            todayCompleted,
            tomorrowTotal,
            totalPatients,
            attendanceRate,
            todayAppointments,
            tomorrowAppointments,
            weeklyTrend,
            hourlyDistribution,
        });
    } catch (error) {
        console.error('Reception dashboard telemetry error:', error);
        return res.status(500).json({ error: 'Failed to fetch reception dashboard telemetry' });
    }
});

// GET /api/staff - List all staff
router.get('/', requireAuth, requireRole('ADMIN'), async (_req: Request, res: Response) => {
    try {
        const staff = await prisma.user.findMany({
            where: {
                role: { in: ['ADMIN', 'STAFF'] },
            },
            select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                role: true,
                createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
        });
        return res.json({ staff });
    } catch (error) {
        return res.status(500).json({ error: 'Failed to fetch staff' });
    }
});

// POST /api/staff - Create new staff member
router.post('/', requireAuth, requireRole('ADMIN'), async (req: Request, res: Response) => {
    try {
        const parseResult = createStaffSchema.safeParse(req.body);
        if (!parseResult.success) {
            return res.status(400).json({ error: 'Validation Error', details: parseResult.error.issues });
        }

        const { name, email, phone, password, role } = parseResult.data;

        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) {
            return res.status(400).json({ error: 'User with this email already exists' });
        }

        if (!password) {
            return res.status(400).json({ error: 'A temporary password of at least 8 characters is required' });
        }
        const hashedPassword = await bcrypt.hash(password, 10);

        const staff = await prisma.user.create({
            data: {
                name,
                email,
                password: hashedPassword,
                mustChangePassword: true,
                role: (role as any) || 'STAFF',
                phone: phone || null,
            },
        });

        if (req.user) {
            await logAudit({
                userId: req.user.id,
                action: 'CREATE_STAFF',
                entity: 'User',
                entityId: staff.id,
                details: { name, role: staff.role },
                ipAddress: req.ip,
            });
        }

        return res.status(201).json({
            staff: { id: staff.id, name: staff.name, email: staff.email, phone: staff.phone, role: staff.role },
        });
    } catch (error) {
        console.error('Create staff error:', error);
        return res.status(500).json({ error: 'Failed to create staff' });
    }
});

// PUT /api/staff/:id - Update staff member
router.put('/:id', requireAuth, requireRole('ADMIN'), async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const parseResult = updateStaffSchema.safeParse(req.body);
        if (!parseResult.success) {
            return res.status(400).json({ error: 'Validation Error', details: parseResult.error.issues });
        }

        const { name, email, phone, password, role } = parseResult.data;
        const updateData: any = {};
        if (name !== undefined) updateData.name = name;
        if (email !== undefined) updateData.email = email;
        if (phone !== undefined) updateData.phone = phone;
        if (role !== undefined) updateData.role = role;

        if (password && password.trim() !== '') {
            updateData.password = await bcrypt.hash(password, 10);
            updateData.tokenVersion = { increment: 1 };
            updateData.mustChangePassword = id !== req.user!.id;
        }

        const existingStaff = await prisma.user.findUnique({
            where: { id },
            select: { role: true, isActive: true },
        });

        if (existingStaff?.role === 'ADMIN' && existingStaff.isActive && role && role !== 'ADMIN') {
            const activeAdmins = await prisma.user.count({
                where: { role: 'ADMIN', isActive: true, deletedAt: null },
            });
            if (activeAdmins <= 1) {
                return res.status(409).json({
                    error: 'Cannot change the role of the last active clinic administrator.',
                });
            }
        }

        const staff = await prisma.user.update({
            where: { id },
            data: updateData,
            select: { id: true, name: true, email: true, phone: true, role: true },
        });

        if (req.user) {
            const roleChanged = existingStaff && role !== undefined && existingStaff.role !== role;
            await logAudit({
                userId: req.user.id,
                action: roleChanged ? 'ROLE_CHANGE' : 'UPDATE_STAFF',
                entity: 'User',
                entityId: staff.id,
                details: {
                    previousRole: existingStaff?.role,
                    newRole: staff.role,
                    updatedFields: Object.keys(updateData),
                },
                ipAddress: req.ip,
            });
        }

        return res.json({ staff });
    } catch (error) {
        console.error('Update staff error:', error);
        return res.status(500).json({ error: 'Failed to update staff' });
    }
});

// DELETE /api/staff/:id - Deactivate staff member (never hard-delete; invalidates active sessions)
router.delete('/:id', requireAuth, requireRole('ADMIN'), async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const target = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true, isActive: true, name: true } });
        if (!target) {
            return res.status(404).json({ error: 'Staff member not found' });
        }
        if (target.role === 'ADMIN' && target.isActive) {
            const activeAdmins = await prisma.user.count({ where: { role: 'ADMIN', isActive: true, deletedAt: null } });
            if (activeAdmins <= 1) {
                return res.status(409).json({ error: 'Cannot deactivate the last active clinic administrator.' });
            }
        }
        await prisma.user.update({
            where: { id },
            data: { isActive: false, deletedAt: new Date(), tokenVersion: { increment: 1 } },
        });

        if (req.user) {
            await logAudit({
                userId: req.user.id,
                action: 'DEACTIVATE_STAFF',
                entity: 'User',
                entityId: id,
                details: { name: target.name },
                ipAddress: req.ip,
            });
        }

        return res.json({ success: true });
    } catch (error) {
        console.error('Deactivate staff error:', error);
        return res.status(500).json({ error: 'Failed to deactivate staff' });
    }
});

export default router;

