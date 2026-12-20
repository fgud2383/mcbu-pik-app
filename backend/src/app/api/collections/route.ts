import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth, resolveTeamScope } from '@/lib/auth';
import { sendExpoPush } from '@/lib/push';

// Modül 8B: Ortak Para Toplama / Grup Malzeme Alımı (Örn: 1000 TL malzeme paylaşımı)
export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  const collections = await prisma.fundCollection.findMany({
    where: teamId ? { OR: [{ teamId: null }, { teamId }] } : {},
    orderBy: [{ isClosed: 'asc' }, { createdAt: 'desc' }],
    include: {
      team: { select: { name: true } },
      createdBy: { select: { fullName: true } },
      contributions: {
        include: { user: { select: { id: true, fullName: true } } },
        orderBy: { paidAt: 'desc' },
      },
    },
  });

  return NextResponse.json({
    collections: collections.map((c) => {
      const collected = c.contributions
        .filter((x) => x.isPaid)
        .reduce((sum, x) => sum + Number(x.amount), 0);
      const target = Number(c.targetAmount);
      const myContrib = c.contributions.find((x) => x.userId === user.id);
      return {
        ...c,
        targetAmount: target,
        perPersonShare: c.perPersonShare ? Number(c.perPersonShare) : null,
        collectedAmount: collected,
        remainingAmount: Math.max(0, target - collected),
        percent: target > 0 ? Math.min(100, Math.round((collected / target) * 100)) : 0,
        myPaid: Boolean(myContrib?.isPaid),
      };
    }),
  });
}

const createSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(500).optional(),
  targetAmount: z.number().positive(),
  perPersonShare: z.number().positive().optional(),
  receiverName: z.string().min(2).max(120),
  receiverIban: z.string().max(40).optional(),
  clubWide: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  try {
    const data = createSchema.parse(await req.json());
    const targetTeamId = data.clubWide && user.role.canSwitchTeams ? null : teamId;

    const collection = await prisma.fundCollection.create({
      data: {
        teamId: targetTeamId,
        title: data.title,
        description: data.description,
        targetAmount: data.targetAmount,
        perPersonShare: data.perPersonShare ?? null,
        receiverName: data.receiverName,
        receiverIban: data.receiverIban || null,
        createdById: user.id,
      },
    });

    // Takım üyelerine yeni para toplama bildirimi gönder
    const members = await prisma.user.findMany({
      where: {
        status: 'APPROVED',
        expoPushToken: { not: null },
        ...(targetTeamId ? { OR: [{ teamId: targetTeamId }, { role: { level: { gte: 80 } } }] } : {}),
      },
      select: { expoPushToken: true },
    });
    await sendExpoPush(
      members.map((m) => m.expoPushToken),
      `Ortak Alım / Para Toplama: ${collection.title}`,
      `Hedef: ₺${data.targetAmount}${data.perPersonShare ? ` (Kişi başı ₺${data.perPersonShare})` : ''} · Alıcı: ${data.receiverName}`
    );

    return NextResponse.json({ collection }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Geçersiz para toplama bilgisi.' }, { status: 400 });
    return NextResponse.json({ error: 'Kayıt oluşturulamadı.' }, { status: 500 });
  }
}

// Üye kendi payını ödediğini işaretler (veya günceller)
export async function PUT(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;

  const { collectionId, amount, note } = (await req.json()) as {
    collectionId: string;
    amount: number;
    note?: string;
  };
  if (!collectionId || !amount || amount <= 0) {
    return NextResponse.json({ error: 'Geçerli tutar girin.' }, { status: 400 });
  }

  const col = await prisma.fundCollection.findUnique({ where: { id: collectionId } });
  if (!col) return NextResponse.json({ error: 'Kayıt bulunamadı.' }, { status: 404 });
  if (col.teamId && !user.role.canSwitchTeams && col.teamId !== user.teamId) {
    return NextResponse.json({ error: 'Bu kayıt diğer takıma aittir.' }, { status: 403 });
  }

  const contribution = await prisma.fundContribution.upsert({
    where: { collectionId_userId: { collectionId, userId: user.id } },
    update: { amount, isPaid: true, paidAt: new Date(), note },
    create: { collectionId, userId: user.id, amount, isPaid: true, note },
  });

  return NextResponse.json({ contribution });
}
