import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { google } from 'googleapis';
import { z } from 'zod';
import {
    verifyPassword,
    hashPassword,
    signAccessToken,
    signRefreshToken,
    decrypt,
    getSession,
} from '../lib/auth';
import {
    buildInitialRoles,
    clearAdminElevation,
    computeEffectiveRoles,
    getLandingPathForRoles,
    hasEffectiveRole,
    isPatientOnly,
    prismaUsersWithRole,
    resolveSessionContext,
} from '../lib/permissions';
import elevationRoutes from './elevation.routes';
import { sendPasswordResetEmail, sendAccountSetupEmail } from '../lib/email';
import { logAudit } from '../lib/audit';
import { checkLoginLockout, recordLoginFailure, clearLoginFailures } from '../lib/loginLockout';
import { extractToken, requireAuth } from '../middleware/auth.middleware';
import { syncUpcomingAppointmentsToGoogleCalendar } from '../lib/googleCalendar';

const router = Router();
router.use('/', elevationRoutes);

const loginSchema = z.object({
    email: z.string().email().max(150),
    password: z.string().min(1).max(250),
});

const setupPasswordSchema = z.object({
    token: z.string().min(1),
    password: z.string().min(6),
    phone: z.string().optional().nullable(),
    dateOfBirth: z.string().optional().nullable(),
    gender: z.string().optional().nullable(),
    address: z.string().optional().nullable(),
});

