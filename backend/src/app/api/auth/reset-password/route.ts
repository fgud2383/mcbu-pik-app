import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { hashPassword, hashToken } from '@/lib/auth';

const resetSchema = z.object({
  email: z.string().email(),
  code: z.string().length(6),
  newPassword: z.string().min(6).max(128),
});

export async function POST(req: NextRequest) {
  try {
    const body = resetSchema.parse(await req.json());
    const user = await prisma.user.findUnique({ where: { email: body.email.trim().toLowerCase() } });
    if (!user) {
      return NextResponse.json({ error: 'Kod geçersiz veya süresi dolmuş.' }, { status: 400 });
    }

    const latestCode = await prisma.passwordResetCode.findFirst({
      where: { userId: user.id, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });

    if (!latestCode || latestCode.attempts >= 5) {
      return NextResponse.json({ error: 'Kod geçersiz veya deneme hakkı doldu.' }, { status: 400 });
    }

    if (latestCode.codeHash !== hashToken(body.code)) {
      await prisma.passwordResetCode.update({
        where: { id: latestCode.id },
        data: { attempts: { increment: 1 } },
      });
      return NextResponse.json({ error: 'Doğrulama kodu hatalı.' }, { status: 400 });
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(body.newPassword) },
      }),
      prisma.passwordResetCode.update({
        where: { id: latestCode.id },
        data: { usedAt: new Date() },
      }),
      prisma.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return NextResponse.json({ message: 'Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz.' });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: '6 haneli kod ve en az 6 karakterli şifre girin.' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Şifre sıfırlama başarısız.' }, { status: 500 });
  }
}
