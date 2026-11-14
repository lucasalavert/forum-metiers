// 1. Responsabilité : Modale de création et modification d'une formation ou spécialité de Seconde
// 2. Dépendances clés : react, src/components/ui/Modal, src/components/ui/Button, src/types/domain.ts
// 3. Mots-clés métier : formation_modal, form_validation, target_levels, capacity_edit, is_specialty, active_rotations

import React, { useState, useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { FormationItem } from '@/types/domain';

export interface FormationFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  formation?: FormationItem | null;
  rotationsCount?: number;
  secondeSpecialtySlots?: number;
  onSave: (payload: Partial<FormationItem>) => Promise<void>;
  isLoading: boolean;
}

export const FormationFormModal: React.FC<FormationFormModalProps> = ({
  isOpen, onClose, formation, rotationsCount = 4, secondeSpecialtySlots = 2, onSave, isLoading,
}) => {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [description, setDescription] = useState('');
  const [speakerName, setSpeakerName] = useState('');
  const [room, setRoom] = useState('');
  const [capacity, setCapacity] = useState(20);
  const [levels, setLevels] = useState<string[]>(['2NDE', '1ERE', 'TERM']);
  const [isSpecialty, setIsSpecialty] = useState(false);
  const [activeRotations, setActiveRotations] = useState<number[]>([1, 2, 3, 4]);

  const allRotations = Array.from({ length: rotationsCount }, (_, i) => i + 1);
  const firstSpecSlots = Array.from({ length: Math.max(1, Math.min(rotationsCount, secondeSpecialtySlots || 2)) }, (_, i) => i + 1);

  useEffect(() => {
    if (formation) {
      setCode(formation.code); setName(formation.name); setDomain(formation.domain);
      setDescription(formation.description || ''); setSpeakerName(formation.speaker_name || '');
      setRoom(formation.room || 'Salle standard'); setCapacity(formation.capacity_per_rotation);
      setLevels(formation.target_levels.split(',').map((l) => l.trim()).filter(Boolean));
      setIsSpecialty(Boolean(formation.is_specialty));
      const parsed = (formation.active_rotations || '').split(',').map((r) => Number(r.trim())).filter((r) => r >= 1 && r <= rotationsCount);
      setActiveRotations(parsed.length > 0 ? parsed : allRotations);
    } else {
      setCode(''); setName(''); setDomain('Sciences & Ingénierie'); setDescription('');
      setSpeakerName(''); setRoom('Salle standard'); setCapacity(20);
      setLevels(['2NDE', '1ERE', 'TERM']); setIsSpecialty(false); setActiveRotations(allRotations);
    }
  }, [formation, isOpen, rotationsCount]);

  const handleToggleSpecialty = (checked: boolean) => {
    setIsSpecialty(checked);
    if (checked) {
      setLevels(['2NDE']);
      setActiveRotations(firstSpecSlots);
      if (!formation && (!domain || domain === 'Sciences & Ingénierie')) setDomain('Spécialités de 1ère');
    } else {
      if (!formation && domain === 'Spécialités de 1ère') setDomain('Sciences & Ingénierie');
      setActiveRotations(allRotations);
    }
  };

  const toggleLevel = (lvl: string) => {
    if (!isSpecialty) setLevels((prev) => (prev.includes(lvl) ? prev.filter((l) => l !== lvl) : [...prev, lvl]));
  };

  const toggleRotation = (rot: number) => {
    setActiveRotations((prev) =>
      prev.includes(rot) ? (prev.length > 1 ? prev.filter((r) => r !== rot) : prev) : [...prev, rot].sort((a, b) => a - b)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !code || levels.length === 0 || activeRotations.length === 0) return;
    await onSave({
      code, name, domain, description, speaker_name: speakerName, room,
      capacity_per_rotation: Number(capacity),
      target_levels: isSpecialty ? '2NDE' : levels.join(','),
      active_rotations: [...activeRotations].sort((a, b) => a - b).join(','),
      is_specialty: isSpecialty,
    });
    onClose();
  };

  const inputCls = 'w-full px-3 py-2 border rounded-xl focus:ring-2 focus:ring-[#312783]';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={formation ? `Modifier la formation : ${formation.code}` : 'Ajouter une nouvelle formation'} maxWidth="lg">
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${isSpecialty ? 'bg-purple-50 border-purple-300' : 'bg-gray-50/70 border-gray-200 hover:bg-gray-50'}`}>
          <input type="checkbox" checked={isSpecialty} onChange={(e) => handleToggleSpecialty(e.target.checked)} className="mt-0.5 rounded text-purple-600 focus:ring-purple-500 h-4 w-4" />
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-bold text-[#272154]">
              <Sparkles className="w-3.5 h-3.5 text-purple-600" />
              <span>Formation spéciale : Spécialité de Seconde</span>
            </div>
            <p className="text-[11px] text-gray-600">
              Affichée uniquement aux élèves de 2nde dans un bloc dédié. Placée par défaut sur les premiers créneaux (R1{firstSpecSlots.length > 1 ? ' + R2' : ''}).
            </p>
          </div>
        </label>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block font-medium text-gray-700 mb-1">Code</label>
            <input type="text" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder={isSpecialty ? 'ex: SPE-MATH' : 'ex: FOR-41'} className={`${inputCls} font-mono uppercase`} />
          </div>
          <div className="col-span-2">
            <label className="block font-medium text-gray-700 mb-1">Intitulé de la formation</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder={isSpecialty ? 'ex: Spécialité Mathématiques' : "ex: Études d'Architecture & Urbanisme"} className={inputCls} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-gray-700 mb-1">Domaine</label>
            <input type="text" required value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="ex: Santé, Droit, Spécialités..." className={inputCls} />
          </div>
          <div>
            <label className="block font-medium text-gray-700 mb-1">Capacité max par rotation</label>
            <input type="number" min={5} max={100} required value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className={inputCls} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-gray-700 mb-1">Intervenant / Organisme</label>
            <input type="text" value={speakerName} onChange={(e) => setSpeakerName(e.target.value)} placeholder="ex: Mme Laurent (Université)" className={inputCls} />
          </div>
          <div>
            <label className="block font-medium text-gray-700 mb-1">Salle attribuée</label>
            <input type="text" value={room} onChange={(e) => setRoom(e.target.value)} placeholder="ex: B104, Amphi..." className={inputCls} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div>
            <label className="block font-medium text-gray-700 mb-1.5">Niveaux scolaires autorisés</label>
            <div className="flex gap-3">
              {['2NDE', '1ERE', 'TERM'].map((lvl) => (
                <label key={lvl} className={`flex items-center gap-1.5 ${isSpecialty ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}>
                  <input type="checkbox" checked={levels.includes(lvl)} disabled={isSpecialty} onChange={() => toggleLevel(lvl)} className="rounded text-[#EB5E57] focus:ring-[#EB5E57]" />
                  <span className="font-semibold">{lvl}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block font-medium text-gray-700 whitespace-nowrap">Rotations actives</label>
              <div className="flex gap-2 text-[10px] whitespace-nowrap">
                <button type="button" onClick={() => setActiveRotations([1, 2].filter((r) => r <= rotationsCount))} className="font-semibold text-purple-700 hover:underline">
                  R1 + R2 seulement
                </button>
                <button type="button" onClick={() => setActiveRotations(allRotations)} className="font-semibold text-[#312783] hover:underline">
                  Toutes
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {allRotations.map((rot) => (
                <button
                  key={rot}
                  type="button"
                  onClick={() => toggleRotation(rot)}
                  className={`px-2.5 py-1 rounded-lg font-bold border transition-colors ${activeRotations.includes(rot) ? 'bg-[#312783] text-white border-[#312783]' : 'bg-gray-50 text-gray-400 border-gray-200 hover:bg-gray-100'}`}
                >
                  R{rot}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="block font-medium text-gray-700 mb-1">Description sommaire</label>
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Objectifs de la formation, débouchés..." className={inputCls} />
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t">
          <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
          <Button type="submit" variant="primary" isLoading={isLoading}>{formation ? 'Enregistrer les modifications' : 'Créer la formation'}</Button>
        </div>
      </form>
    </Modal>
  );
};
