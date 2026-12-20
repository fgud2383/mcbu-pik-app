import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { PermissionKey, ReimbursementStatus, TransactionType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth, resolveTeamScope } from '@/lib/auth';
import { writeAuditLog } from '@/lib/audit';

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req, { permission: PermissionKey.VIEW_BUDGET });
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user);
  if (teamErr) return teamErr;

  const transactions = await prisma.budgetTransaction.findMany({
    where: teamId ? { teamId } : {},
    orderBy: { transactionDate: 'desc' },
    include: {
      paidByUser: { select: { id: true, fullName: true } },
      team: { select: { name: true } },
    },
  });

  let totalIncome = 0;
  let totalExpense = 0;
  let pendingReimbursements = 0;

  transactions.forEach((t) => {
    const val = Number(t.amount);
    if (t.type === 'INCOME') totalIncome += val;
    else totalExpense += val;
    if (t.reimbursementStatus === 'PENDING') pendingReimbursements += val;
  });

  return NextResponse.json({
    summary: {
      totalIncome,
      totalExpense,
      balance: totalIncome - totalExpense,
      pendingReimbursements,
    },
    transactions,
  });
}

const txSchema = z.object({
  type: z.nativeEnum(TransactionType),
  amount: z.number().positive(),
  category: z.string().min(2).max(80),
  description: z.string().min(2).max(400),
  receiptUrl: z.string().url().optional().or(z.literal('')),
  paidByPersonal: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req, { permission: PermissionKey.MANAGE_BUDGET });
  if (error || !user) return error!;
  const { teamId, error: teamErr } = resolveTeamScope(req, user, { requireTeam: true });
  if (teamErr || !teamId) return teamErr!;

  try {
    const data = txSchema.parse(await req.json());
    const tx = await prisma.budgetTransaction.create({
      data: {
        teamId,
        type: data.type,
        amount: data.amount,
        category: data.category,
        description: data.description,
        receiptUrl: data.receiptUrl || null,
        paidByUserId: data.paidByPersonal ? user.id : null,
        reimbursementStatus: data.paidByPersonal
          ? ReimbursementStatus.PENDING
          : ReimbursementStatus.NOT_APPLICABLE,
      },
    });

    await writeAuditLog({
      actorId: user.id,
      action: 'BUDGET_TRANSACTION_CREATED',
      entityType: 'BudgetTransaction',
      entityId: tx.id,
      teamId,
      metadata: { type: tx.type, amount: Number(tx.amount), category: tx.category },
    });

    return NextResponse.json({ transaction: tx }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Geçersiz bütçe kaydı.' }, { status: 400 });
    return NextResponse.json({ error: 'Harcama/gelir kaydedilemedi.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requireAuth(req, { permission: PermissionKey.MANAGE_BUDGET });
  if (error || !user) return error!;

  const { id, reimbursementStatus } = (await req.json()) as {
    id: string;
    reimbursementStatus: ReimbursementStatus;
  };
  const existing = await prisma.budgetTransaction.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: 'Kayıt bulunamadı.' }, { status: 404 });
  if (!user.role.canSwitchTeams && existing.teamId !== user.teamId) {
    return NextResponse.json({ error: 'Diğer takımın bütçesini değiştiremezsiniz.' }, { status: 403 });
  }

  const updated = await prisma.budgetTransaction.update({
    where: { id },
    data: { reimbursementStatus, approvedById: user.id },
  });
  return NextResponse.json({ transaction: updated });
}
