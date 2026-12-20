import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { PermissionKey } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth, resolveTeamScope } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  const polls = await prisma.poll.findMany({
    where: teamId ? { OR: [{ teamId: null }, { teamId }] } : {},
    orderBy: { createdAt: 'desc' },
    include: {
      options: { include: { _count: { select: { votes: true } } } },
      votes: { where: { userId: user.id }, select: { optionId: true } },
    },
  });

  return NextResponse.json({
    polls: polls.map((p) => {
      const totalVotes = p.options.reduce((sum, o) => sum + o._count.votes, 0);
      return {
        id: p.id,
        question: p.question,
        teamId: p.teamId,
        isClosed: p.isClosed,
        closesAt: p.closesAt,
        totalVotes,
        myOptionIds: p.votes.map((v) => v.optionId),
        options: p.options.map((o) => ({
          id: o.id,
          label: o.label,
          votes: o._count.votes,
          percent: totalVotes > 0 ? Math.round((o._count.votes / totalVotes) * 100) : 0,
        })),
      };
    }),
  });
}

const createPollSchema = z.object({
  question: z.string().min(4).max(300),
  options: z.array(z.string().min(1).max(120)).min(2).max(8),
  clubWide: z.boolean().optional(),
  closesAt: z.string().datetime().optional(),
});

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req, { permission: PermissionKey.CREATE_POLL });
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  try {
    const data = createPollSchema.parse(await req.json());
    const poll = await prisma.poll.create({
      data: {
        question: data.question,
        teamId: data.clubWide && user.role.canSwitchTeams ? null : teamId,
        closesAt: data.closesAt ? new Date(data.closesAt) : null,
        createdById: user.id,
        options: { create: data.options.map((label) => ({ label })) },
      },
      include: { options: true },
    });
    return NextResponse.json({ poll }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'En az 2 seçenekli anket girin.' }, { status: 400 });
    return NextResponse.json({ error: 'Anket oluşturulamadı.' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;

  const { pollId, optionId } = (await req.json()) as { pollId: string; optionId: string };
  const poll = await prisma.poll.findUnique({ where: { id: pollId } });
  if (!poll || poll.isClosed || (poll.closesAt && poll.closesAt < new Date())) {
    return NextResponse.json({ error: 'Anket kapalı veya bulunamadı.' }, { status: 400 });
  }
  if (poll.teamId && !user.role.canSwitchTeams && poll.teamId !== user.teamId) {
    return NextResponse.json({ error: 'Bu anket diğer takıma özeldir.' }, { status: 403 });
  }

  // Tekli oylamada önceki oyu değiştir
  if (!poll.allowMultiple) {
    await prisma.pollVote.deleteMany({ where: { pollId, userId: user.id } });
  }

  const vote = await prisma.pollVote.upsert({
    where: { pollId_optionId_userId: { pollId, optionId, userId: user.id } },
    update: {},
    create: { pollId, optionId, userId: user.id },
  });

  return NextResponse.json({ vote });
}
