import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { PermissionKey, Prisma, UserStatus } from '@prisma/client';
import { prisma } from './prisma';

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'dev-access-secret';
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret';

export const userWithAuthInclude = Prisma.validator<Prisma.UserInclude>()({
  role: true,
  team: true,
});

export type AuthenticatedUser = Prisma.UserGetPayload<{
  include: typeof userWithAuthInclude;
}> & {
  effectivePermissions: PermissionKey[];
};

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function signAccessToken(userId: string): string {
  return jwt.sign({ sub: userId, type: 'access' }, ACCESS_SECRET, { expiresIn: '15m' });
}

export async function issueTokenPair(userId: string, deviceInfo?: string) {
  const accessToken = signAccessToken(userId);
  const rawRefresh = jwt.sign(
    { sub: userId, type: 'refresh', jti: crypto.randomUUID() },
    REFRESH_SECRET,
    { expiresIn: '30d' }
  );

  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(rawRefresh),
      deviceInfo: deviceInfo?.slice(0, 120),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });

  return { accessToken, refreshToken: rawRefresh };
}

export function computeEffectivePermissions(
  rolePerms: PermissionKey[],
  customPerms: PermissionKey[]
): PermissionKey[] {
  return Array.from(new Set([...rolePerms, ...customPerms]));
}

export function hasPermission(user: AuthenticatedUser, permission: PermissionKey): boolean {
  if (user.role.level >= 100) return true; // Uygulama Kurucusu
  return user.effectivePermissions.includes(permission);
}

/**
 * Discord tarzı hiyerarşi denetimi:
 * - Yalnızca Kurucu (100), Başkan (80) ve Başkan Yardımcısı (60) rol atayabilir.
 * - Uygulama Kurucusu (isImmutable) hiçbir şekilde değiştirilemez.
 * - Hiçbir rol kendinden üst veya eşit seviyedeki birinin yetkisini düşüremez / değiştiremez.
 */
export function canModifyUserHierarchy(
  actor: AuthenticatedUser,
  targetRole: { level: number; isImmutable: boolean },
  newRoleLevel?: number
): { allowed: boolean; reason?: string } {
  if (!hasPermission(actor, PermissionKey.MANAGE_ROLES) || actor.role.level < 60) {
    return { allowed: false, reason: 'Rol ve izin yönetimi için yetkiniz bulunmuyor.' };
  }
  if (targetRole.isImmutable) {
    return { allowed: false, reason: 'Uygulama Kurucusu hesabı değiştirilemez.' };
  }
  if (targetRole.level >= actor.role.level) {
    return { allowed: false, reason: 'Kendinizden üst veya eşit seviyedeki bir üyeyi düzenleyemezsiniz.' };
  }
  if (newRoleLevel !== undefined && newRoleLevel >= actor.role.level && actor.role.level < 100) {
    return { allowed: false, reason: 'Kendi seviyenize eşit veya daha yüksek bir rol atayamazsınız.' };
  }
  return { allowed: true };
}

/**
 * Kesin Takım İzolasyonu (Multi-Tenant):
 * - Takım Üyesi & Yönetim Ekibi (canSwitchTeams = false) ASLA başka takımın verisini göremez.
 * - Kurucu, Başkan ve Başkan Yardımcısı (canSwitchTeams = true) X-Team-Id header'ı veya ?teamId= ile geçiş yapabilir.
 */
export function resolveTeamScope(
  req: NextRequest,
  user: AuthenticatedUser,
  options: { requireTeam?: boolean } = {}
): { teamId: string | null; error?: NextResponse } {
  const requestedTeamId =
    req.nextUrl.searchParams.get('teamId') || req.headers.get('x-team-id') || null;

  if (user.role.canSwitchTeams) {
    if (requestedTeamId === 'ALL' || !requestedTeamId) {
      if (options.requireTeam && !user.teamId) {
        return {
          teamId: null,
          error: NextResponse.json(
            { error: 'Bu işlem için bir takım seçmelisiniz (Vorion Team veya A2 Stardust).' },
            { status: 400 }
          ),
        };
      }
      return { teamId: requestedTeamId === 'ALL' ? null : (requestedTeamId || user.teamId) };
    }
    return { teamId: requestedTeamId };
  }

  // İzole takım üyesi / yönetim ekibi: kendi teamId'si dışına kesinlikle çıkamaz
  if (!user.teamId) {
    return {
      teamId: null,
      error: NextResponse.json(
        { error: 'Henüz bir takıma atanmadınız. Lütfen yönetim onayını bekleyin.' },
        { status: 403 }
      ),
    };
  }

  if (requestedTeamId && requestedTeamId !== user.teamId) {
    return {
      teamId: null,
      error: NextResponse.json(
        { error: 'Takım izolasyonu ihlali: Diğer takımın verilerine erişim yetkiniz yok.' },
        { status: 403 }
      ),
    };
  }

  return { teamId: user.teamId };
}

export async function requireAuth(
  req: NextRequest,
  options: {
    allowPending?: boolean;
    permission?: PermissionKey;
    minRoleLevel?: number;
  } = {}
): Promise<{ user?: AuthenticatedUser; error?: NextResponse }> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return { error: NextResponse.json({ error: 'Oturum açmanız gerekiyor.' }, { status: 401 }) };
  }

  const token = authHeader.slice(7);
  let payload: { sub?: string; type?: string };
  try {
    payload = jwt.verify(token, ACCESS_SECRET) as { sub?: string; type?: string };
    if (payload.type !== 'access' || !payload.sub) throw new Error('Invalid token type');
  } catch {
    return { error: NextResponse.json({ error: 'Geçersiz veya süresi dolmuş oturum.' }, { status: 401 }) };
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: userWithAuthInclude,
  });

  if (!dbUser) {
    return { error: NextResponse.json({ error: 'Kullanıcı bulunamadı.' }, { status: 401 }) };
  }

  if (dbUser.status === UserStatus.SUSPENDED) {
    return { error: NextResponse.json({ error: 'Hesabınız askıya alınmıştır.' }, { status: 403 }) };
  }

  if (!options.allowPending && dbUser.status !== UserStatus.APPROVED) {
    return {
      error: NextResponse.json(
        { error: 'Hesabınız henüz yönetim tarafından onaylanmadı (Onay Bekliyor).' },
        { status: 403 }
      ),
    };
  }

  const user: AuthenticatedUser = {
    ...dbUser,
    effectivePermissions: computeEffectivePermissions(
      dbUser.role.defaultPermissions,
      dbUser.customPermissions
    ),
  };

  if (options.minRoleLevel !== undefined && user.role.level < options.minRoleLevel) {
    return { error: NextResponse.json({ error: 'Bu işlem için rol seviyeniz yetersiz.' }, { status: 403 }) };
  }

  if (options.permission && !hasPermission(user, options.permission)) {
    return { error: NextResponse.json({ error: `Gerekli izin eksik: ${options.permission}` }, { status: 403 }) };
  }

  return { user };
}
