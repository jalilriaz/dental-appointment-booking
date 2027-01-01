import { safeMessage } from '../lib/safeError';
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
} from '../lib/auth';
import { sessionExpiresAt } from '../lib/sessionExpiry';
import { sendPasswordResetEmail } from '../lib/email';
import { logAudit } from '../lib/audit';
import { checkLoginLockout, recordLoginFailure, clearLoginFailures } from '../lib/loginLockout';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { syncUpcomingAppointmentsToGoogleCalendar } from '../lib/googleCalendar';

import { checkRateLimit } from '../lib/rateLimit';
const router = Router();

const loginSchema = z.object({
    email: z.string().email().max(150),
    password: z.string().min(1).max(250),
});

// Reset and invite tokens are 32 random bytes in hex; only their SHA-256 hash is stored.
const oneTimeToken = z.string().regex(/^[a-f0-9]{64}$/);
const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

const resetPasswordSchema = z.object({
    token: oneTimeToken,
    password: z.string().min(6).max(250),
});

const setupPasswordSchema = z.object({
    token: oneTimeToken,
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
            include: {
                doctorProfile: { select: { id: true, isActive: true } },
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

        if (user.role === 'PATIENT') {
            return res.status(403).json({
                error: 'Patient web portal has moved to WhatsApp. Please message us on WhatsApp at +92 314 5475528 to manage your appointments.',
                code: 'PATIENT_PORTAL_DEPRECATED',
            });
        }

        if (!user.isActive || user.deletedAt || (user.role === 'DOCTOR' && (!user.doctorProfile || !user.doctorProfile.isActive))) {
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

        const accessToken = await signAccessToken({
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            tokenVersion: user.tokenVersion,
        });

        const refreshToken = await signRefreshToken({
            id: user.id,
            tokenVersion: user.tokenVersion,
        });

        const isProduction = process.env.NODE_ENV === 'production';

        res.cookie('session', accessToken, {
            expires: sessionExpiresAt(),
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

        await logAudit({
            userId: user.id,
            role: user.role,
            action: 'LOGIN_SUCCESS',
            entity: 'Auth',
            entityId: user.id,
            details: { email: user.email, role: user.role },
            ipAddress: clientIp,
        });

        return res.json({
            success: true,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                mustChangePassword: user.mustChangePassword,
            },
        });
    } catch (error: any) {
        return res.status(500).json({ error: safeMessage(error, 'Internal server error') });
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
router.get('/logout', (_req: Request, res: Response) => {
    clearAuthCookies(res);
    return res.redirect('/');
});

// POST /api/auth/logout (Client API call)
router.post('/logout', (_req: Request, res: Response) => {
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
                tokenVersion: { increment: 1 },
            },
            select: { id: true, email: true, name: true, role: true, tokenVersion: true },
        });

        const freshToken = await signAccessToken({
            id: updated.id,
            email: updated.email,
            name: updated.name,
            role: updated.role,
            tokenVersion: updated.tokenVersion,
        });
        const isProduction = process.env.NODE_ENV === 'production';
        res.cookie('session', freshToken, {
            expires: sessionExpiresAt(),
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
            ipAddress: req.ip,
        });

        return res.json({ success: true, role: updated.role });
    } catch {
        return res.status(500).json({ error: 'Failed to update password' });
    }
});

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req: Request, res: Response) => {
    try {
        const { email } = req.body;
        if (!email || typeof email !== 'string') {
            return res.status(400).json({ error: 'Email is required' });
        }

        const normalizedEmail = email.toLowerCase().trim();
        // Each request can send mail, so limit both the caller and the address being mailed
        const window = { windowMs: 15 * 60 * 1000 };
        if (
            !checkRateLimit(req.ip || 'unknown', '/api/auth/forgot-password', { limit: 10, ...window }).success ||
            !checkRateLimit(normalizedEmail, '/api/auth/forgot-password:email', { limit: 3, ...window }).success
        ) {
            return res.status(429).json({ error: 'Too many reset requests. Try again in 15 minutes.' });
        }
        const user = await prisma.user.findFirst({
            where: {
                OR: [
                    { email: normalizedEmail },
                    ...(normalizedEmail === 'admin@elitedental.com' ? [{ email: 'elitedental@centre.com' }] : []),
                    ...(normalizedEmail === 'elitedental@centre.com' ? [{ email: 'admin@elitedental.com' }] : []),
                ],
            },
            include: {
                doctorProfile: { select: { id: true, isActive: true } },
            },
        });

        if (!user || user.deletedAt) {
            return res.json({ success: true, message: 'If an account exists, a reset link has been sent to the registered email address.' });
        }

        const resetToken = crypto.randomBytes(32).toString('hex');
        const resetTokenExpiry = new Date(Date.now() + 3600000); // 1 hour

        await prisma.user.update({
            where: { id: user.id },
            data: { resetToken: hashToken(resetToken), resetTokenExpiry },
        });

        const appUrl = process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
        const resetLink = `${appUrl}/reset-password?token=${resetToken}`;

        const hasSmtp = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
        const isProd = process.env.NODE_ENV === 'production';
        if (hasSmtp) {
            try {
                await sendPasswordResetEmail(user.email || email, resetLink);
            } catch (emailErr) {
                console.error('[FORGOT PASSWORD] Failed to send email via SMTP:', emailErr);
            }
        } else if (!isProd) {
            console.log('\n======================================================');
            console.log(`[AUTH DEV] Password reset link for ${user.email || email}:`);
            console.log(`${resetLink}`);
            console.log('======================================================\n');
        }

        return res.json({
            success: true,
            message: 'If an account exists, a reset link has been sent to the registered email address.',
            // Returning the link lets anyone reset any account, so it needs an explicit local opt-in.
            ...(!isProd && !hasSmtp && process.env.AUTH_DEMO_RESET_LINK === 'true' ? { resetLink, demoMode: true } : {}),
        });
    } catch (error) {
        return res.status(500).json({ error: 'Something went wrong' });
    }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req: Request, res: Response) => {
    try {
        const parsed = resetPasswordSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: 'Invalid or expired token, or password shorter than 6 characters' });
        }

        const user = await prisma.user.findFirst({
            where: {
                resetToken: hashToken(parsed.data.token),
                resetTokenExpiry: { gt: new Date() },
                deletedAt: null,
            },
            select: { id: true, email: true },
        });

        if (!user) {
            return res.status(400).json({ error: 'Invalid or expired token' });
        }

        await prisma.user.update({
            where: { id: user.id },
            data: {
                password: await hashPassword(parsed.data.password),
                resetToken: null,
                resetTokenExpiry: null,
                mustChangePassword: false,
                // Signs out every existing session for this account
                tokenVersion: { increment: 1 },
            },
        });

        if (user.email) await clearLoginFailures(user.email);
        await logAudit({
            userId: user.id,
            action: 'PASSWORD_RESET',
            entity: 'Auth',
            entityId: user.id,
            ipAddress: req.ip,
        });

        return res.json({ success: true, message: 'Password reset successfully' });
    } catch (error) {
        return res.status(500).json({ error: 'Something went wrong' });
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
                resetToken: hashToken(token),
                resetTokenExpiry: { gt: new Date() },
                deletedAt: null,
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
                isActive: true,
                mustChangePassword: false,
                phone: phone || user.phone,
                dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : user.dateOfBirth,
                gender: gender || user.gender,
                address: address || user.address,
                resetToken: null,
                resetTokenExpiry: null,
                tokenVersion: { increment: 1 },
            },
        });

        const accessToken = await signAccessToken({
            id: updatedUser.id,
            email: updatedUser.email,
            name: updatedUser.name,
            role: updatedUser.role,
            tokenVersion: updatedUser.tokenVersion,
        });

        const refreshToken = await signRefreshToken({
            id: updatedUser.id,
            tokenVersion: updatedUser.tokenVersion,
        });

        const isProduction = process.env.NODE_ENV === 'production';
        res.cookie('session', accessToken, {
            expires: sessionExpiresAt(),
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

// OAuth state is signed and tied to the admin who started the flow, so a callback cannot be forged.
const signOAuthState = (userId: string, expiresAt: number) =>
    crypto.createHmac('sha256', process.env.JWT_SECRET_KEY || '').update(`google-oauth:${userId}:${expiresAt}`).digest('hex');

const createOAuthState = (userId: string) => {
    const expiresAt = Date.now() + 10 * 60 * 1000;
    return `${expiresAt}.${signOAuthState(userId, expiresAt)}`;
};

const isValidOAuthState = (state: unknown, userId: string) => {
    if (typeof state !== 'string') return false;
    const [expiry, signature] = state.split('.');
    const expiresAt = Number(expiry);
    if (!signature || !expiresAt || expiresAt < Date.now()) return false;
    const expected = Buffer.from(signOAuthState(userId, expiresAt));
    const received = Buffer.from(signature);
    return expected.length === received.length && crypto.timingSafeEqual(expected, received);
};

// GET /api/auth/google (ADMIN only)
router.get('/google', requireAuth, requireRole('ADMIN'), (req: Request, res: Response) => {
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
        state: createOAuthState(req.user!.id),
    });

    return res.redirect(url);
});

// GET /api/auth/google/callback (ADMIN only)
router.get('/google/callback', requireAuth, requireRole('ADMIN'), async (req: Request, res: Response) => {
    try {
        const code = req.query.code as string;
        if (!code) {
            return res.status(400).json({ error: 'Missing authorization code' });
        }
        if (!isValidOAuthState(req.query.state, req.user!.id)) {
            return res.status(400).json({ error: 'Invalid or expired request. Start the connection again from Settings.' });
        }

        const oauth2Client = new google.auth.OAuth2(
            process.env.GOOGLE_CLIENT_ID,
            process.env.GOOGLE_CLIENT_SECRET,
            process.env.GOOGLE_REDIRECT_URI
        );

        const { tokens } = await oauth2Client.getToken(code);
        oauth2Client.setCredentials(tokens);

        await prisma.user.update({
            where: { id: req.user!.id },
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
        return res.redirect(`${appUrl}/admin/settings`);
    } catch (error) {
        console.error('Google Auth Callback Error:', error);
        return res.status(500).json({ error: 'Failed to authenticate with Google' });
    }
});

export default router;
