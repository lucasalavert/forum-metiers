// 1. Responsabilité : Modale de paramétrage rapide et téléchargement des planches PDF de QR codes élèves
// 2. Dépendances clés : react, lucide-react, src/components/ui/Modal, src/utils/qrPdfExport, src/hooks/useEventConfig
// 3. Mots-clés métier : qr_pdf_modal, coupon_instructions, wifi_notice, pdf_export

import React, { useState, useEffect } from 'react';
import { QrCode, RotateCcw, Save } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { EventConfig } from '@/types/api';
import { StudentItem } from '@/types/domain';
import { useUpdateEventConfig } from '@/hooks/useEventConfig';
import {
  COUPONS_PER_PAGE,
  DEFAULT_QR_COUPON_INSTRUCTIONS,
  exportStudentsQrPdf,
  groupStudentsByClassForPdf,
} from '@/utils/qrPdfExport';

export interface QrPdfExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: StudentItem[];
  config?: EventConfig;
  classFilter: string;
}

export const QrPdfExportModal: React.FC<QrPdfExportModalProps> = ({
  isOpen,
  onClose,
  students,
  config,
  classFilter,
}) => {
  const updateConfigMutation = useUpdateEventConfig();
  const [instructions, setInstructions] = useState('');
  const [saveAsDefault, setSaveAsDefault] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const savedValue = (config?.qr_coupon_instructions || '').trim();
  const initialText = savedValue || DEFAULT_QR_COUPON_INSTRUCTIONS;

  useEffect(() => {
    if (isOpen) {
      setInstructions(initialText);
      setSaveAsDefault(true);
    }
  }, [isOpen, initialText]);

  const groups = groupStudentsByClassForPdf(students);
  const totalPages = groups.reduce((sum, g) => sum + Math.ceil(g.students.length / COUPONS_PER_PAGE), 0);
  const sampleStudent = students[0];
  const isModified = instructions.trim() !== savedValue && instructions.trim() !== DEFAULT_QR_COUPON_INSTRUCTIONS;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (students.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      const cleaned = instructions.trim();
      const valueToSave = cleaned === DEFAULT_QR_COUPON_INSTRUCTIONS ? '' : cleaned;
      if (saveAsDefault && valueToSave !== savedValue) {
        await updateConfigMutation.mutateAsync({ qr_coupon_instructions: valueToSave });
      }
      const suffix = classFilter !== 'ALL' ? `_${classFilter.replace(/\s+/g, '_')}` : '';
      await exportStudentsQrPdf(students, {
        schoolName: config?.school_name,
        eventTitle: config?.event_title,
        couponInstructions: cleaned || DEFAULT_QR_COUPON_INSTRUCTIONS,
        primaryColor: config?.theme_primary_color,
        accentColor: config?.theme_accent_color,
        filename: `qrcodes_eleves${suffix}.pdf`,
      });
      onClose();
    } catch {
      alert('Impossible de générer le PDF des QR codes.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Exporter les planches PDF de QR codes" maxWidth="lg">
      <form onSubmit={handleGenerate} className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#F3F1F0]/70 border border-gray-200">
          <div>
            <span className="font-bold text-[#272154]">{students.length} élève(s)</span>{' '}
            <span className="text-gray-600">
              réparti(s) sur <b>{groups.length} classe(s)</b> ({totalPages} page{totalPages > 1 ? 's' : ''} A4 — 8 coupons/page)
            </span>
          </div>
          <span className="text-[11px] font-semibold text-[#312783]">Saut de page par classe</span>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="qr-coupon-instructions" className="font-semibold text-[#272154]">
              Texte affiché sur chaque coupon (consignes élève, Wi-Fi...)
            </label>
            <button
              type="button"
              onClick={() => setInstructions(DEFAULT_QR_COUPON_INSTRUCTIONS)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#312783] hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Texte par défaut</span>
            </button>
          </div>
          <textarea
            id="qr-coupon-instructions"
            rows={3}
            maxLength={220}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Ex : Connectez-vous au Wi-Fi du lycée puis scannez ce QR code pour saisir vos vœux :"
            className="w-full p-2.5 rounded-xl border border-gray-300 text-xs text-[#272154] focus:outline-none focus:ring-2 focus:ring-[#312783]"
          />
          <div className="flex items-center justify-between mt-1.5 text-[11px] text-gray-500">
            <label className="flex items-center gap-2 cursor-pointer select-none text-[#272154] font-medium">
              <input
                type="checkbox"
                checked={saveAsDefault}
                onChange={(e) => setSaveAsDefault(e.target.checked)}
                className="rounded text-[#312783] focus:ring-[#312783]"
              />
              <span className="flex items-center gap-1">
                <Save className="w-3 h-3 text-gray-400" />
                Mémoriser ce texte pour les prochains exports
              </span>
            </label>
            <span>{instructions.length}/220</span>
          </div>
        </div>

        {/* Mini aperçu fidèle du coupon */}
        <div className="p-3 rounded-xl bg-gray-50 border border-dashed border-gray-300 space-y-2">
          <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
            Aperçu du coupon {isModified ? '(modifié)' : ''}
          </div>
          <div className="bg-white border border-dashed border-gray-300 rounded-lg overflow-hidden max-w-sm shadow-2xs">
            <div className="bg-gray-100 px-2.5 py-1 flex items-center justify-between text-[10px] font-bold">
              <span className="text-[#272154] truncate">{config?.event_title || 'Forum des Métiers'}</span>
              <span className="text-[#EB5E57]">
                {sampleStudent ? `${sampleStudent.class_name} (${sampleStudent.level})` : '2nde 1 (2NDE)'}
              </span>
            </div>
            <div className="p-2.5 flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="font-bold text-xs text-[#272154] truncate">
                  {sampleStudent ? `${sampleStudent.last_name} ${sampleStudent.first_name}` : 'MARTIN Alice'}
                </div>
                <p className="text-[10px] text-gray-600 leading-snug break-words">
                  {instructions.trim() || DEFAULT_QR_COUPON_INSTRUCTIONS}
                </p>
              </div>
              <div className="w-12 h-12 rounded border border-gray-200 bg-gray-50 flex items-center justify-center shrink-0">
                <QrCode className="w-8 h-8 text-[#272154]" />
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t">
          <Button type="button" variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" variant="primary" isLoading={isExporting || updateConfigMutation.isPending}>
            <QrCode className="w-4 h-4" />
            <span>Télécharger le PDF ({students.length})</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
};
