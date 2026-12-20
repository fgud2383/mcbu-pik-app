import { NextRequest, NextResponse } from 'next/server';
import { PermissionKey } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

// Modül 12: İşlem Geçmişi (Audit Log) — YALNIZCA Uygulama Kurucusu (100) ve Başkan (80)
export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req, {
    minRoleLevel: 80,
    permission: PermissionKey.VIEW_AUDIT_LOG,
  });
  if (error || !user) return error!;

  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      actor: { select: { id: true, fullName: true, email: true } },
      team: { select: { name: true } },
    },
  });

  return NextResponse.json({ logs });
}
