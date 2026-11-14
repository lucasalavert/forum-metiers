// 1. Responsabilité : Barre de configuration des créneaux Spécialités pour les classes de Seconde
// 2. Dépendances clés : react, src/types/domain.ts, src/components/ui/Card, src/hooks/useEventConfig
// 3. Mots-clés métier : specialty_rotations, seconde_config, first_slots, class_settings

import React from 'react';
import { Info, Lock } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { ClassConfigItem } from '@/types/domain';
import { useEventConfig } from '@/hooks/useEventConfig';

export interface SecondeSpecialtiesBarProps {
  configs: ClassConfigItem[];
  onUpdateSpecialty: (className: string, specialtyRotations: string) => void;
  onApplyFirstSlotsAll?: () => void;
  isApplyingFirstSlots?: boolean;
}

export const SecondeSpecialtiesBar: React.FC<SecondeSpecialtiesBarProps> = ({
  configs,
  onUpdateSpecialty,
  onApplyFirstSlotsAll,
  isApplyingFirstSlots = false,
}) => {
  const { data: eventConfig } = useEventConfig();
  const secondeConfigs = configs.filter((c) => c.level === '2NDE');

  const rotationsCount = eventConfig?.rotations_count ?? eventConfig?.rotations?.length ?? 4;
  const specSlots = eventConfig?.seconde_specialty_slots ?? 2;

  if (secondeConfigs.length === 0 || specSlots <= 0) return null;

  const workshopsCount = Math.max(1, rotationsCount - specSlots);
  const firstSlotsValue = Array.from({ length: specSlots }, (_, i) => i + 1).join(',');
  const firstSlotsLabel = specSlots === 1 ? 'R1' : 'R1 + R2';

  const singleSlotOptions = Array.from({ length: rotationsCount }, (_, i) => i + 1).map((r) => ({
    value: String(r),
    label: r === 1 ? 'R1 (Premier créneau — Recommandé)' : `Spécialité en R${r}`,
  }));

  const pairSlotOptions: Array<{ value: string; label: string }> = [
    { value: '1,2', label: 'R1 + R2 (Premiers créneaux — Recommandé)' },
    { value: '3,4', label: 'Spécialités en R3 + R4' },
    { value: '1,3', label: 'Spécialités en R1 + R3' },
    { value: '2,4', label: 'Spécialités en R2 + R4' },
  ].filter((opt) => opt.value.split(',').every((n) => Number(n) <= rotationsCount));

  if (rotationsCount >= 5) pairSlotOptions.push({ value: '4,5', label: 'Spécialités en R4 + R5' });
  if (rotationsCount >= 6) pairSlotOptions.push({ value: '5,6', label: 'Spécialités en R5 + R6' });

  const slotOptions = specSlots === 1 ? singleSlotOptions : pairSlotOptions;
  const allAlreadyFirstSlots = secondeConfigs.every((c) => c.specialty_rotations === firstSlotsValue);

  return (
    <Card className="bg-gradient-to-r from-purple-50 to-indigo-50 border-purple-200/60 p-5">
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-xl bg-purple-600 text-white shrink-0 mt-0.5 shadow-sm">
          <Info className="w-5 h-5" />
        </div>
        <div className="flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading font-bold text-sm text-[#272154]">
              Organisation des Secondes • Présentation des Enseignements de Spécialité
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {onApplyFirstSlotsAll && (
                <button
                  type="button"
                  disabled={isApplyingFirstSlots || allAlreadyFirstSlots}
                  onClick={onApplyFirstSlotsAll}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-purple-700 hover:bg-purple-800 disabled:bg-purple-300 text-white transition-colors shadow-2xs"
                >
                  <Lock className="w-3 h-3" />
                  <span>
                    {allAlreadyFirstSlots
                      ? `Toutes sur ${firstSlotsLabel}`
                      : `Forcer ${firstSlotsLabel} sur toutes les 2ndes`}
                  </span>
                </button>
              )}
              <span className="text-xs bg-purple-200/80 text-purple-900 font-semibold px-2.5 py-1 rounded-full">
                {specSlots} créneau{specSlots > 1 ? 'x' : ''} réservé{specSlots > 1 ? 's' : ''} / classe
              </span>
            </div>
          </div>

          <p className="text-xs text-gray-600 mt-1">
            Les élèves de 2nde participent à <b>{specSlots} créneau(x) de Spécialités</b> (par défaut sur les{' '}
            <b>premiers créneaux {firstSlotsLabel}</b>) et à <b>{workshopsCount} atelier(s) métiers</b>. Ajustez par
            classe si nécessaire ou exemptez une classe (« Aucun blocage »).
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
            {secondeConfigs.map((cfg) => (
              <div
                key={cfg.class_name}
                className="bg-white p-3 rounded-xl border border-purple-100 shadow-xs flex flex-col justify-between"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-xs text-[#272154]">{cfg.class_name}</span>
                  <span className="text-[10px] text-gray-500 font-medium">{cfg.students_count} élèves</span>
                </div>
                <select
                  value={cfg.specialty_rotations}
                  onChange={(e) => onUpdateSpecialty(cfg.class_name, e.target.value)}
                  className="w-full text-xs p-1.5 rounded-lg border border-gray-300 bg-white font-medium text-[#272154] focus:ring-2 focus:ring-purple-500 focus:outline-none"
                >
                  {slotOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                  <option value="AUTO">AUTO (Premiers créneaux par défaut)</option>
                  <option value="NONE">Aucun blocage (toutes rotations libres)</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
};
