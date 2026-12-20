import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { EventType, PermissionKey, RsvpStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth, resolveTeamScope } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  const events = await prisma.event.findMany({
    where: teamId ? { OR: [{ teamId: null }, { teamId }] } : {},
    orderBy: { startDate: 'asc' },
    include: {
      team: { select: { name: true } },
      rsvps: {
        include: { user: { select: { id: true, fullName: true, studentNo: true } } },
      },
    },
  });

  return NextResponse.json({
    events: events.map((ev) => ({
      ...ev,
      goingCount: ev.rsvps.filter((r) => r.status === 'GOING').length,
      myRsvp: ev.rsvps.find((r) => r.userId === user.id)?.status ?? null,
    })),
  });
}

const createEventSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().optional(),
  type: z.nativeEnum(EventType).default(EventType.TEKNIK_GEZI),
  location: z.string().optional(),
  startDate: z.string().datetime(),
  endDate: z.string().datetime().optional(),
  capacity: z.number().int().positive().nullable().optional(),
  clubWide: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req, { permission: PermissionKey.CREATE_EVENT });
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  try {
    const data = createEventSchema.parse(await req.json());
    const event = await prisma.event.create({
      data: {
        title: data.title,
        description: data.description,
        type: data.type,
        location: data.location,
        startDate: new Date(data.startDate),
        endDate: data.endDate ? new Date(data.endDate) : null,
        capacity: data.capacity ?? null,
        teamId: data.clubWide && user.role.canSwitchTeams ? null : teamId,
        createdById: user.id,
      },
    });
    return NextResponse.json({ event }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Geçersiz etkinlik verisi.' }, { status: 400 });
    return NextResponse.json({ error: 'Etkinlik oluşturulamadı.' }, { status: 500 });
  }
}

const rsvpSchema = z.object({
  eventId: z.string(),
  status: z.nativeEnum(RsvpStatus),
  note: z.string().max(200).optional(),
});

export async function PUT(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;

  try {
    const body = rsvpSchema.parse(await req.json());
    const event = await prisma.event.findUnique({ where: { id: body.eventId } });
    if (!event) return NextResponse.json({ error: 'Etkinlik bulunamadı.' }, { status: 404 });

    if (event.teamId && !user.role.canSwitchTeams && event.teamId !== user.teamId) {
      return NextResponse.json({ error: 'Bu etkinlik diğer takıma özeldir.' }, { status: 403 });
    }

    if (body.status === 'GOING' && event.capacity) {
      const currentGoing = await prisma.eventRsvp.count({
        where: { eventId: event.id, status: 'GOING', userId: { not: user.id } },
      });
      if (currentGoing >= event.capacity) {
        return NextResponse.json({ error: 'Etkinlik kontenjanı dolmuştur.' }, { status: 409 });
      }
    }

    const rsvp = await prisma.eventRsvp.upsert({
      where: { eventId_userId: { eventId: body.eventId, userId: user.id } },
      update: { status: body.status, note: body.note, respondedAt: new Date() },
      create: { eventId: body.eventId, userId: user.id, status: body.status, note: body.note },
    });

    return NextResponse.json({ rsvp });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Geçersiz RSVP isteği.' }, { status: 400 });
    return NextResponse.json({ error: 'Katılım yanıtı kaydedilemedi.' }, { status: 500 });
  }
}
