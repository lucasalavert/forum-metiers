// 1. Responsabilité : Tests unitaires de l'export PDF A4 vectoriel des QR codes élèves regroupés par classe
// 2. Dépendances clés : vitest, src/utils/qrPdfExport, src/types/domain
// 3. Mots-clés métier : qr_pdf_test, vector_qrcode, class_grouping, page_breaks, jspdf, coupons

import { describe, it, expect } from 'vitest';
import {
  buildStudentsQrPdfDocument,
  COUPONS_PER_PAGE,
  groupStudentsByClassForPdf,
  toPdfSafeText,
} from '@/utils/qrPdfExport';
import { StudentItem } from '@/types/domain';

const makeStudent = (id: number, className: string, last: string, first: string): StudentItem => ({
  id,
  token: `sp-token-${id}`,
  first_name: first,
  last_name: last,
  class_name: className,
  level: className.startsWith('2') ? '2NDE' : '1ERE',
  wishes_count: 0,
  assignments: [],
});

describe('qrPdfExport', () => {
  it('normalizes unsupported PDF WinAnsi glyphs cleanly', () => {
    expect(toPdfSafeText('Saisir vos vœux • Lycée — Test')).toBe('Saisir vos voeux - Lycée - Test');
  });

  it('groups and sorts students alphabetically by class and last name', () => {
    const students = [
      makeStudent(1, '2nde 2', 'ZOLA', 'Émile'),
      makeStudent(2, '1ère 1', 'MARTIN', 'Alice'),
      makeStudent(3, '2nde 2', 'AUBERT', 'Lucas'),
    ];
    const groups = groupStudentsByClassForPdf(students);
    expect(groups.map((g) => g.className)).toEqual(['1ère 1', '2nde 2']);
    expect(groups[1].students.map((s) => s.last_name)).toEqual(['AUBERT', 'ZOLA']);
  });

  it('creates lightweight vector PDF with class page breaks and 8 coupons per page', async () => {
    // Classe A : 9 élèves -> 2 pages ; Classe B : 2 élèves -> 1 page => Total 3 pages
    const classA = Array.from({ length: COUPONS_PER_PAGE + 1 }, (_, i) =>
      makeStudent(i + 1, '2nde 1', `NOM${String(i + 1).padStart(2, '0')}`, 'Eleve')
    );
    const classB = [makeStudent(20, 'Term A', 'DUPONT', 'Claire'), makeStudent(21, 'Term A', 'DURAND', 'Paul')];

    const doc = await buildStudentsQrPdfDocument([...classA, ...classB], {
      schoolName: 'Lycée Test',
      eventTitle: 'Forum des Métiers',
      couponInstructions: 'Connectez-vous au Wi-Fi du lycée puis scannez ce QR code :',
      primaryColor: '#272154',
      accentColor: '#EB5E57',
    });

    expect(doc.getNumberOfPages()).toBe(3);
    const pdfBytes = doc.output('arraybuffer');
    expect(pdfBytes.byteLength).toBeGreaterThan(1000);
    expect(pdfBytes.byteLength).toBeLessThan(150_000);
  });
});
