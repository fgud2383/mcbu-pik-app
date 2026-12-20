import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { PermissionKey, SubTeam, TaskPriority, TaskStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth, resolveTeamScope } from '@/lib/auth';
import { sendExpoPush } from '@/lib/push';

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  const subTeamParam = req.nextUrl.searchParams.get('subTeam') as SubTeam | null;

  const [tasks, milestones] = await Promise.all([
    prisma.task.findMany({
      where: {
        ...(teamId ? { teamId } : {}),
        ...(subTeamParam ? { subTeam: subTeamParam } : {}),
      },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
      include: {
        assignee: { select: { id: true, fullName: true } },
        team: { select: { name: true } },
      },
    }),
    prisma.competitionMilestone.findMany({
      where: teamId ? { teamId } : {},
      orderBy: { deadline: 'asc' },
    }),
  ]);

  return NextResponse.json({ tasks, milestones });
}

const createTaskSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().optional(),
  subTeam: z.nativeEnum(SubTeam).default(SubTeam.GENEL),
  priority: z.nativeEnum(TaskPriority).default(TaskPriority.MEDIUM),
  dueDate: z.string().datetime().optional(),
  assigneeId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req, { permission: PermissionKey.MANAGE_TASKS });
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user, { requireTeam: true });
  if (teamErr || !teamId) return teamErr!;

  try {
    const data = createTaskSchema.parse(await req.json());
    const task = await prisma.task.create({
      data: {
        title: data.title,
        description: data.description,
        subTeam: data.subTeam,
        priority: data.priority,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        assigneeId: data.assigneeId || null,
        teamId,
        createdById: user.id,
      },
      include: { assignee: { select: { expoPushToken: true, fullName: true } } },
    });

    // Atanan kişiye anlık Push bildirimi
    if (task.assignee?.expoPushToken) {
      await sendExpoPush(
        [task.assignee.expoPushToken],
        'Yeni Görev Atandı',
        `${task.title} (${task.subTeam})`,
        { screen: 'Tasks', taskId: task.id }
      );
    }

    return NextResponse.json({ task }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Geçersiz görev verisi.' }, { status: 400 });
    return NextResponse.json({ error: 'Görev oluşturulamadı.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;

  const { id, status } = (await req.json()) as { id: string; status: TaskStatus };
  const existing = await prisma.task.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: 'Görev bulunamadı.' }, { status: 404 });
  if (!user.role.canSwitchTeams && existing.teamId !== user.teamId) {
    return NextResponse.json({ error: 'Diğer takımın görevine erişemezsiniz.' }, { status: 403 });
  }

  const updated = await prisma.task.update({ where: { id }, data: { status } });
  return NextResponse.json({ task: updated });
}
