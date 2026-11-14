// 1. Responsabilité : Vue des feuilles d'émargement et appel par formation ou spécialité (R1..RN)
// 2. Dépendances clés : react, src/types/domain.ts, src/components/ui/Card, src/components/ui/Badge
// 3. Mots-clés métier : formation_attendance, emargement, active_rotations, is_specialty

import React from 'react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { FormationItem, StudentItem } from '@/types/domain';

export interface FormationAttendanceViewProps {
  formations: FormationItem[];
  currentFormation: FormationItem | null;
  students: StudentItem[];
  activeRotations: number[];
  rotationsCount: number;
  onSelectFormation: (id: number) => void;
  getRotTime: (rot: number) => string;
}

export const FormationAttendanceView: React.FC<FormationAttendanceViewProps> = ({
  formations,
  currentFormation,
  students,
  activeRotations,
  rotationsCount,
  onSelectFormation,
  getRotTime,
}) => (
  <div className="space-y-4">
    <div className="flex items-center gap-3 bg-white p-4 rounded-2xl border border-gray-200">
      <span className="text-xs font-semibold text-gray-700">Choisir une formation :</span>
      <select
        value={currentFormation?.id || ''}
        onChange={(e) => onSelectFormation(Number(e.target.value))}
        className="text-xs p-2 rounded-xl border border-gray-300 bg-white max-w-xl font-medium"
      >
        {formations.map((f) => (
          <option key={f.id} value={f.id}>
            {f.is_specialty ? '[Spé 2nde] ' : ''}[{f.code}] {f.name} — Salle : {f.room || 'Salle std'}
          </option>
        ))}
      </select>
    </div>

    {currentFormation && (
      <Card className="p-6 border border-gray-200 space-y-6">
        <div className="flex flex-wrap items-center justify-between pb-4 border-b border-gray-100 gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#312783] bg-[#312783]/10 px-2 py-0.5 rounded">
                {currentFormation.code}
              </span>
              <Badge variant="secondary">{currentFormation.domain}</Badge>
              {currentFormation.is_specialty && <Badge variant="purple">Spécialité 2nde</Badge>}
            </div>
            <h3 className="font-heading font-bold text-lg text-[#272154] mt-1">{currentFormation.name}</h3>
            <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500 mt-1">
              <span>Intervenant : <b>{currentFormation.speaker_name || 'Non renseigné'}</b></span>
              <span>Salle : <b>{currentFormation.room || 'Salle standard'}</b></span>
              <span>Capacité : <b>{currentFormation.capacity_per_rotation} élèves / créneau</b></span>
              <span>Créneaux actifs : <b>{currentFormation.active_rotations}</b></span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {activeRotations.map((rot) => {
            const openRots = (currentFormation.active_rotations || '')
              .split(',')
              .map((r) => Number(r.trim()))
              .filter((r) => r >= 1 && r <= rotationsCount);
            const isRotActive = openRots.length === 0 || openRots.includes(rot);
            const attendees = students.filter((s) =>
              s.assignments.some((a) => a.rotation === rot && a.formation_id === currentFormation.id)
            );

            return (
              <div
                key={rot}
                className={`rounded-xl p-4 border ${
                  isRotActive ? 'bg-gray-50 border-gray-200' : 'bg-gray-100/60 border-dashed border-gray-200 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-gray-200 mb-2">
                  <span className="font-bold text-xs text-[#272154]">Rotation {rot}</span>
                  <span className="text-[11px] font-mono text-gray-500">{getRotTime(rot)}</span>
                </div>
                {!isRotActive && attendees.length === 0 ? (
                  <p className="text-xs text-gray-400 italic text-center py-6">Créneau non programmé</p>
                ) : (
                  <>
                    <div className="flex justify-between text-xs font-semibold text-gray-600 mb-2">
                      <span>Présents ({attendees.length})</span>
                      <span className={attendees.length >= currentFormation.capacity_per_rotation ? 'text-rose-600' : 'text-emerald-600'}>
                        {attendees.length}/{currentFormation.capacity_per_rotation}
                      </span>
                    </div>
                    <ul className="space-y-1 text-xs max-h-60 overflow-y-auto pr-1">
                      {attendees.map((at, idx) => (
                        <li key={at.id} className="p-1.5 bg-white rounded border border-gray-100 flex items-center justify-between">
                          <span className="truncate">{idx + 1}. {at.last_name} {at.first_name}</span>
                          <span className="text-[10px] text-gray-400 font-medium ml-1 shrink-0">{at.class_name}</span>
                        </li>
                      ))}
                      {attendees.length === 0 && (
                        <li className="text-gray-400 italic text-center py-4">Aucun élève</li>
                      )}
                    </ul>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    )}
  </div>
);
