// 1. Responsabilité : Modale d'importation de fichiers CSV (Élèves ou Formations)
// 2. Dépendances clés : react, src/components/ui/Modal, src/components/ui/Button, src/lib/utils/csv
// 3. Mots-clés métier : csv_import, file_upload, template_download, validation_errors

import React, { useState } from 'react';
import { Upload, Download, AlertCircle, CheckCircle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { downloadCSV } from '@/lib/utils/csv';

export interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'formations' | 'students' | 'wishes' | null;
  onImport: (file: File) => Promise<{ success: boolean; imported_count: number; updated_count: number; errors: string[] }>;
  isLoading: boolean;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  type,
  onImport,
  isLoading,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<{
    success: boolean;
    imported: number;
    updated: number;
    errors: string[];
  } | null>(null);

  const title =
    type === 'formations'
      ? 'Importer les formations (CSV)'
      : type === 'wishes'
      ? 'Importer les vœux élèves (CSV)'
      : 'Importer la liste des élèves (CSV)';

  const handleDownloadTemplate = () => {
    if (type === 'formations') {
      const rows = [
        ['code', 'name', 'domain', 'speaker', 'room', 'levels', 'capacity', 'active_rotations', 'is_specialty', 'description'],
        ['FOR-01', 'Études de Santé (PASS/L.AS)', 'Santé & Paramédical', 'Faculté de Médecine', 'Amphi A', '2NDE,1ERE,TERM', '20', '1,2,3,4', 'false', 'Présentation des filières médicales'],
        ['SPE-01', 'Spécialité Mathématiques (2nde)', 'Spécialités de 1ère', 'Prof. de Mathématiques', 'Salle B201', '2NDE', '25', '1,2', 'true', 'Présentation de la spécialité Mathématiques sur les 2 premiers créneaux'],
      ];
      downloadCSV('modele_formations_forum.csv', rows);
    } else if (type === 'wishes') {
      const rows = [
        ['email', 'nom', 'prenom', 'classe', 'wish_1', 'wish_2', 'wish_3', 'wish_4', 'wish_5', 'wish_6', 'spec_1', 'spec_2', 'spec_3', 'spec_4'],
        ['jean.dupont@etablissement.fr', 'DUPONT', 'Jean', '1ère 1', 'FOR-01', 'FOR-02', 'FOR-07', 'FOR-14', 'FOR-18', 'FOR-25', '', '', '', ''],
        ['alice.martin@etablissement.fr', 'MARTIN', 'Alice', '2nde 2', 'FOR-01', 'FOR-04', 'FOR-14', 'FOR-28', '', '', 'SPE-01', 'SPE-02', 'SPE-03', 'SPE-04'],
      ];
      downloadCSV('modele_voeux_forum.csv', rows);
    } else {
      const rows = [
        ['nom', 'prenom', 'classe', 'niveau', 'email'],
        ['DUPONT', 'Jean', '1ère 1', '1ERE', 'jean.dupont@etablissement.fr'],
        ['MARTIN', 'Alice', '2nde 2', '2NDE', 'alice.martin@etablissement.fr'],
      ];
      downloadCSV('modele_eleves_forum.csv', rows);
    }
  };

  const handleClose = () => {
    setImportResult(null);
    setSelectedFile(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;

    try {
      const res = await onImport(selectedFile);
      const hasErrors = res.errors.length > 0;
      setImportResult({
        success: res.success && !hasErrors,
        imported: res.imported_count,
        updated: res.updated_count,
        errors: res.errors,
      });
      if (!hasErrors) {
        setTimeout(() => {
          handleClose();
        }, 1500);
      }
    } catch (err: unknown) {
      const apiMsg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Impossible d'importer ce fichier CSV. Vérifiez le format du fichier.";
      setImportResult({
        success: false,
        imported: 0,
        updated: 0,
        errors: [apiMsg],
      });
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={title} maxWidth="md">
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-200">
          <div>
            <div className="font-semibold text-gray-800">Modèle de fichier recommandé</div>
            <p className="text-[11px] text-gray-500">
              {type === 'students'
                ? 'Téléchargez le modèle standard (colonne email et niveau facultatifs)'
                : 'Téléchargez le format standard avec en-têtes'}
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={handleDownloadTemplate}>
            <Download className="w-3.5 h-3.5" />
            <span>Télécharger modèle</span>
          </Button>
        </div>

        <div className="border-2 border-dashed border-gray-300 hover:border-[#312783] rounded-2xl p-6 text-center cursor-pointer transition-colors bg-white">
          <input
            type="file"
            accept=".csv,text/csv"
            id="csv-file-input"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                setSelectedFile(e.target.files[0]);
                setImportResult(null);
              }
            }}
            className="hidden"
          />
          <label htmlFor="csv-file-input" className="cursor-pointer block">
            <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
            <span className="font-semibold text-sm text-[#272154] block">
              {selectedFile ? selectedFile.name : 'Sélectionner un fichier CSV'}
            </span>
            <span className="text-[11px] text-gray-400 block mt-1">
              Encodage UTF-8 ou Excel (ANSI), séparateur point-virgule (;), virgule (,) ou tabulation
            </span>
          </label>
        </div>

        {importResult && (
          <div
            className={`p-3 rounded-xl border text-xs ${
              importResult.errors.length === 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {importResult.errors.length === 0 ? (
                <>
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  <span>Importation réussie ({importResult.imported} créés, {importResult.updated} mis à jour)</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-rose-600" />
                  <span>
                    {importResult.imported > 0 || importResult.updated > 0
                      ? `Importation partielle (${importResult.imported} créés, ${importResult.updated} mis à jour, ${importResult.errors.length} erreur(s)) :`
                      : "Erreurs lors de l'importation :"}
                  </span>
                </>
              )}
            </div>
            {importResult.errors.length > 0 && (
              <ul className="mt-2 list-disc list-inside space-y-0.5 text-[11px] text-rose-700">
                {importResult.errors.slice(0, 10).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
                {importResult.errors.length > 10 && (
                  <li className="font-medium list-none pt-0.5">
                    … et {importResult.errors.length - 10} autre(s) ligne(s) en erreur.
                  </li>
                )}
              </ul>
            )}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-3 border-t">
          <Button type="button" variant="outline" onClick={handleClose}>
            Annuler
          </Button>
          <Button type="submit" variant="primary" disabled={!selectedFile} isLoading={isLoading}>
            Lancer l'importation
          </Button>
        </div>
      </form>
    </Modal>
  );
};
