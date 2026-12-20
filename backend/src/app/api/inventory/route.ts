import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { InventoryStatus, PermissionKey } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth, resolveTeamScope } from '@/lib/auth';
import { writeAuditLog } from '@/lib/audit';

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  const items = await prisma.inventoryItem.findMany({
    where: teamId ? { teamId } : {},
    orderBy: { updatedAt: 'desc' },
    include: {
      team: { select: { name: true } },
      loans: {
        where: { returnedAt: null },
        include: { user: { select: { id: true, fullName: true } } },
      },
    },
  });

  return NextResponse.json({
    items: items.map((i) => ({
      ...i,
      isLowStock: i.quantity <= i.minStockThreshold,
    })),
  });
}

const createItemSchema = z.object({
  name: z.string().min(2).max(160),
  category: z.string().min(2).max(80),
  sku: z.string().optional(),
  quantity: z.number().int().min(0).default(1),
  minStockThreshold: z.number().int().min(0).default(2),
  status: z.nativeEnum(InventoryStatus).default(InventoryStatus.SAGLAM),
  location: z.string().optional(),
  notes: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req, { permission: PermissionKey.MANAGE_INVENTORY });
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user, { requireTeam: true });
  if (teamErr || !teamId) return teamErr!;

  try {
    const data = createItemSchema.parse(await req.json());
    const item = await prisma.inventoryItem.create({
      data: { ...data, teamId },
    });

    await writeAuditLog({
      actorId: user.id,
      action: 'INVENTORY_CREATED',
      entityType: 'InventoryItem',
      entityId: item.id,
      teamId,
      metadata: { name: item.name, quantity: item.quantity },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Geçersiz malzeme verisi.' }, { status: 400 });
    return NextResponse.json({ error: 'Malzeme eklenemedi.' }, { status: 500 });
  }
}
