import { NextRequest, NextResponse } from 'next/server';
import { PermissionKey } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth, resolveTeamScope } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  const sessions = await prisma.attendanceSession.findMany({
    where: teamId ? { OR: [{ teamId: null }, { teamId }] } : {},
    orderBy: { createdAt: 'desc' },
    take: 15,
    include: {
      _count: { select: { records: true } },
      createdBy: { select: { fullName: true } },
    },
  });

  return NextResponse.json({ sessions });
}

// Yönetici 5 dakikalık geçici QR yoklama oturumu başlatır
export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req, { permission: PermissionKey.MANAGE_ATTENDANCE });
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  const { title, clubWide, pointsReward } = (await req.json()) as {
    title?: string;
    clubWide?: boolean;
    pointsReward?: number;
  };

  if (!title?.trim()) {
    return NextResponse.json({ error: 'Toplantı / yoklama başlığı gerekli.' }, { status: 400 });
  }

  const session = await prisma.attendanceSession.create({
    data: {
      title: title.trim(),
      teamId: clubWide && user.role.canSwitchTeams ? null : teamId,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000), // 5 dakika geçerli geçici QR
      pointsReward: pointsReward ?? 10,
      createdById: user.id,
    },
  });

  return NextResponse.json({ session }, { status: 201 });
}

// Üye kamerayla QR okutarak yoklama verir + aktiflik puanı kazanır
export async function PUT(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;

  const { qrToken } = (await req.json()) as { qrToken?: string };
  if (!qrToken) return NextResponse.json({ error: 'QR token gerekli.' }, { status: 400 });

  const session = await prisma.attendanceSession.findUnique({ where: { qrToken } });
  if (!session) return NextResponse.json({ error: 'Geçersiz yoklama QR kodu.' }, { status: 404 });
  if (session.expiresAt < new Date()) {
    return NextResponse.json({ error: 'Bu yoklama QR kodunun 5 dakikalık süresi dolmuştur.' }, { status: 410 });
  }
  if (session.teamId && !user.role.canSwitchTeams && session.teamId !== user.teamId) {
    return NextResponse.json({ error: 'Bu yoklama diğer takıma aittir.' }, { status: 403 });
  }

  const already = await prisma.attendanceRecord.findUnique({
    where: { sessionId_userId: { sessionId: session.id, userId: user.id } },
  });
  if (already) {
    return NextResponse.json({ message: 'Bu oturum için yoklamanız zaten alındı.' });
  }

  await prisma.$transaction([
    prisma.attendanceRecord.create({
      data: { sessionId: session.id, userId: user.id },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { activityPoints: { increment: session.pointsReward } },
    }),
  ]);

  return NextResponse.json({
    message: `Yoklamanız alındı! +${session.pointsReward} aktiflik puanı kazandınız.`,
    sessionTitle: session.title,
  });
}
