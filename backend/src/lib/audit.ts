import { Prisma } from '@prisma/client';
import { prisma } from './prisma';

export async function writeAuditLog(params: {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  teamId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}) {
  // Kişisel gizli notlar ASLA audit log'a yazılmaz!
  if (params.entityType === 'PersonalNote') return;

  await prisma.auditLog.create({
    data: {
      actorId: params.actorId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      teamId: params.teamId ?? null,
      metadata: params.metadata,
      ipAddress: params.ipAddress ?? null,
    },
  });
}
