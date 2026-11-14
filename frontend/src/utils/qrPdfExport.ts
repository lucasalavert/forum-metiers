// 1. Responsabilité : Génération de planches PDF A4 découpables des QR codes élèves regroupées par classe
// 2. Dépendances clés : jspdf, qrcode, src/types/domain, src/utils/clipboard
// 3. Mots-clés métier : qr_pdf_export, printable_coupons, class_grouping, page_breaks, student_links

import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { StudentItem } from '@/types/domain';
import { getSavedLanHost, getStudentShareableUrl, isLocalhostEnvironment } from '@/utils/clipboard';

export interface QrPdfExportOptions {
  schoolName?: string;
  eventTitle?: string;
  couponInstructions?: string;
  primaryColor?: string;
  accentColor?: string;
  filename?: string;
}

export interface ClassStudentsGroup {
  className: string;
  students: StudentItem[];
}

export const COUPONS_PER_PAGE = 8; // 2 colonnes x 4 lignes sur A4 portrait
export const DEFAULT_QR_COUPON_INSTRUCTIONS =
  'Scannez ce QR code avec votre téléphone pour saisir vos vœux et consulter votre planning :';

export function toPdfSafeText(input: string): string {
  return (input || '')
    .replace(/[•·]/g, '-')
    .replace(/[—–]/g, '-')
    .replace(/[’‘]/g, "'")
    .replace(/[«»“”]/g, '"')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE');
}

export function resolveStudentQrUrl(token: string): string {
  if (isLocalhostEnvironment()) {
    const lanHost = getSavedLanHost().trim().replace(/^https?:\/\//, '');
    if (lanHost) {
      const proto = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'https:' : 'http:';
      return `${proto}//${lanHost}/v/${token}`;
    }
  }
  return getStudentShareableUrl(token);
}

export function groupStudentsByClassForPdf(students: StudentItem[]): ClassStudentsGroup[] {
  const map = new Map<string, StudentItem[]>();
  students.forEach((st) => {
    const key = st.class_name || 'Sans classe';
    const arr = map.get(key) || [];
    arr.push(st);
    map.set(key, arr);
  });

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'fr'))
    .map(([className, list]) => ({
      className,
      students: [...list].sort(
        (a, b) => a.last_name.localeCompare(b.last_name, 'fr') || a.first_name.localeCompare(b.first_name, 'fr')
      ),
    }));
}

function hexToRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function drawVectorQrCode(
  doc: jsPDF,
  value: string,
  x: number,
  y: number,
  sizeMm: number,
  colorRgb: [number, number, number]
): void {
  const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
  const modulesCount = qr.modules.size;
  const cell = sizeMm / (modulesCount + 2);

  doc.setFillColor(255, 255, 255);
  doc.rect(x, y, sizeMm, sizeMm, 'F');

  doc.setFillColor(...colorRgb);
  for (let row = 0; row < modulesCount; row++) {
    for (let col = 0; col < modulesCount; col++) {
      if (qr.modules.get(row, col)) {
        doc.rect(
          x + (col + 1) * cell,
          y + (row + 1) * cell,
          cell + 0.02,
          cell + 0.02,
          'F'
        );
      }
    }
  }
}

