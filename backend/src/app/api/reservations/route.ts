import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { sendExpoPush } from '@/lib/push';

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;

  // Ortak atölye ekipmanları ve aktif rezervasyonlar tüm kulüpçe görünür
  const [equipment, reservations] = await Promise.all([
    prisma.workshopEquipment.findMany({ orderBy: { name: 'asc' } }),
    prisma.equipmentReservation.findMany({
      where: { status: 'ACTIVE', endTime: { gte: new Date() } },
      orderBy: { startTime: 'asc' },
      include: {
        equipment: { select: { id: true, name: true, category: true } },
        user: { select: { id: true, fullName: true } },
        team: { select: { name: true } },
      },
    }),
  ]);

  return NextResponse.json({ equipment, reservations });
}

const reserveSchema = z.object({
  equipmentId: z.string(),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  purpose: z.string().max(250).optional(),
});

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;

  try {
    const body = reserveSchema.parse(await req.json());
    const start = new Date(body.startTime);
    const end = new Date(body.endTime);

    if (end <= start) {
      return NextResponse.json({ error: 'Bitiş saati başlangıç saatinden sonra olmalıdır.' }, { status: 400 });
    }

    // Çakışma kontrolü (Overlap Check): start < existing.endTime && end > existing.startTime
    const conflict = await prisma.equipmentReservation.findFirst({
      where: {
        equipmentId: body.equipmentId,
        status: 'ACTIVE',
        startTime: { lt: end },
        endTime: { gt: start },
      },
      include: { user: { select: { fullName: true } } },
    });

    if (conflict) {
      return NextResponse.json(
        {
          error: `Seçtiğiniz saat aralığı çakışıyor! Bu ekipman ${conflict.user.fullName} tarafından rezerve edilmiş.`,
          conflict,
        },
        { status: 409 }
      );
    }

    const reservation = await prisma.equipmentReservation.create({
      data: {
        equipmentId: body.equipmentId,
        userId: user.id,
        teamId: user.teamId,
        startTime: start,
        endTime: end,
        purpose: body.purpose,
      },
      include: {
        equipment: { select: { name: true } },
        user: { select: { fullName: true } },
      },
    });

    // Atölye rezervasyonunda Uygulama Kurucusu (100) ve Başkan'a (80) anlık Push bildirimi
    const leaders = await prisma.user.findMany({
      where: {
        status: 'APPROVED',
        role: { level: { gte: 80 } },
        expoPushToken: { not: null },
      },
      select: { expoPushToken: true },
    });
    const dateLabel = start.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' });
    const startLabel = start.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    const endLabel = end.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    await sendExpoPush(
      leaders.map((l) => l.expoPushToken),
      'Yeni Atölye Rezervasyonu',
      `${user.fullName}, ${reservation.equipment.name} ekipmanını ${dateLabel} ${startLabel}-${endLabel} için rezerve etti.`,
      { screen: 'Operations', reservationId: reservation.id }
    );

    return NextResponse.json({ reservation }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Geçersiz rezervasyon verisi.' }, { status: 400 });
    return NextResponse.json({ error: 'Rezervasyon oluşturulamadı.' }, { status: 500 });
  }
}
