import { NextRequest, NextResponse } from 'next/server';
import { ThemePreference } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req, { allowPending: true });
  if (error || !user) return error!;

  const teams = user.role.canSwitchTeams
    ? await prisma.team.findMany({ orderBy: { name: 'asc' } })
    : user.team
      ? [user.team]
      : [];

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      studentNo: user.studentNo,
      department: user.department,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      status: user.status,
      memberQrCode: user.memberQrCode,
      subTeam: user.subTeam,
      themePreference: user.themePreference,
      activityPoints: user.activityPoints,
      role: {
        id: user.role.id,
        slug: user.role.slug,
        name: user.role.name,
        level: user.role.level,
        badgeColor: user.customBadgeColor || user.role.badgeColor,
        canSwitchTeams: user.role.canSwitchTeams,
      },
      team: user.team,
      permissions: user.effectivePermissions,
    },
    availableTeams: teams,
  });
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requireAuth(req, { allowPending: true });
  if (error || !user) return error!;

  const { themePreference, expoPushToken, phone, department } = (await req.json()) as {
    themePreference?: ThemePreference;
    expoPushToken?: string;
    phone?: string;
    department?: string;
  };

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(themePreference ? { themePreference } : {}),
      ...(expoPushToken ? { expoPushToken } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(department !== undefined ? { department } : {}),
    },
    select: { id: true, themePreference: true, phone: true, department: true },
  });

  return NextResponse.json({ user: updated });
}
