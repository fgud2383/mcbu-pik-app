import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { PermissionKey } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth, resolveTeamScope } from '@/lib/auth';
import { sendExpoPush } from '@/lib/push';

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  const announcements = await prisma.announcement.findMany({
    where: teamId ? { OR: [{ teamId: null }, { teamId }] } : {},
    orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
    include: { createdBy: { select: { fullName: true } }, team: { select: { name: true } } },
  });
  return NextResponse.json({ announcements });
}

const createSchema = z.object({
  title: z.string().min(2).max(160),
  body: z.string().min(2).max(4000),
  isPinned: z.boolean().optional(),
  clubWide: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req, { permission: PermissionKey.SEND_ANNOUNCEMENTS });
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  try {
    const data = createSchema.parse(await req.json());
    const targetTeamId = data.clubWide && user.role.canSwitchTeams ? null : teamId;

    const created = await prisma.announcement.create({
      data: {
        title: data.title,
        body: data.body,
        isPinned: data.isPinned ?? false,
        teamId: targetTeamId,
        createdById: user.id,
      },
    });

    const recipients = await prisma.user.findMany({
      where: {
        status: 'APPROVED',
        expoPushToken: { not: null },
        ...(targetTeamId ? { OR: [{ teamId: targetTeamId }, { role: { canSwitchTeams: true } }] } : {}),
      },
      select: { expoPushToken: true },
    });
    await sendExpoPush(recipients.map((r) => r.expoPushToken), `Duyuru: ${created.title}`, created.body.slice(0, 120));

    return NextResponse.json({ announcement: created }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Geçersiz duyuru verisi.' }, { status: 400 });
    return NextResponse.json({ error: 'Duyuru oluşturulamadı.' }, { status: 500 });
  }
}
