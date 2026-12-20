import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { PermissionKey, SponsorStage, SponsorSupportType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth, resolveTeamScope } from '@/lib/auth';

const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req);
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  const sponsors = await prisma.sponsor.findMany({
    where: teamId ? { teamId } : {},
    orderBy: { lastContactedAt: 'asc' },
    include: { assignedTo: { select: { id: true, fullName: true } }, team: { select: { name: true } } },
  });

  const now = Date.now();
  return NextResponse.json({
    sponsors: sponsors.map((s) => {
      const isOpen = s.stage !== 'ONAYLANDI' && s.stage !== 'REDDEDILDI';
      const daysSinceContact = Math.floor((now - s.lastContactedAt.getTime()) / (24 * 60 * 60 * 1000));
      return {
        ...s,
        daysSinceContact,
        needsFollowUp: isOpen && now - s.lastContactedAt.getTime() >= FIVE_DAYS_MS,
      };
    }),
  });
}

const createSponsorSchema = z.object({
  companyName: z.string().min(2).max(160),
  contactName: z.string().optional(),
  contactEmail: z.string().email().optional().or(z.literal('')),
  contactPhone: z.string().optional(),
  stage: z.nativeEnum(SponsorStage).default(SponsorStage.ADAY),
  supportType: z.nativeEnum(SponsorSupportType).default(SponsorSupportType.MALZEME),
  estimatedValue: z.number().nonnegative().optional(),
  notes: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req, { permission: PermissionKey.MANAGE_SPONSORS });
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user, { requireTeam: true });
  if (teamErr || !teamId) return teamErr!;

  try {
    const data = createSponsorSchema.parse(await req.json());
    const sponsor = await prisma.sponsor.create({
      data: {
        ...data,
        contactEmail: data.contactEmail || null,
        teamId,
        assignedToId: user.id,
        lastContactedAt: new Date(),
      },
    });
    return NextResponse.json({ sponsor }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Geçersiz sponsor verisi.' }, { status: 400 });
    return NextResponse.json({ error: 'Sponsor eklenemedi.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requireAuth(req, { permission: PermissionKey.MANAGE_SPONSORS });
  if (error || !user) return error!;

  const { id, stage, notes, touchContact } = (await req.json()) as {
    id: string;
    stage?: SponsorStage;
    notes?: string;
    touchContact?: boolean;
  };

  const existing = await prisma.sponsor.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: 'Sponsor bulunamadı.' }, { status: 404 });
  if (!user.role.canSwitchTeams && existing.teamId !== user.teamId) {
    return NextResponse.json({ error: 'Diğer takımın sponsorunu düzenleyemezsiniz.' }, { status: 403 });
  }

  const updated = await prisma.sponsor.update({
    where: { id },
    data: {
      ...(stage ? { stage } : {}),
      ...(notes !== undefined ? { notes } : {}),
      ...(stage || touchContact ? { lastContactedAt: new Date() } : {}),
    },
  });
  return NextResponse.json({ sponsor: updated });
}
