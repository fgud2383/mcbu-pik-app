import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { prisma } from '@/lib/prisma';
import { hashToken, issueTokenPair } from '@/lib/auth';

const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret';

export async function POST(req: NextRequest) {
  try {
    const { refreshToken, deviceInfo } = (await req.json()) as {
      refreshToken?: string;
      deviceInfo?: string;
    };
    if (!refreshToken) {
      return NextResponse.json({ error: 'Refresh token gerekli.' }, { status: 400 });
    }

    const payload = jwt.verify(refreshToken, REFRESH_SECRET) as { sub?: string; type?: string };
    if (payload.type !== 'refresh' || !payload.sub) {
      return NextResponse.json({ error: 'Geçersiz refresh token.' }, { status: 401 });
    }

    const tokenHash = hashToken(refreshToken);
    const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      return NextResponse.json({ error: 'Oturum süresi dolmuş, tekrar giriş yapın.' }, { status: 401 });
    }

    // Token rotation: eski token iptal, yeni çift üret
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await issueTokenPair(payload.sub, deviceInfo);
    return NextResponse.json(tokens);
  } catch {
    return NextResponse.json({ error: 'Refresh token doğrulanamadı.' }, { status: 401 });
  }
}
