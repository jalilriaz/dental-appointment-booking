import { Request, Response, NextFunction } from 'express';
import { logger } from '../lib/logger';
import { ZodError } from 'zod';

export function errorHandler(
    err: any,
    req: Request,
    res: Response,
    _next: NextFunction
) {
    logger.error({
        msg: 'Unhandled route error',
        error: err?.message || err,
        stack: err?.stack,
        url: req.originalUrl,
        method: req.method,
    });

    if (err instanceof ZodError) {
        return res.status(400).json({
            error: 'Validation Error',
            details: err.issues,
        });
    }

    const status = typeof err?.status === 'number' ? err.status : 500;
    // Server faults are logged above; their text can name tables and paths, so it stays here
    const message = status < 500 && err?.message ? err.message : 'Something went wrong. Please try again.';

    return res.status(status).json({
        error: message,
    });
}

