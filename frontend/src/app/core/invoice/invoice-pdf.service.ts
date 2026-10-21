import { Injectable } from '@angular/core';
import { formatRupiah } from '../../shared/util/format';
import { monthLabel } from '../../shared/util/months';
import { SCHOOL_NAME, loadSchoolLogoPng } from '../pdf/document-branding';
import { InvoiceData, InvoiceFile } from './invoice.model';
import { formatInvoiceDate, invoiceFileName } from './invoice.util';

type Rgb = [number, number, number];

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 18;
const RIGHT = PAGE_WIDTH - MARGIN;
const CONTENT_WIDTH = RIGHT - MARGIN;
const CONTENT_BOTTOM = PAGE_HEIGHT - 30;

const INK: Rgb = [15, 23, 42];
const MUTED: Rgb = [100, 116, 139];
const LINE: Rgb = [226, 232, 240];
const SOFT: Rgb = [248, 250, 252];
const GREEN: Rgb = [4, 120, 87];
const GREEN_SOFT: Rgb = [236, 253, 245];
const AMBER: Rgb = [180, 83, 9];
const AMBER_SOFT: Rgb = [255, 251, 235];

const LOGO_ALIAS = 'school-logo';

@Injectable({ providedIn: 'root' })
export class InvoicePdfService {
  async buildPdf(data: InvoiceData): Promise<InvoiceFile> {
    const { jsPDF } = await import('jspdf');
    const logo = await loadSchoolLogoPng();
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });

    const font = (
      family: 'helvetica' | 'times',
      style: 'normal' | 'bold',
      size: number,
      color: Rgb,
    ): void => {
      doc.setFont(family, style);
      doc.setFontSize(size);
      doc.setTextColor(color[0], color[1], color[2]);
    };

    const rule = (atY: number, color: Rgb = LINE, width = 0.25): void => {
      doc.setDrawColor(color[0], color[1], color[2]);
      doc.setLineWidth(width);
      doc.line(MARGIN, atY, RIGHT, atY);
    };

    const ensureSpace = (atY: number, needed: number): number => {
      if (atY + needed <= CONTENT_BOTTOM) {
        return atY;
      }
      doc.addPage();
      return MARGIN + 4;
    };

    const headerTop = 18;
    const markWidth = 16;

    if (logo) {
      const ratio = logo.width / logo.height;
      const logoWidth = ratio >= 1 ? markWidth : markWidth * ratio;
      const logoHeight = ratio >= 1 ? markWidth / ratio : markWidth;
      try {
        doc.addImage(logo.dataUrl, 'PNG', MARGIN, headerTop - 2, logoWidth, logoHeight, LOGO_ALIAS);
      } catch {}
    }

    const identityX = logo ? MARGIN + markWidth + 6 : MARGIN;
    font('helvetica', 'bold', 11.5, INK);
    doc.text(SCHOOL_NAME, identityX, headerTop + 3);
    font('helvetica', 'normal', 8, MUTED);
    doc.text('Sistem Administrasi Pembayaran SPP', identityX, headerTop + 7.6);

    font('times', 'normal', 32, INK);
    doc.text('INVOICE', RIGHT, headerTop + 6, { align: 'right' });
    font('helvetica', 'normal', 8.5, MUTED);
    doc.text(`Nomor Tagihan ${data.invoiceNumber}`, RIGHT, headerTop + 11.5, {
      align: 'right',
    });

    let y = headerTop + 18;
    rule(y, INK, 0.5);

    const metaTop = y + 9;
    const leftWidth = 82;
    const rightX = 110;

    font('helvetica', 'bold', 7.5, MUTED);
    doc.text('DITAGIHKAN KEPADA', MARGIN, metaTop);

    const studentName = data.studentName ?? '-';
    font('helvetica', 'bold', 11, INK);
    const nameLines = doc.splitTextToSize(studentName, leftWidth) as string[];
    doc.text(nameLines, MARGIN, metaTop + 6);
    let leftY = metaTop + 6 + nameLines.length * 5;

    font('helvetica', 'normal', 9, MUTED);
    if (data.studentNisn) {
      doc.text(`NISN ${data.studentNisn}`, MARGIN, leftY + 1.5);
      leftY += 4.4;
    }
    if (data.studentClass) {
      doc.text(data.studentClass, MARGIN, leftY + 1.5);
      leftY += 4.4;
    }

    const metaRow = (label: string, value: string, atY: number): number => {
      font('helvetica', 'normal', 8.5, MUTED);
      doc.text(label, rightX, atY);
      font('helvetica', 'bold', 9.5, INK);
      doc.text(value, RIGHT, atY, { align: 'right' });
      return atY + 6;
    };

    let rightY = metaTop + 1;
    rightY = metaRow('Tanggal Terbit', formatInvoiceDate(data.issuedAt) || '-', rightY);
    rightY = metaRow('Jatuh Tempo', formatInvoiceDate(data.dueDate) || '-', rightY);

    const status =
      data.status === 'LUNAS'
        ? { label: 'LUNAS', fg: GREEN, bg: GREEN_SOFT }
        : { label: 'BELUM LUNAS', fg: AMBER, bg: AMBER_SOFT };

    font('helvetica', 'normal', 8.5, MUTED);
    doc.text('Status', rightX, rightY);
    const pillWidth = 32;
    const pillHeight = 6.6;
    doc.setFillColor(status.bg[0], status.bg[1], status.bg[2]);
    doc.roundedRect(RIGHT - pillWidth, rightY - 4.1, pillWidth, pillHeight, 2, 2, 'F');
    font('helvetica', 'bold', 7.5, status.fg);
    doc.text(status.label, RIGHT - pillWidth / 2, rightY + 0.8, {
      align: 'center',
    });
    rightY += 6;

    y = Math.max(leftY, rightY) + 10;
    y = ensureSpace(y, 48);

    font('helvetica', 'bold', 7.5, MUTED);
    doc.text('RINCIAN TAGIHAN', MARGIN, y);
    y += 3;
    rule(y);
    y += 6;

    font('helvetica', 'bold', 7.5, MUTED);
    doc.text('DESKRIPSI', MARGIN, y);
    doc.text('PERIODE', 112, y);
    doc.text('NOMINAL', RIGHT, y, { align: 'right' });
    y += 2.5;
    rule(y);
    y += 7;

    const period = `${monthLabel(data.periodMonth)} ${data.periodYear}`;
    const description =
      data.description?.trim() || `SPP ${monthLabel(data.periodMonth)} ${data.periodYear}`;
    font('helvetica', 'normal', 10, INK);
    const descriptionLines = doc.splitTextToSize(description, 84) as string[];
    const detailParts = [
      data.academicYear ? `Tahun ajaran ${data.academicYear}` : null,
      data.semester ? `Semester ${data.semester}` : null,
    ].filter((part): part is string => Boolean(part));
    const detail = detailParts.join(' - ');

    const rowTop = y;
    font('helvetica', 'normal', 10, INK);
    doc.text(descriptionLines, MARGIN, rowTop);
    if (detail) {
      font('helvetica', 'normal', 8, MUTED);
      doc.text(detail, MARGIN, rowTop + descriptionLines.length * 4.8 + 2);
    }
    font('helvetica', 'normal', 9.5, INK);
    doc.text(period, 112, rowTop);
    font('helvetica', 'bold', 10, INK);
    doc.text(formatRupiah(data.amount), RIGHT, rowTop, { align: 'right' });

    const rowHeight = Math.max(descriptionLines.length * 4.8 + (detail ? 5 : 0), 6);
    y = rowTop + rowHeight + 4;
    rule(y);
    y += 8;

    font('helvetica', 'bold', 7.5, MUTED);
    doc.text('TOTAL TAGIHAN', 118, y);
    font('helvetica', 'bold', 16, INK);
    doc.text(formatRupiah(data.amount), RIGHT, y + 0.5, { align: 'right' });

    y += 16;
    y = ensureSpace(y, 48);

    font('helvetica', 'bold', 7.5, MUTED);
    doc.text('INFORMASI PEMBAYARAN', MARGIN, y);
    y += 3;
    rule(y);
    y += 6;

    const paymentLines =
      data.status === 'LUNAS'
        ? [
            'Tagihan ini telah dibayar.',
            'Bukti pembayaran diterbitkan terpisah sebagai struk pembayaran.',
          ]
        : [
            'Pembayaran SPP dilakukan melalui QRIS pada portal siswa.',
            data.dueDate
              ? `Mohon selesaikan pembayaran sebelum ${formatInvoiceDate(data.dueDate)}.`
              : 'Mohon selesaikan pembayaran sesuai ketentuan sekolah.',
          ];
    const note = 'Dokumen ini adalah tagihan, bukan bukti pembayaran yang sah.';

    const boxPadding = 7;
    const textWidth = CONTENT_WIDTH - boxPadding * 2;
    font('helvetica', 'normal', 9.5, INK);
    const bodyLines = paymentLines.flatMap(
      (line) => doc.splitTextToSize(line, textWidth) as string[],
    );
    font('helvetica', 'normal', 8, MUTED);
    const noteLines = doc.splitTextToSize(note, textWidth) as string[];
    const boxHeight = boxPadding * 2 + bodyLines.length * 4.8 + 3 + noteLines.length * 4.4;

    if (y + boxHeight > CONTENT_BOTTOM) {
      doc.addPage();
      y = MARGIN + 4;
    }

    doc.setFillColor(SOFT[0], SOFT[1], SOFT[2]);
    doc.roundedRect(MARGIN, y, CONTENT_WIDTH, boxHeight, 2, 2, 'F');

    font('helvetica', 'normal', 9.5, INK);
    doc.text(bodyLines, MARGIN + boxPadding, y + boxPadding + 3);
    font('helvetica', 'normal', 8, MUTED);
    doc.text(noteLines, MARGIN + boxPadding, y + boxPadding + 3 + bodyLines.length * 4.8 + 3);

    const pageCount = doc.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
      doc.setPage(page);
      const footerY = PAGE_HEIGHT - 16;
      rule(footerY - 4);
      font('helvetica', 'normal', 7.5, MUTED);
      doc.text('Sistem Administrasi Pembayaran SPP QRIS', MARGIN, footerY);
      const printedAt = formatInvoiceDate(data.generatedAt);
      if (printedAt) {
        doc.text(`Dicetak ${printedAt}`, RIGHT, footerY, { align: 'right' });
      }
      if (pageCount > 1) {
        doc.text(`${page} / ${pageCount}`, PAGE_WIDTH / 2, footerY, {
          align: 'center',
        });
      }
    }

    return {
      blob: doc.output('blob'),
      fileName: invoiceFileName(data),
    };
  }
}
