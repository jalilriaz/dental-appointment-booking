import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { expirePastAppointments } from '../lib/appointment-status';
import { authenticate } from '../lib/auth';
import { extractToken } from '../middleware/auth.middleware';

const router = Router();

function safeEqual(a: string, b: string): boolean {
    if (!a || !b) return false;
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

async function isCronAuthorized(req: Request): Promise<boolean> {
    const authHeader = req.headers.authorization;
    const configuredSecret = (process.env.N8N_SECRET_KEY || '').trim();
    const cronSecret = (process.env.CRON_SECRET || '').trim();
    const validSecrets = [configuredSecret, cronSecret].filter(Boolean);

    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
        const token = authHeader.substring(7).trim();
        if (validSecrets.some((sec) => safeEqual(token, sec))) {
            return true;
        }
    }

    const querySecret = typeof req.query.secret === 'string' ? req.query.secret.trim() : '';
    if (querySecret && validSecrets.some((sec) => safeEqual(querySecret, sec))) {
        return true;
    }

    try {
        const token = extractToken(req);
        if (token) {
            const user = await authenticate(token);
            if (user && ['ADMIN', 'STAFF'].includes(user.role)) {
                return true;
            }
        }
    } catch {
        // Continue
    }

    return false;
}

// GET or POST /api/cron/mark-missed
const handleMarkMissed = async (req: Request, res: Response) => {
    if (!(await isCronAuthorized(req))) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const result = await expirePastAppointments();
    return res.json({
        success: true,
        message: `Processed expired appointments. Marked ${result.updatedCount} as Missed (Not_Visited).`,
        ...result,
        timestamp: new Date().toISOString(),
    });
};

router.get('/mark-missed', handleMarkMissed);
router.post('/mark-missed', handleMarkMissed);

// GET or POST /api/cron/mark-Not Visited
const handleMarkNoShow = async (req: Request, res: Response) => {
    if (!(await isCronAuthorized(req))) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const result = await expirePastAppointments();
    return res.json({
        success: true,
        message: `Successfully processed ${result.updatedCount} past Not Visited appointments.`,
        ...result,
    });
};

router.get('/mark-Not Visited', handleMarkNoShow);
router.post('/mark-Not Visited', handleMarkNoShow);

export default router;

