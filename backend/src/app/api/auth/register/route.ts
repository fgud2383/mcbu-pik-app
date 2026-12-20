import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { UserStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { hashPassword } from '@/lib/auth';
import { sendWelcomeEmail } from '@/lib/email';
import { sendExpoPush } from '@/lib/push';

const registerSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(128),
  studentNo: z.string().optional(),
  department: z.string().optional(),
  phone: z.string().optional(),
  expoPushToken: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = registerSchema.parse(await req.json());
    const email = body.email.trim().toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: 'Bu e-posta adresi zaten kayıtlı.' }, { status: 409 });
    }

    const guestRole = await prisma.role.findUnique({ where: { slug: 'guest' } });
    if (!guestRole) {
      return NextResponse.json({ error: 'Sistem rolleri henüz yüklenmemiş (seed çalıştırın).' }, { status: 500 });
    }

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: await hashPassword(body.password),
        fullName: body.fullName.trim(),
        studentNo: body.studentNo?.trim(),
        department: body.department?.trim(),
        phone: body.phone?.trim(),
        expoPushToken: body.expoPushToken,
        status: UserStatus.PENDING,
        roleId: guestRole.id,
      },
      select: { id: true, email: true, fullName: true, status: true },
    });

    // 1. Otomatik Hoş Geldiniz HTML e-postası
    await sendWelcomeEmail(user.email, user.fullName).catch(console.error);

    // 2. Üst yönetime (Kurucu, Başkan, Başkan Yrd.) anlık Push bildirimi
    const executives = await prisma.user.findMany({
      where: { status: UserStatus.APPROVED, role: { level: { gte: 60 } }, expoPushToken: { not: null } },
      select: { expoPushToken: true },
    });
    await sendExpoPush(
      executives.map((e) => e.expoPushToken),
      'Yeni Üye Başvurusu',
      `${user.fullName} (${user.email}) onay bekliyor.`,
      { screen: 'AdminUsers', userId: user.id }
    );

    return NextResponse.json(
      {
        message: 'Kaydınız alındı. Yönetici onayı sonrası uygulamaya erişebilirsiniz.',
        user,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Geçersiz kayıt bilgileri.', details: err.flatten() }, { status: 400 });
    }
    return NextResponse.json({ error: 'Kayıt sırasında hata oluştu.' }, { status: 500 });
  }
}
