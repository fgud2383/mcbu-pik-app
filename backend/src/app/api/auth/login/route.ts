import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { UserStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  computeEffectivePermissions,
  issueTokenPair,
  userWithAuthInclude,
  verifyPassword,
} from '@/lib/auth';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  expoPushToken: z.string().optional(),
  deviceInfo: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = loginSchema.parse(await req.json());
    const email = body.email.trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email },
      include: userWithAuthInclude,
    });

    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      return NextResponse.json({ error: 'E-posta veya şifre hatalı.' }, { status: 401 });
    }

    if (user.status === UserStatus.SUSPENDED) {
      return NextResponse.json({ error: 'Hesabınız askıya alınmıştır.' }, { status: 403 });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        ...(body.expoPushToken ? { expoPushToken: body.expoPushToken } : {}),
      },
    });

    const tokens = await issueTokenPair(user.id, body.deviceInfo);

    return NextResponse.json({
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        status: user.status,
        memberQrCode: user.memberQrCode,
        subTeam: user.subTeam,
        themePreference: user.themePreference,
        activityPoints: user.activityPoints,
        role: {
          slug: user.role.slug,
          name: user.role.name,
          level: user.role.level,
          badgeColor: user.customBadgeColor || user.role.badgeColor,
          canSwitchTeams: user.role.canSwitchTeams,
        },
        team: user.team ? { id: user.team.id, slug: user.team.slug, name: user.team.name } : null,
        permissions: computeEffectivePermissions(user.role.defaultPermissions, user.customPermissions),
      },
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Geçersiz giriş verisi.' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Giriş sırasında hata oluştu.' }, { status: 500 });
  }
}
