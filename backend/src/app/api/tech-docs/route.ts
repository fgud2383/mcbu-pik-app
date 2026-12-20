import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { PermissionKey, TechDocCategory } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth, resolveTeamScope } from '@/lib/auth';
import { writeAuditLog } from '@/lib/audit';

// Modül 9: YALNIZCA YETKİLİLER (Kurucu, Başkan, Başkan Yrd., Yönetim Ekibi veya ACCESS_TECH_LIBRARY izni olanlar)
// Normal Takım Üyeleri API seviyesinde 403 Forbidden ile kesin olarak engellenir.

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req, { permission: PermissionKey.ACCESS_TECH_LIBRARY });
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  const docs = await prisma.techDocument.findMany({
    where: teamId ? { OR: [{ teamId: null }, { teamId }] } : {},
    orderBy: { createdAt: 'desc' },
    include: {
      team: { select: { name: true } },
      uploadedBy: { select: { fullName: true } },
    },
  });

  return NextResponse.json({ documents: docs });
}

const createDocSchema = z.object({
  title: z.string().min(2).max(160),
  category: z.nativeEnum(TechDocCategory).default(TechDocCategory.DIGER),
  url: z.string().url(),
  description: z.string().optional(),
  clubWide: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req, { permission: PermissionKey.MANAGE_TECH_LIBRARY });
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  try {
    const data = createDocSchema.parse(await req.json());
    const doc = await prisma.techDocument.create({
      data: {
        title: data.title,
        category: data.category,
        url: data.url,
        description: data.description,
        teamId: data.clubWide && user.role.canSwitchTeams ? null : teamId,
        uploadedById: user.id,
      },
    });

    await writeAuditLog({
      actorId: user.id,
      action: 'TECH_DOC_CREATED',
      entityType: 'TechDocument',
      entityId: doc.id,
      teamId: doc.teamId,
      metadata: { title: doc.title, category: doc.category },
    });

    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Geçerli başlık ve URL girin.' }, { status: 400 });
    return NextResponse.json({ error: 'Doküman eklenemedi.' }, { status: 500 });
  }
}
