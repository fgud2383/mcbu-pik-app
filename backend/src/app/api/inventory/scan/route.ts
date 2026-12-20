import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { writeAuditLog } from '@/lib/audit';

const scanSchema = z.object({
  qrCode: z.string().min(1),
  action: z.enum(['BORROW', 'RETURN']),
  quantity: z.number().int().min(1).default(1),
  notes: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;

  try {
    const body = scanSchema.parse(await req.json());
    const item = await prisma.inventoryItem.findUnique({ where: { qrCode: body.qrCode } });

    if (!item) {
      return NextResponse.json({ error: 'Bu QR koda ait envanter parçası bulunamadı.' }, { status: 404 });
    }

    // Kesin Takım İzolasyonu: Diğer takımın parçasını QR ile bile zimmet alamaz!
    if (!user.role.canSwitchTeams && item.teamId !== user.teamId) {
      return NextResponse.json(
        { error: 'Bu parça diğer takıma aittir; zimmet işlemi yapamazsınız.' },
        { status: 403 }
      );
    }

    if (body.action === 'BORROW') {
      if (item.quantity < body.quantity) {
        return NextResponse.json({ error: `Yetersiz stok (Mevcut: ${item.quantity}).` }, { status: 400 });
      }
      const [loan] = await prisma.$transaction([
        prisma.inventoryLoan.create({
          data: { itemId: item.id, userId: user.id, quantity: body.quantity, notes: body.notes },
        }),
        prisma.inventoryItem.update({
          where: { id: item.id },
          data: { quantity: { decrement: body.quantity }, status: 'PROJEDE' },
        }),
      ]);
      await writeAuditLog({
        actorId: user.id,
        action: 'INVENTORY_BORROWED',
        entityType: 'InventoryItem',
        entityId: item.id,
        teamId: item.teamId,
        metadata: { itemName: item.name, quantity: body.quantity },
      });
      return NextResponse.json({ message: `${item.name} zimmetinize alındı.`, loan });
    }

    // RETURN
    const activeLoan = await prisma.inventoryLoan.findFirst({
      where: { itemId: item.id, userId: user.id, returnedAt: null },
      orderBy: { borrowedAt: 'desc' },
    });
    if (!activeLoan) {
      return NextResponse.json({ error: 'Bu parça için üzerinizde aktif zimmet bulunamadı.' }, { status: 400 });
    }

    await prisma.$transaction([
      prisma.inventoryLoan.update({
        where: { id: activeLoan.id },
        data: { returnedAt: new Date(), conditionOnReturn: body.notes ?? 'Sağlam' },
      }),
      prisma.inventoryItem.update({
        where: { id: item.id },
        data: { quantity: { increment: activeLoan.quantity }, status: 'SAGLAM' },
      }),
    ]);

    return NextResponse.json({ message: `${item.name} başarıyla iade edildi.` });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Geçersiz QR zimmet isteği.' }, { status: 400 });
    return NextResponse.json({ error: 'QR zimmet işlemi başarısız.' }, { status: 500 });
  }
}
