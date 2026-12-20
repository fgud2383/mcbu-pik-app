import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { PermissionKey, SubTeam, UserStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { canModifyUserHierarchy, requireAuth } from '@/lib/auth';
import { sendApprovalEmail } from '@/lib/email';
import { sendExpoPush } from '@/lib/push';
import { writeAuditLog } from '@/lib/audit';

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req, { minRoleLevel: 60 });
  if (error || !user) return error!;

  const [users, roles, teams] = await Promise.all([
    prisma.user.findMany({
      include: { role: true, team: true },
      orderBy: [{ status: 'asc' }, { role: { level: 'desc' } }, { fullName: 'asc' }],
    }),
    prisma.role.findMany({ orderBy: { level: 'desc' } }),
    prisma.team.findMany({ orderBy: { name: 'asc' } }),
  ]);

  return NextResponse.json({
    users: users.map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      studentNo: u.studentNo,
      department: u.department,
      status: u.status,
      subTeam: u.subTeam,
      customPermissions: u.customPermissions,
      customBadgeColor: u.customBadgeColor,
      activityPoints: u.activityPoints,
      role: u.role,
      team: u.team,
      createdAt: u.createdAt,
    })),
    roles,
    teams,
    allPermissions: Object.values(PermissionKey),
  });
}

const updateUserSchema = z.object({
  targetUserId: z.string(),
  status: z.nativeEnum(UserStatus).optional(),
  roleId: z.string().optional(),
  teamId: z.string().nullable().optional(),
  subTeam: z.nativeEnum(SubTeam).optional(),
  customPermissions: z.array(z.nativeEnum(PermissionKey)).optional(),
  customBadgeColor: z.string().nullable().optional(),
});

export async function PATCH(req: NextRequest) {
  const { user: actor, error } = await requireAuth(req, {
    minRoleLevel: 60,
    permission: PermissionKey.MANAGE_ROLES,
  });
  if (error || !actor) return error!;

  try {
    const body = updateUserSchema.parse(await req.json());

    const target = await prisma.user.findUnique({
      where: { id: body.targetUserId },
      include: { role: true, team: true },
    });
    if (!target) {
      return NextResponse.json({ error: 'Üye bulunamadı.' }, { status: 404 });
    }

    const newRole = body.roleId
      ? await prisma.role.findUnique({ where: { id: body.roleId } })
      : target.role;
    if (!newRole) {
      return NextResponse.json({ error: 'Geçersiz rol.' }, { status: 400 });
    }

    // Discord tarzı hiyerarşi denetimi
    const check = canModifyUserHierarchy(actor, target.role, newRole.level);
    if (!check.allowed) {
      return NextResponse.json({ error: check.reason }, { status: 403 });
    }

    const wasPending = target.status === UserStatus.PENDING;
    const nowApproved = body.status === UserStatus.APPROVED;

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.roleId ? { roleId: body.roleId } : {}),
        ...(body.teamId !== undefined ? { teamId: body.teamId } : {}),
        ...(body.subTeam ? { subTeam: body.subTeam } : {}),
        ...(body.customPermissions ? { customPermissions: body.customPermissions } : {}),
        ...(body.customBadgeColor !== undefined ? { customBadgeColor: body.customBadgeColor } : {}),
        ...(wasPending && nowApproved ? { approvedAt: new Date() } : {}),
      },
      include: { role: true, team: true },
    });

    await writeAuditLog({
      actorId: actor.id,
      action: wasPending && nowApproved ? 'USER_APPROVED' : 'USER_ROLE_UPDATED',
      entityType: 'User',
      entityId: updated.id,
      teamId: updated.teamId,
      metadata: {
        targetEmail: updated.email,
        oldRole: target.role.name,
        newRole: updated.role.name,
        team: updated.team?.name ?? 'Tüm Takımlar',
        status: updated.status,
      },
    });

    // Onay anında otomatik e-posta + Push bildirimi
    if (wasPending && nowApproved) {
      const teamLabel = updated.team?.name ?? 'MCBÜ PİK Yönetim';
      await sendApprovalEmail(updated.email, updated.fullName, updated.role.name, teamLabel).catch(
        console.error
      );
      await sendExpoPush(
        [updated.expoPushToken],
        'Hesabınız Onaylandı!',
        `Rolünüz: ${updated.role.name} · Takımınız: ${teamLabel}`
      );
    }

    return NextResponse.json({ user: updated });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Geçersiz güncelleme verisi.' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Üye güncellenemedi.' }, { status: 500 });
  }
}
