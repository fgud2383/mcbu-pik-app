import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

// Modül 13: Kişisel Gizli Notlar & Yerel Alarm Sistemi
// KESİN GİZLİLİK: Tüm sorgular daima oturum açan kullanıcının kendi `user.id` değeriyle filtrelenir.
// Uygulama Kurucusu dahil başka HİÇBİR kullanıcı bu notlara erişemez.

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req, { allowPending: true });
  if (error || !user) return error!;

  const notes = await prisma.personalNote.findMany({
    where: { userId: user.id },
    orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
  });

  return NextResponse.json({ notes });
}

const noteSchema = z.object({
  title: z.string().min(1).max(160),
  content: z.string().max(10000),
  alarmAt: z.string().datetime().nullable().optional(),
  isAlarmEnabled: z.boolean().optional(),
  isPinned: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req, { allowPending: true });
  if (error || !user) return error!;

  try {
    const data = noteSchema.parse(await req.json());
    const note = await prisma.personalNote.create({
      data: {
        userId: user.id,
        title: data.title,
        content: data.content,
        alarmAt: data.alarmAt ? new Date(data.alarmAt) : null,
        isAlarmEnabled: data.isAlarmEnabled ?? false,
        isPinned: data.isPinned ?? false,
      },
    });
    return NextResponse.json({ note }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Geçersiz not verisi.' }, { status: 400 });
    return NextResponse.json({ error: 'Not kaydedilemedi.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requireAuth(req, { allowPending: true });
  if (error || !user) return error!;

  const { id, title, content, alarmAt, isAlarmEnabled, isPinned } = (await req.json()) as {
    id: string;
    title?: string;
    content?: string;
    alarmAt?: string | null;
    isAlarmEnabled?: boolean;
    isPinned?: boolean;
  };

  // Sahiplik kontrolü: sadece kendi userId'si
  const existing = await prisma.personalNote.findFirst({ where: { id, userId: user.id } });
  if (!existing) return NextResponse.json({ error: 'Not bulunamadı.' }, { status: 404 });

  const note = await prisma.personalNote.update({
    where: { id },
    data: {
      ...(title !== undefined ? { title } : {}),
      ...(content !== undefined ? { content } : {}),
      ...(alarmAt !== undefined ? { alarmAt: alarmAt ? new Date(alarmAt) : null } : {}),
      ...(isAlarmEnabled !== undefined ? { isAlarmEnabled } : {}),
      ...(isPinned !== undefined ? { isPinned } : {}),
    },
  });
  return NextResponse.json({ note });
}

export async function DELETE(req: NextRequest) {
  const { user, error } = await requireAuth(req, { allowPending: true });
  if (error || !user) return error!;

  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Not ID gerekli.' }, { status: 400 });

  await prisma.personalNote.deleteMany({ where: { id, userId: user.id } });
  return NextResponse.json({ deleted: true });
}
