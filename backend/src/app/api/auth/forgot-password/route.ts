import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashToken } from '@/lib/auth';
import { sendPasswordResetEmail } from '@/lib/email';

export async function POST(req: NextRequest) {
  try {
    const { email } = (await req.json()) as { email?: string };
    if (!email) {
      return NextResponse.json({ error: 'E-posta adresi gerekli.' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (user) {
      const code = String(crypto.randomInt(100000, 999999));
      await prisma.passwordResetCode.create({
        data: {
          userId: user.id,
          codeHash: hashToken(code),
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        },
      });
      await sendPasswordResetEmail(user.email, user.fullName, code).catch(console.error);
    }

    // Güvenlik: E-posta kayıtlı olsun ya da olmasın aynı yanıt
    return NextResponse.json({
      message: 'E-posta adresiniz sistemde kayıtlıysa 6 haneli sıfırlama kodu gönderildi.',
    });
  } catch {
    return NextResponse.json({ error: 'Kod gönderilemedi.' }, { status: 500 });
  }
}
