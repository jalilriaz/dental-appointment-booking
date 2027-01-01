import { Router, Request, Response } from 'express';
import multer from 'multer';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { logger } from '../lib/logger';

const router = Router();

// Configure storage to save to frontend/public/uploads/treatments so frontend can serve images directly
const uploadDir = path.resolve(process.cwd(), '../frontend/public/uploads/treatments');

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 }, // 5 MB
}).single('file');

// The file is public, so its type comes from its content, never from the name or type the client sent
function imageExtension(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
    if (buf.length < 12) return null;
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
    if (buf.subarray(0, 4).toString('hex') === '89504e47') return 'png';
    if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
    return null;
}

// POST /api/upload
router.post('/', requireAuth, requireRole('ADMIN'), (req: Request, res: Response) => {
    upload(req, res, async (uploadError: unknown) => {
        if (uploadError) {
            return res.status(400).json({ error: 'Upload one image of up to 5 MB.' });
        }
        if (!req.file) {
            return res.status(400).json({ error: 'No file received.' });
        }
        const ext = imageExtension(req.file.buffer);
        if (!ext) {
            return res.status(400).json({ error: 'Invalid file type. Only JPG, PNG, and WEBP images are allowed.' });
        }

        try {
            const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
            await fs.promises.mkdir(uploadDir, { recursive: true });
            await fs.promises.writeFile(path.join(uploadDir, filename), req.file.buffer);
            return res.json({ url: `/uploads/treatments/${filename}`, success: true });
        } catch (error) {
            logger.error({ err: error }, 'Image upload failed');
            return res.status(500).json({ error: 'Failed to save the image.' });
        }
    });
});

export default router;
