// 1. Responsabilité : Barre mobile fixe d'avancement et de validation des vœux sur le portail élève
// 2. Dépendances clés : react, react-dom, lucide-react
// 3. Mots-clés métier : portal_mobile_bar, wish_progress, quick_submit

import React from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2 } from 'lucide-react';

export interface PortalMobileBarProps {
  hasDualSpecialty: boolean;
  specCount: number;
  reqSpecCount: number;
  regCount: number;
  reqRegCount: number;
  isAllComplete: boolean;
  isSavedSuccess: boolean;
  isSubmitting: boolean;
  onScrollToWishes: () => void;
  onSubmit: () => void;
}

export const PortalMobileBar: React.FC<PortalMobileBarProps> = ({
  hasDualSpecialty,
  specCount,
  reqSpecCount,
  regCount,
  reqRegCount,
  isAllComplete,
  isSavedSuccess,
  isSubmitting,
  onScrollToWishes,
  onSubmit,
}) => {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <aside
      aria-label="Actions rapides pour mobile"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200 px-4 py-3 shadow-lg flex items-center justify-between gap-2"
    >
      <div className="flex items-center gap-2">
        <span
          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
            isAllComplete
              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
              : 'bg-[#312783]/10 text-[#312783]'
          }`}
        >
          {hasDualSpecialty ? `${specCount}/${reqSpecCount} Spé • ${regCount}/${reqRegCount}` : `${regCount} / ${reqRegCount} vœux`}
        </span>
        {isSavedSuccess && (
          <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Enregistré
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onScrollToWishes}
          className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700"
        >
          Voir ma liste
        </button>
        {isAllComplete && (
          <button
            type="button"
            onClick={onSubmit}
            disabled={isSubmitting}
            className="px-3.5 py-1.5 rounded-lg bg-[#EB5E57] text-white text-xs font-bold"
          >
            {isSubmitting ? 'Envoi...' : 'Valider'}
          </button>
        )}
      </div>
    </aside>,
    document.body
  );
};
