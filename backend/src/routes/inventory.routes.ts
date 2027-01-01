import { safeMessage } from '../lib/safeError';
import { Router, Request, Response } from 'express';
import { PaymentMethod } from '../generated/client';
import prisma from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth.middleware';

import { logAudit } from '../lib/audit';

const router = Router();
const VALID_METHODS = new Set<string>(['CASH', 'CARD', 'ONLINE', 'BANK_TRANSFER', 'JAZZCASH', 'EASYPAISA']);

function getKarachiTodayClosingUtc(): { dateKey: string; closingDateUtc: Date; expenseDate: Date } {
    const pktNow = new Date(Date.now() + 5 * 60 * 60 * 1000);
    const y = pktNow.getUTCFullYear();
    const m = pktNow.getUTCMonth();
    const d = pktNow.getUTCDate();
    const dateKey = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const closingDateUtc = new Date(Date.UTC(y, m, d, 0, 0, 0, 0));
    const expenseDate = new Date(Date.UTC(y, m, d, 12, 0, 0, 0));
    return { dateKey, closingDateUtc, expenseDate };
}

async function recordSuppliesExpenseTx(
    tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
    params: {
        itemName: string;
        qtyAdded: number;
        purchaseCost: number;
        paymentMethod?: string;
        vendor?: string;
        recordedById?: string;
    }
) {
    const amount = Math.round(Number(params.purchaseCost) || 0);
    if (amount <= 0) return null;

    const { dateKey, closingDateUtc, expenseDate } = getKarachiTodayClosingUtc();
    const closing = await tx.dailyClosing.findUnique({
        where: { closingDate: closingDateUtc },
        select: { status: true },
    });
    if (closing?.status === 'APPROVED') {
        throw new Error(`Day ${dateKey} is closed and locked. Reopen it in Daily Closing before recording a supply expense.`);
    }

    const method = (params.paymentMethod && VALID_METHODS.has(params.paymentMethod)
        ? params.paymentMethod
        : 'CASH') as PaymentMethod;

    const qtyLabel = params.qtyAdded > 0 ? ` (+${params.qtyAdded} units)` : '';
    return tx.expense.create({
        data: {
            title: `Inventory: ${params.itemName}${qtyLabel}`,
            category: 'SUPPLIES',
            amount,
            method,
            expenseDate,
            vendor: params.vendor?.trim() || null,
            notes: 'Recorded automatically from Clinic Inventory',
            recordedById: params.recordedById || null,
        },
    });
}

// GET /api/inventory - Fetch all inventory items
router.get('/', requireAuth, requireRole('ADMIN', 'STAFF'), async (_req: Request, res: Response) => {
    try {
        const items = await prisma.inventory.findMany({
            orderBy: { itemName: 'asc' },
        });
        return res.json({ items });
    } catch (error) {
        console.error('Fetch inventory error:', error);
        return res.status(500).json({ error: 'Failed to fetch inventory' });
    }
});

// POST /api/inventory - Create inventory item (Admin only)
router.post('/', requireAuth, requireRole('ADMIN'), async (req: Request, res: Response) => {
    try {
        const { itemName, quantity, minThreshold, purchaseCost, paymentMethod, vendor } = req.body;

        if (!itemName?.trim()) {
            return res.status(400).json({ error: 'Item name is required' });
        }

        const cleanName = itemName.trim();
        const cleanQty = Math.max(0, Number(quantity) || 0);
        const cleanCost = Math.max(0, Number(purchaseCost) || 0);

        const { item, expense } = await prisma.$transaction(async (tx) => {
            const createdItem = await tx.inventory.create({
                data: {
                    itemName: cleanName,
                    quantity: cleanQty,
                    minThreshold: Math.max(0, Number(minThreshold) || 5),
                },
            });

            const createdExpense = await recordSuppliesExpenseTx(tx, {
                itemName: cleanName,
                qtyAdded: cleanQty,
                purchaseCost: cleanCost,
                paymentMethod,
                vendor,
                recordedById: req.user?.id,
            });

            return { item: createdItem, expense: createdExpense };
        });

        return res.status(201).json({ success: true, item, expenseRecorded: Boolean(expense) });
    } catch (error) {
        const msg = safeMessage(error, 'Failed to create item');
        console.error('Create inventory item error:', error);
        return res.status(msg.includes('closed and locked') ? 409 : 500).json({ error: msg });
    }
});

// PATCH /api/inventory/:id - Update or restock inventory item (Admin only)
router.patch('/:id', requireAuth, requireRole('ADMIN'), async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { itemName, quantity, adjustBy, minThreshold, restockQty, purchaseCost, paymentMethod, vendor } = req.body;

        const cleanCost = Math.max(0, Number(purchaseCost) || 0);
        const cleanRestock = Math.max(0, Number(restockQty) || 0);

        const { item, expense } = await prisma.$transaction(async (tx) => {
            const existing = await tx.inventory.findUnique({ where: { id } });
            if (!existing) {
                throw new Error('Inventory item not found');
            }

            // Added in the database, so two people changing stock at once do not overwrite each other
            const step = Math.trunc(Number(adjustBy) || 0);
            const nextQty =
                cleanRestock > 0
                    ? { increment: cleanRestock }
                    : step !== 0
                      ? { increment: Math.max(step, -existing.quantity) }
                      : quantity !== undefined
                      ? Math.max(0, Number(quantity))
                      : undefined;

            const updatedItem = await tx.inventory.update({
                where: { id },
                data: {
                    itemName: itemName?.trim() || undefined,
                    quantity: nextQty,
                    minThreshold: minThreshold !== undefined ? Math.max(0, Number(minThreshold)) : undefined,
                },
            });

            const createdExpense = await recordSuppliesExpenseTx(tx, {
                itemName: updatedItem.itemName,
                qtyAdded: cleanRestock,
                purchaseCost: cleanCost,
                paymentMethod,
                vendor,
                recordedById: req.user?.id,
            });

            return { item: updatedItem, expense: createdExpense };
        });

        return res.json({ success: true, item, expenseRecorded: Boolean(expense) });
    } catch (error) {
        const msg = safeMessage(error, 'Failed to update item');
        console.error('Update inventory item error:', error);
        const status = msg.includes('closed and locked') ? 409 : msg.includes('not found') ? 404 : 500;
        return res.status(status).json({ error: msg });
    }
});

// DELETE /api/inventory/:id - Delete inventory item (Admin only)
router.delete('/:id', requireAuth, requireRole('ADMIN'), async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const removed = await prisma.inventory.delete({ where: { id } });
        await logAudit({
            userId: req.user!.id,
            role: req.user!.role,
            action: 'DELETE_INVENTORY_ITEM',
            entity: 'Inventory',
            entityId: id,
            oldValue: { itemName: removed.itemName, quantity: removed.quantity, minThreshold: removed.minThreshold },
            ipAddress: req.ip,
        });
        return res.json({ success: true });
    } catch (error) {
        console.error('Delete inventory item error:', error);
        return res.status(500).json({ error: 'Failed to delete item' });
    }
});

export default router;
