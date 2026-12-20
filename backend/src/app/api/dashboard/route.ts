import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth, resolveTeamScope } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;

  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  const teamFilter = teamId ? { teamId } : {};
  const clubOrTeamFilter = teamId ? { OR: [{ teamId: null }, { teamId }] } : {};

  const [
    activeLoansCount,
    inventoryItems,
    upcomingEvents,
    upcomingMilestones,
    announcements,
    pendingTasksCount,
    pendingUsersCount,
  ] = await Promise.all([
    prisma.inventoryLoan.count({
      where: { returnedAt: null, ...(teamId ? { item: { teamId } } : {}) },
    }),
    prisma.inventoryItem.findMany({
      where: teamFilter,
      select: { id: true, name: true, quantity: true, minStockThreshold: true, status: true },
    }),
    prisma.event.findMany({
      where: { ...clubOrTeamFilter, startDate: { gte: new Date() } },
      orderBy: { startDate: 'asc' },
      take: 4,
      include: { _count: { select: { rsvps: true } } },
    }),
    prisma.competitionMilestone.findMany({
      where: { ...teamFilter, isCompleted: false, deadline: { gte: new Date() } },
      orderBy: { deadline: 'asc' },
      take: 4,
    }),
    prisma.announcement.findMany({
      where: clubOrTeamFilter,
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
      take: 5,
      include: { createdBy: { select: { fullName: true } } },
    }),
    prisma.task.count({
      where: { ...teamFilter, status: { not: 'DONE' } },
    }),
    user.role.level >= 60
      ? prisma.user.count({ where: { status: 'PENDING' } })
      : Promise.resolve(0),
  ]);

  const lowStockItems = inventoryItems.filter((i) => i.quantity <= i.minStockThreshold);

  return NextResponse.json({
    scopeTeamId: teamId,
    kpis: {
      activeLoansCount,
      lowStockCount: lowStockItems.length,
      pendingTasksCount,
      pendingUsersCount,
      activityPoints: user.activityPoints,
    },
    lowStockItems: lowStockItems.slice(0, 5),
    upcomingEvents,
    upcomingMilestones,
    announcements,
  });
}
