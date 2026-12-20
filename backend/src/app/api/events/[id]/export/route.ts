import { NextRequest, NextResponse } from 'next/server';
import { PermissionKey } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { buildEventExcelBuffer, buildEventPdfBuffer, RsvpExportRow } from '@/lib/export';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireAuth(req, { permission: PermissionKey.CREATE_EVENT });
  if (error || !user) return error!;

  const format = (req.nextUrl.searchParams.get('format') || 'xlsx').toLowerCase();
  const event = await prisma.event.findUnique({
    where: { id: params.id },
    include: {
      rsvps: {
        where: { status: 'GOING' },
        orderBy: { respondedAt: 'asc' },
        include: {
          user: {
            include: { team: { select: { name: true } } },
          },
        },
      },
    },
  });

  if (!event) {
    return NextResponse.json({ error: 'Etkinlik bulunamadı.' }, { status: 404 });
  }

  const rows: RsvpExportRow[] = event.rsvps.map((r, i) => ({
    sira: i + 1,
    adSoyad: r.user.fullName,
    ogrenciNo: r.user.studentNo || '-',
    bolum: r.user.department || '-',
    telefon: r.user.phone || '-',
    takim: r.user.team?.name || 'Yönetim',
    durum: 'Katılıyor',
    not: r.note || '',
  }));

  if (format === 'pdf') {
    const pdfBuffer = await buildEventPdfBuffer(
      event.title,
      event.startDate.toISOString().slice(0, 10),
      event.location || 'Belirtilmedi',
      rows
    );
    return new NextResponse(new Uint8Array(pdfBuffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="etkinlik-${event.id}.pdf"`,
      },
    });
  }

  const xlsxBuffer = buildEventExcelBuffer(event.title, rows);
  return new NextResponse(new Uint8Array(xlsxBuffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="etkinlik-${event.id}.xlsx"`,
    },
  });
}