// POST /api/auth/login
router.post('/login', async (req: Request, res: Response) => {
    try {
        const parseResult = loginSchema.safeParse(req.body);
        if (!parseResult.success) {
            return res.status(400).json({ error: 'Invalid email or password format' });
        }

        const { email, password } = parseResult.data;
        const normalizedEmail = email.toLowerCase().trim();
        const clientIp =
            (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
            req.ip ||
            'unknown';

        const lockout = await checkLoginLockout(normalizedEmail, clientIp);
        if (lockout.locked) {
            const retryMin = Math.max(1, Math.ceil((lockout.retryAfterSeconds || 60) / 60));
            res.setHeader('Retry-After', String(lockout.retryAfterSeconds || 60));
            await logAudit({
                userId: null,
                action: 'LOGIN_LOCKED',
                entity: 'Auth',
                details: { email: normalizedEmail, retryAfterSeconds: lockout.retryAfterSeconds },
                ipAddress: clientIp,
            });
            return res.status(429).json({
                error: `Too many failed login attempts. Try again in ${retryMin} minute(s).`,
            });
        }

        const user = await prisma.user.findFirst({
            where: {
                OR: [
                    { email: normalizedEmail },
                    ...(normalizedEmail === 'admin@elitedental.com' ? [{ email: 'elitedental@centre.com' }] : []),
                    ...(normalizedEmail === 'elitedental@centre.com' ? [{ email: 'admin@elitedental.com' }] : []),
                ],
            },
        });

        if (!user || !user.password) {
            const failState = await recordLoginFailure(normalizedEmail, clientIp);
            await logAudit({
                userId: user?.id || null,
                action: 'LOGIN_FAILED',
                entity: 'Auth',
                details: { email: normalizedEmail, reason: 'USER_NOT_FOUND_OR_NO_PASSWORD', lockedNow: failState.locked },
                ipAddress: clientIp,
            });
            if (failState.locked) {
                res.setHeader('Retry-After', String(failState.retryAfterSeconds || 60));
                return res.status(429).json({
                    error: 'Too many failed login attempts. Account temporarily locked for 15 minutes.',
                });
            }
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        const isValid = await verifyPassword(password, user.password);
        if (!isValid) {
            const failState = await recordLoginFailure(normalizedEmail, clientIp);
            await logAudit({
                userId: user.id,
                action: 'LOGIN_FAILED',
                entity: 'Auth',
                entityId: user.id,
                details: { email: normalizedEmail, reason: 'INVALID_PASSWORD', lockedNow: failState.locked },
                ipAddress: clientIp,
            });
            if (failState.locked) {
                res.setHeader('Retry-After', String(failState.retryAfterSeconds || 60));
                return res.status(429).json({
                    error: 'Too many failed login attempts. Account temporarily locked for 15 minutes.',
                });
            }
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        await clearLoginFailures(normalizedEmail);

        if (isPatientOnly({ role: user.role, roles: user.roles })) {
            return res.status(403).json({
                error: 'Patient web portal has moved to WhatsApp. Please message us on WhatsApp at +92 314 5475528 to manage your appointments.',
                code: 'PATIENT_PORTAL_DEPRECATED',
            });
        }

        if (!user.isActive || user.deletedAt) {
            await logAudit({
                userId: user.id,
                action: 'LOGIN_BLOCKED_INACTIVE',
                entity: 'Auth',
                entityId: user.id,
                ipAddress: clientIp,
            });
            return res.status(403).json({
                error: 'Your account has been deactivated. Contact the clinic administrator.',
                code: 'ACCOUNT_DEACTIVATED',
            });
        }

        const effectiveRoles = computeEffectiveRoles(user.role, user.roles);
        const sessionUser = resolveSessionContext(user);

        const accessToken = await signAccessToken({
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            roles: effectiveRoles,
            tokenVersion: user.tokenVersion,
        });

        const refreshToken = await signRefreshToken({
            id: user.id,
            tokenVersion: user.tokenVersion,
        });

        const isProduction = process.env.NODE_ENV === 'production';

        res.cookie('session', accessToken, {
            expires: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
            httpOnly: true,
            secure: isProduction,
            sameSite: isProduction ? 'none' : 'lax',
            path: '/',
        });

        res.cookie('refreshToken', refreshToken, {
            expires: new Date(Date.now() + 24 * 60 * 60 * 1000), // 1 day
            httpOnly: true,
            secure: isProduction,
            sameSite: isProduction ? 'none' : 'lax',
            path: '/',
        });

        return res.json({
            success: true,
            user: sessionUser,
            landingPath: sessionUser.landingPath,
            token: accessToken,
        });
    } catch (error: any) {
        return res.status(500).json({ error: error?.message || 'Internal server error' });
    }
});

// Helper to clear auth cookies with proper flags
const clearAuthCookies = (res: Response) => {
    const isProduction = process.env.NODE_ENV === 'production';
    const cookieOpts = {
        path: '/',
        httpOnly: true,
        secure: isProduction,
        sameSite: (isProduction ? 'none' : 'lax') as 'none' | 'lax',
        expires: new Date(0),
        maxAge: 0,
    };
    res.clearCookie('session', cookieOpts);
    res.clearCookie('refreshToken', cookieOpts);
    res.clearCookie('token', cookieOpts);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
};

// GET /api/auth/logout (Direct navigation / fallback)
router.get('/logout', async (req: Request, res: Response) => {
    const session = await getSession(extractToken(req));
    if (session?.id && typeof session.id === 'string') {
        await clearAdminElevation(session.id).catch(() => {});
    }
    clearAuthCookies(res);
    return res.redirect('/');
});

// POST /api/auth/logout (Client API call)
router.post('/logout', async (req: Request, res: Response) => {
    const session = await getSession(extractToken(req));
    if (session?.id && typeof session.id === 'string') {
        await clearAdminElevation(session.id).catch(() => {});
    }
    clearAuthCookies(res);
    return res.json({ success: true, redirect: '/' });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req: Request, res: Response) => {
    return res.json({ user: req.user });
});

// POST /api/auth/change-password (required: ADMIN or STAFF)
router.post('/change-password', requireAuth, async (req: Request, res: Response) => {
    try {
        const schema = z.object({
            currentPassword: z.string().min(1),
            newPassword: z.string().min(8, 'New password must be at least 8 characters').max(100),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password payload' });
        }

        const dbUser = await prisma.user.findUnique({ where: { id: req.user!.id } });
        if (!dbUser || !dbUser.password || !dbUser.isActive || dbUser.deletedAt) {
            return res.status(401).json({ error: 'Account is not active' });
        }

        const matches = await verifyPassword(parsed.data.currentPassword, dbUser.password);
        if (!matches) {
            return res.status(400).json({ error: 'Current/temporary password is incorrect' });
        }

        const hashed = await hashPassword(parsed.data.newPassword);
        const updated = await prisma.user.update({
            where: { id: dbUser.id },
            data: {
                password: hashed,
                mustChangePassword: false,
                adminElevatedUntil: null,
                tokenVersion: { increment: 1 },
            },
            select: { id: true, email: true, name: true, role: true, roles: true, tokenVersion: true },
        });

        const effectiveRoles = computeEffectiveRoles(updated.role, updated.roles);
        const freshToken = await signAccessToken({
            id: updated.id,
            email: updated.email,
            name: updated.name,
            role: updated.role,
            roles: effectiveRoles,
            tokenVersion: updated.tokenVersion,
        });
        const isProduction = process.env.NODE_ENV === 'production';
        res.cookie('session', freshToken, {
            expires: new Date(Date.now() + 60 * 60 * 1000),
            httpOnly: true,
            secure: isProduction,
            sameSite: isProduction ? 'none' : 'lax',
            path: '/',
        });

        await logAudit({
            userId: updated.id,
            action: 'PASSWORD_CHANGED',
            entity: 'Auth',
            entityId: updated.id,
            ipAddress: (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() || req.ip,
        });

        return res.json({
            success: true,
            role: updated.role,
            roles: effectiveRoles,
            landingPath: getLandingPathForRoles(effectiveRoles),
        });
    } catch {
        return res.status(500).json({ error: 'Failed to update password' });
    }
});

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req: Request, res: Response) => {
    try {
        const { email } = req.body;
        if (!email) {
            return res.status(400).json({ error: 'Email is required' });
        }

        const normalizedEmail = email.toLowerCase().trim();
        const user = await prisma.user.findFirst({
            where: {
                OR: [
                    { email: normalizedEmail },
                    ...(normalizedEmail === 'admin@elitedental.com' ? [{ email: 'elitedental@centre.com' }] : []),
                    ...(normalizedEmail === 'elitedental@centre.com' ? [{ email: 'admin@elitedental.com' }] : []),
                ],
            },
        });

        if (!user) {
            return res.json({ success: true, message: 'If an account exists, a reset link has been sent.' });
        }

        const resetToken = crypto.randomBytes(32).toString('hex');
        const resetTokenExpiry = new Date(Date.now() + 3600000); // 1 hour

        await prisma.user.update({
            where: { id: user.id },
            data: { resetToken, resetTokenExpiry },
        });

        const appUrl = process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
        const resetLink = `${appUrl}/reset-password?token=${resetToken}`;

        const hasSmtp = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
        if (hasSmtp) {
            try {
                await sendPasswordResetEmail(user.email || email, resetLink);
            } catch (emailErr) {
                console.error('[FORGOT PASSWORD] Failed to send email via SMTP:', emailErr);
            }
        } else {
            console.log('\n======================================================');
            console.log(`[AUTH DEMO] Password reset link for ${user.email || email}:`);
            console.log(`${resetLink}`);
            console.log('======================================================\n');
        }

        return res.json({
            success: true,
            message: hasSmtp
                ? 'A secure reset link has been sent to your registered email address.'
                : 'Reset token generated. In demo mode (SMTP not configured), click the button below to proceed.',
            resetLink: hasSmtp ? undefined : resetLink,
            demoMode: !hasSmtp,
        });
    } catch (error) {
        return res.status(500).json({ error: 'Something went wrong' });
    }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req: Request, res: Response) => {
    try {
        const { token, password } = req.body;
        if (!token || !password) {
            return res.status(400).json({ error: 'Token and password are required' });
        }

        const user = await prisma.user.findFirst({
            where: {
                resetToken: token,
                resetTokenExpiry: { gt: new Date() },
            },
        });

        if (!user) {
            return res.status(400).json({ error: 'Invalid or expired token' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        await prisma.user.update({
            where: { id: user.id },
            data: {
                password: hashedPassword,
                resetToken: null,
                resetTokenExpiry: null,
                adminElevatedUntil: null,
                tokenVersion: { increment: 1 },
            },
        });

        return res.json({ success: true, message: 'Password reset successfully' });
    } catch (error) {
        return res.status(500).json({ error: 'Something went wrong' });
    }
});

// POST /api/auth/register-request
router.post('/register-request', async (req: Request, res: Response) => {
    try {
        const { name, email } = req.body;
        if (!name || !email) {
            return res.status(400).json({ error: 'Name and email are required' });
        }

        const existing = await prisma.user.findUnique({ where: { email } });
        if (existing && existing.password) {
            return res.status(409).json({ error: 'This email is already registered. Please login instead.' });
        }

        const setupToken = crypto.randomBytes(32).toString('hex');
        const setupTokenExpiry = new Date(Date.now() + 24 * 3600000);

        if (existing) {
            await prisma.user.update({
                where: { email },
                data: {
                    name,
                    resetToken: setupToken,
                    resetTokenExpiry: setupTokenExpiry,
                },
            });
        } else {
            await prisma.user.create({
                data: {
                    name,
                    email,
                    resetToken: setupToken,
                    resetTokenExpiry: setupTokenExpiry,
                    role: 'PATIENT',
                    roles: buildInitialRoles('PATIENT'),
                },
            });
        }

        const appUrl = process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
        const setupLink = `${appUrl}/setup-password?token=${setupToken}`;

        try {
            await sendAccountSetupEmail(email, name, setupLink);
        } catch (emailErr) {
            console.error('[REGISTER REQUEST] Email send error:', emailErr);
        }

        return res.json({
            success: true,
            message: 'Registration request received. Please check your email to complete setup.',
        });
    } catch (error) {
        return res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/auth/setup-password
router.post('/setup-password', async (req: Request, res: Response) => {
    try {
        const parseResult = setupPasswordSchema.safeParse(req.body);
        if (!parseResult.success) {
            return res.status(400).json({ error: 'Invalid data format' });
        }

        const { token, password, phone, dateOfBirth, gender, address } = parseResult.data;

        const user = await prisma.user.findFirst({
            where: {
                resetToken: token,
                resetTokenExpiry: { gt: new Date() },
            },
        });

        if (!user) {
            return res.status(400).json({ error: 'Invalid or expired token' });
        }

        const hashedPassword = await hashPassword(password);

        const updatedUser = await prisma.user.update({
            where: { id: user.id },
            data: {
                password: hashedPassword,
                phone: phone || user.phone,
                dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : user.dateOfBirth,
                gender: gender || user.gender,
                address: address || user.address,
                resetToken: null,
                resetTokenExpiry: null,
                adminElevatedUntil: null,
            },
        });

        const effectiveRoles = computeEffectiveRoles(updatedUser.role, updatedUser.roles);
        const accessToken = await signAccessToken({
            id: updatedUser.id,
            email: updatedUser.email,
            name: updatedUser.name,
            role: updatedUser.role,
            roles: effectiveRoles,
            tokenVersion: updatedUser.tokenVersion,
        });

        const refreshToken = await signRefreshToken({
            id: updatedUser.id,
            tokenVersion: updatedUser.tokenVersion,
        });

        const isProduction = process.env.NODE_ENV === 'production';
        res.cookie('session', accessToken, {
            expires: new Date(Date.now() + 60 * 60 * 1000),
            httpOnly: true,
            secure: isProduction,
            sameSite: isProduction ? 'none' : 'lax',
            path: '/',
        });

        res.cookie('refreshToken', refreshToken, {
            expires: new Date(Date.now() + 24 * 60 * 60 * 1000),
            httpOnly: true,
            secure: isProduction,
            sameSite: isProduction ? 'none' : 'lax',
            path: '/',
        });

        return res.json({
            success: true,
            user: {
                id: updatedUser.id,
                name: updatedUser.name,
                email: updatedUser.email,
                role: updatedUser.role,
            },
        });
    } catch (error) {
        return res.status(500).json({ error: 'Something went wrong' });
    }
});

// GET /api/auth/google
router.get('/google', (_req: Request, res: Response) => {
    const oauth2Client = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        process.env.GOOGLE_REDIRECT_URI
    );

    const scopes = [
        'https://www.googleapis.com/auth/calendar',
        'https://www.googleapis.com/auth/calendar.events',
    ];

    const url = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: scopes,
        prompt: 'consent',
    });

    return res.redirect(url);
});

// GET /api/auth/google/callback
router.get('/google/callback', async (req: Request, res: Response) => {
    try {
        const code = req.query.code as string;
        if (!code) {
            return res.status(400).json({ error: 'Missing authorization code' });
        }

        const oauth2Client = new google.auth.OAuth2(
            process.env.GOOGLE_CLIENT_ID,
            process.env.GOOGLE_CLIENT_SECRET,
            process.env.GOOGLE_REDIRECT_URI
        );

        const { tokens } = await oauth2Client.getToken(code);
        oauth2Client.setCredentials(tokens);

        const token = extractToken(req);
        let userId: string | null = null;
        let effectiveRoles = buildInitialRoles('ADMIN');

        if (token) {
            try {
                const session = await decrypt(token);
                userId = session.id as string;
                effectiveRoles = computeEffectiveRoles(
                    (session.role as string) || 'ADMIN',
                    session.roles as string[] | undefined
                );
            } catch (err) {
                console.warn('Session decrypt in google callback failed, using admin fallback:', err);
            }
        }

        if (!userId) {
            const adminUser = await prisma.user.findFirst({
                where: prismaUsersWithRole('ADMIN'),
                orderBy: { createdAt: 'asc' },
            });
            if (adminUser) {
                userId = adminUser.id;
                effectiveRoles = computeEffectiveRoles(adminUser.role, adminUser.roles);
            }
        }

        if (!userId) {
            return res.status(401).json({ error: 'Unauthorized: No admin account found to bind Google Calendar' });
        }

        await prisma.user.update({
            where: { id: userId },
            data: {
                googleCalendarToken: JSON.stringify(tokens),
                googleCalendarRefreshToken: tokens.refresh_token || undefined,
                googleCalendarConnected: true,
            },
        });

        // Automatically sync any appointments (e.g. booked earlier before connecting) to Google Calendar
        syncUpcomingAppointmentsToGoogleCalendar().catch((syncErr) => {
            console.error('[Google Calendar] Automatic post-connect sync error:', syncErr);
        });

        const appUrl = process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
        if (hasEffectiveRole({ role: effectiveRoles[0], roles: effectiveRoles }, 'ADMIN')) {
            return res.redirect(`${appUrl}/admin/settings`);
        }
        return res.redirect(`${appUrl}${getLandingPathForRoles(effectiveRoles)}`);
    } catch (error) {
        console.error('Google Auth Callback Error:', error);
        return res.status(500).json({ error: 'Failed to authenticate with Google' });
    }
});

export default router;