export async function buildStudentsQrPdfDocument(
  students: StudentItem[],
  options: QrPdfExportOptions = {}
): Promise<jsPDF> {
  if (students.length === 0) {
    throw new Error('Aucun élève à exporter en PDF.');
  }

  const schoolName = toPdfSafeText(options.schoolName || 'Établissement');
  const eventTitle = toPdfSafeText(options.eventTitle || "Forum des Métiers & de l'Orientation");
  const couponText = toPdfSafeText(options.couponInstructions?.trim() || DEFAULT_QR_COUPON_INSTRUCTIONS);
  const primaryHex = /^#[0-9a-fA-F]{6}$/.test(options.primaryColor || '') ? (options.primaryColor as string) : '#272154';
  const primaryRgb = hexToRgb(primaryHex, [39, 33, 84]);
  const accentRgb = hexToRgb(options.accentColor || '#EB5E57', [235, 94, 87]);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const groups = groupStudentsByClassForPdf(students);

  // Dimensions A4 : 210 x 297 mm -> 2 colonnes x 4 lignes = 8 coupons / page
  const marginX = 10;
  const headerBottomY = 23;
  const colGap = 6;
  const rowGap = 4;
  const cardW = 92;
  const cardH = 62;

  let isFirstPage = true;

  for (const group of groups) {
    const totalClassPages = Math.ceil(group.students.length / COUPONS_PER_PAGE);

    for (let pageIdx = 0; pageIdx < totalClassPages; pageIdx++) {
      if (!isFirstPage) {
        doc.addPage();
      }
      isFirstPage = false;

      // En-tête de page classe
      doc.setFillColor(...primaryRgb);
      doc.rect(marginX, 8, 190, 11, 'F');
      doc.setFillColor(...accentRgb);
      doc.rect(marginX, 18.5, 190, 1.2, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(toPdfSafeText(`Classe : ${group.className} (${group.students.length} élèves)`), marginX + 3, 14.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      const headerRight = `${schoolName} - Page ${pageIdx + 1}/${totalClassPages}`;
      doc.text(headerRight.slice(0, 65), marginX + 187, 14.8, { align: 'right' });

      const slice = group.students.slice(pageIdx * COUPONS_PER_PAGE, (pageIdx + 1) * COUPONS_PER_PAGE);

      for (let i = 0; i < slice.length; i++) {
        const st = slice[i];
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = marginX + col * (cardW + colGap);
        const y = headerBottomY + row * (cardH + rowGap);

        // Bordure de découpe en pointillés
        doc.setDrawColor(190, 198, 210);
        doc.setLineWidth(0.3);
        doc.setLineDashPattern([1.8, 1.8], 0);
        doc.roundedRect(x, y, cardW, cardH, 2, 2, 'S');
        doc.setLineDashPattern([], 0);

        // Bandeau supérieur du coupon
        doc.setFillColor(244, 245, 248);
        doc.rect(x + 0.5, y + 0.5, cardW - 1, 7.5, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(...primaryRgb);
        doc.text(toPdfSafeText(eventTitle).slice(0, 38), x + 3, y + 5.2);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(...accentRgb);
        doc.text(toPdfSafeText(`${st.class_name} (${st.level})`), x + cardW - 3, y + 5.2, { align: 'right' });

        // QR code vectoriel à droite (netteté parfaite & fichier PDF ultra-léger)
        const studentUrl = resolveStudentQrUrl(st.token);
        const qrSize = 29;
        const qrX = x + cardW - qrSize - 3;
        const qrY = y + 11;
        drawVectorQrCode(doc, studentUrl, qrX, qrY, qrSize, primaryRgb);

        // Informations élève à gauche
        const textMaxW = cardW - qrSize - 9;
        doc.setTextColor(...primaryRgb);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        const fullName = toPdfSafeText(`${st.last_name} ${st.first_name}`);
        const nameLines = doc.splitTextToSize(fullName, textMaxW);
        doc.text(nameLines.slice(0, 2), x + 3, y + 14.5);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(75, 85, 99);
        const descY = y + 14.5 + Math.min(2, nameLines.length) * 4.5 + 1.5;
        const helpLines = doc.splitTextToSize(couponText, textMaxW);
        doc.text(helpLines.slice(0, 5), x + 3, descY);

        // Pied du coupon : lien direct lisible
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x + 2.5, y + cardH - 13, cardW - 5, 10.5, 1, 1, 'FD');

        doc.setFont('courier', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(51, 65, 85);
        const urlLines = doc.splitTextToSize(studentUrl, cardW - 9);
        doc.text(urlLines.slice(0, 2), x + 4.5, y + cardH - 8.5);
      }

      // Pied de page avec repère découpe
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      doc.text(
        'Coupons individuels à découper et distribuer aux élèves (accès personnel sans mot de passe)',
        marginX,
        291
      );
    }
  }

  return doc;
}

export async function exportStudentsQrPdf(
  students: StudentItem[],
  options: QrPdfExportOptions = {}
): Promise<void> {
  const doc = await buildStudentsQrPdfDocument(students, options);
  const filename = options.filename || 'qrcodes_eleves_forum.pdf';
  doc.save(filename);
}
