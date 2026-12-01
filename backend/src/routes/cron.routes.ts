import { Router, Request, Response } from 'express';
import { expirePastAppointments } from '../lib/appointment-status';
import { authenticate } from '../lib/auth';
import { authorizeRoles } from '../lib/permissions';
import { extractToken } from '../middleware/auth.middleware';

const router = Router();

async function isCronAuthorized(req: Request): Promise<boolean> {
    const authHeader = req.headers.authorization;
    const configuredSecret = (process.env.N8N_SECRET_KEY || 'elite-dental-n8n-bot-secret-key-2026').trim();
    const fallbackSecret = 'elite-dental-n8n-bot-secret-key-2026';
    const cronSecret = (process.env.CRON_SECRET || '').trim();

    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
        const token = authHeader.substring(7).trim();
        if (token === configuredSecret || token === fallbackSecret || (cronSecret && token === cronSecret)) {
            return true;
        }
    }

    const querySecret = req.query.secret as string;
    if (querySecret && (querySecret === configuredSecret || querySecret === fallbackSecret || (cronSecret && querySecret === cronSecret))) {
        return true;
    }

    try {
        const token = extractToken(req);
        if (token) {
            const session = await authenticate(token);
            if (authorizeRoles(session, ['ADMIN', 'DOCTOR', 'STAFF']).allowed) {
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

