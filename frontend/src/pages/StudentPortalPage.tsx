// 1. Responsabilité : Page du portail élève pour formuler ses vœux (ateliers & spécialités 2nde) et voir son planning
// 2. Dépendances clés : react, react-router-dom, src/hooks/*, src/components/portal/*
// 3. Mots-clés métier : student_portal, unique_token, wish_submission, specialty_wishes, student_schedule

import { useState, useEffect, Dispatch, SetStateAction } from 'react';
import { useParams } from 'react-router-dom';
import { Calendar, ListOrdered, CheckCircle2, AlertCircle } from 'lucide-react';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { usePortalStudent, usePortalWishesMutation } from '@/hooks/usePortalStudent';
import { useFormationsList } from '@/hooks/useFormations';
import { FormationItem } from '@/types/domain';
import { PortalWishBucketSection } from '@/components/portal/PortalWishBucketSection';
import { StudentScheduleCard } from '@/components/portal/StudentScheduleCard';
import { PortalMobileBar } from '@/components/portal/PortalMobileBar';
import { Button } from '@/components/ui/Button';

export default function StudentPortalPage() {
  const { token } = useParams<{ token: string }>();
  const activeToken = token || '';

  const { data: student, isLoading, isError } = usePortalStudent(activeToken);
  const { data: formationsData } = useFormationsList(student?.level);
  const submitMutation = usePortalWishesMutation(activeToken);

  const [orderedWishes, setOrderedWishes] = useState<FormationItem[]>([]);
  const [orderedSpecWishes, setOrderedSpecWishes] = useState<FormationItem[]>([]);
  const [activeTab, setActiveTab] = useState<'wishes' | 'schedule'>('wishes');
  const [isSavedSuccess, setIsSavedSuccess] = useState(false);
  const [submitErrorMsg, setSubmitErrorMsg] = useState<string | null>(null);

  useDocumentTitle(student ? `${student.first_name} ${student.last_name}` : 'Portail Élève');

  useEffect(() => {
    if (student && formationsData?.items && student.wishes?.length) {
      const sorted = [...student.wishes].sort((a, b) => a.rank - b.rank);
      const regItems: FormationItem[] = [];
      const specItems: FormationItem[] = [];
      sorted.forEach((w) => {
        const found = formationsData.items.find((f) => f.id === w.formation_id);
        if (!found) return;
        if (w.wish_type === 'SPECIALTY' || w.is_specialty || found.is_specialty) specItems.push(found);
        else regItems.push(found);
      });
      setOrderedWishes(regItems);
      setOrderedSpecWishes(specItems);
    }
  }, [student, formationsData]);

  if (isLoading) {
    return (
      <div className="py-24 text-center">
        <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-[#312783] border-t-transparent mb-4" />
        <p className="text-sm font-medium text-gray-600">Chargement de votre dossier...</p>
      </div>
    );
  }

  if (isError || !student) {
    return (
      <div className="max-w-md mx-auto my-16 bg-white p-8 rounded-2xl border border-gray-200 text-center shadow-sm">
        <AlertCircle className="w-10 h-10 text-rose-600 mx-auto mb-3" />
        <h3 className="font-heading font-bold text-lg text-[#272154]">Lien d'accès invalide</h3>
        <p className="text-xs text-gray-500 mt-2">
          Le lien utilisé est incorrect ou a expiré. Veuillez contacter votre professeur principal.
        </p>
      </div>
    );
  }

  const allFormations = formationsData?.items || [];
  const specialtyCatalog = allFormations.filter((f) => Boolean(f.is_specialty));
  const regularCatalog = allFormations.filter((f) => !f.is_specialty);

  const reqSpecWishes = student.required_specialty_wishes_count || 0;
  const reqSpecSlots = student.required_specialty_slots_count || 0;
  const hasDualSpecialty =
    student.has_specialty_rotations && (student.specialty_formations_available || 0) > 0 && reqSpecWishes > 0;

  const isAllComplete =
    (!hasDualSpecialty || orderedSpecWishes.length >= reqSpecWishes) &&
    orderedWishes.length >= student.required_wishes_count;

  const moveItem = (setter: Dispatch<SetStateAction<FormationItem[]>>, index: number, delta: -1 | 1) => {
    setter((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[target], copy[index]] = [copy[index], copy[target]];
      return copy;
    });
    setIsSavedSuccess(false);
  };

  const addItem = (setter: Dispatch<SetStateAction<FormationItem[]>>, limit: number, formation: FormationItem) => {
    setter((prev) => (prev.length < limit && !prev.some((x) => x.id === formation.id) ? [...prev, formation] : prev));
    setIsSavedSuccess(false);
    setSubmitErrorMsg(null);
  };

  const removeItem = (setter: Dispatch<SetStateAction<FormationItem[]>>, index: number) => {
    setter((prev) => prev.filter((_, i) => i !== index));
    setIsSavedSuccess(false);
    setSubmitErrorMsg(null);
  };

  const handleSubmitWishes = async () => {
    setSubmitErrorMsg(null);
    const payload = [
      ...(hasDualSpecialty
        ? orderedSpecWishes.map((f, idx) => ({ formation_id: f.id, rank: idx + 1, wish_type: 'SPECIALTY' as const }))
        : []),
      ...orderedWishes.map((f, idx) => ({ formation_id: f.id, rank: idx + 1, wish_type: 'FORMATION' as const })),
    ];
    try {
      await submitMutation.mutateAsync(payload);
      setIsSavedSuccess(true);
    } catch (err: unknown) {
      const msg = err && typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message)
        : "Impossible d'enregistrer vos vœux.";
      setSubmitErrorMsg(msg);
    }
  };

  const scrollToWishes = () => document.getElementById('student-wishes-section')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div className="space-y-6 pb-20 lg:pb-0">
      <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#312783]/10 text-[#312783]">
              {student.class_name} • {student.level}
            </span>
            {student.wishes_submitted_at && (
              <span className="flex items-center gap-1 text-xs text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" /> Vœux enregistrés
              </span>
            )}
          </div>
          <h2 className="font-heading font-bold text-2xl text-[#272154] mt-1">
            Bonjour {student.first_name} {student.last_name}
          </h2>
          <p className="text-xs text-gray-500 mt-1 max-w-2xl">
            {hasDualSpecialty ? (
              <>
                En <b>Seconde</b>, sélectionnez <b>{reqSpecWishes} vœux de Spécialités</b> (pour les{' '}
                {reqSpecSlots} premiers créneaux) puis <b>{student.required_wishes_count} vœux d'ateliers Métiers</b> (pour
                vos {student.required_formations_count} créneaux suivants).
              </>
            ) : student.has_specialty_rotations ? (
              <>
                En classe de <b>Seconde</b>, formulez <b>{student.required_wishes_count} vœux par ordre de préférence</b>.
                Vous participerez à <b>{student.required_formations_count} formation(s)</b> et à la présentation des
                spécialités ({student.specialty_rotations_label}).
              </>
            ) : (
              <>
                En classe de <b>{student.level}</b>, classez <b>{student.required_wishes_count} vœux par ordre de préférence</b> pour
                vos <b>{student.required_formations_count} rotations</b> du forum.
              </>
            )}
          </p>
        </div>

        <div className="flex bg-[#F3F1F0] p-1 rounded-xl">
          {[
            { id: 'wishes' as const, label: 'Formuler mes vœux', Icon: ListOrdered },
            { id: 'schedule' as const, label: 'Mon planning final', Icon: Calendar },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === id ? 'bg-white text-[#272154] shadow-xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {submitErrorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{submitErrorMsg}</span>
        </div>
      )}

      {activeTab === 'wishes' ? (
        <div className="space-y-8">
          {hasDualSpecialty && (
            <PortalWishBucketSection
              formations={specialtyCatalog}
              wishes={orderedSpecWishes}
              requiredCount={reqSpecWishes}
              listTitle="Mes Spécialités Classées"
              listSubtitle="Premiers créneaux réservés aux 2ndes"
              bannerTitle={`Étape 1 • Mes Vœux de Spécialités (${student.specialty_rotations_label})`}
              bannerSubtitle={`Classez ${reqSpecWishes} enseignements de spécialité par ordre de préférence (${reqSpecSlots} créneaux attribués).`}
              accentTheme="specialty"
              hideSubmitButton
              onAddWish={(f) => addItem(setOrderedSpecWishes, reqSpecWishes, f)}
              onMoveUp={(i) => moveItem(setOrderedSpecWishes, i, -1)}
              onMoveDown={(i) => moveItem(setOrderedSpecWishes, i, 1)}
              onRemove={(i) => removeItem(setOrderedSpecWishes, i)}
            />
          )}

          <PortalWishBucketSection
            formations={regularCatalog}
            wishes={orderedWishes}
            requiredCount={student.required_wishes_count}
            listTitle={hasDualSpecialty ? 'Mes Ateliers Métiers Classés' : 'Mes Vœux Classés'}
            bannerTitle={hasDualSpecialty ? `Étape 2 • Mes Vœux d'Ateliers Métiers & Orientation (${student.required_formations_count} créneaux)` : undefined}
            bannerSubtitle={hasDualSpecialty ? `Classez ensuite ${student.required_wishes_count} ateliers d'orientation pour vos rotations suivantes.` : undefined}
            hideSubmitButton={hasDualSpecialty}
            anchorId={!hasDualSpecialty ? 'student-wishes-section' : undefined}
            isSubmitting={submitMutation.isPending}
            isSaved={isSavedSuccess}
            onAddWish={(f) => addItem(setOrderedWishes, student.required_wishes_count, f)}
            onMoveUp={(i) => moveItem(setOrderedWishes, i, -1)}
            onMoveDown={(i) => moveItem(setOrderedWishes, i, 1)}
            onRemove={(i) => removeItem(setOrderedWishes, i)}
            onSubmit={handleSubmitWishes}
          />

          {hasDualSpecialty && (
            <div id="student-wishes-section" className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs space-y-3 scroll-mt-20">
              {isSavedSuccess && (
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-medium border border-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Vos vœux (Spécialités + Ateliers Métiers) ont bien été enregistrés !</span>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="text-xs text-gray-600">
                  Progression : <b>{orderedSpecWishes.length}/{reqSpecWishes}</b> spécialités •{' '}
                  <b>{orderedWishes.length}/{student.required_wishes_count}</b> ateliers métiers
                </div>
                <Button
                  type="button"
                  onClick={handleSubmitWishes}
                  disabled={!isAllComplete || submitMutation.isPending}
                  isLoading={submitMutation.isPending}
                  variant="primary"
                  className="text-sm font-semibold px-6 py-3 shadow-md"
                >
                  {isAllComplete ? 'Enregistrer tous mes vœux définitifs' : 'Complétez vos deux sélections pour valider'}
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <StudentScheduleCard
          assignments={student.assignments}
          studentName={`${student.first_name} ${student.last_name}`}
          className={student.class_name}
        />
      )}

      {activeTab === 'wishes' && (
        <PortalMobileBar
          hasDualSpecialty={hasDualSpecialty}
          specCount={orderedSpecWishes.length}
          reqSpecCount={reqSpecWishes}
          regCount={orderedWishes.length}
          reqRegCount={student.required_wishes_count}
          isAllComplete={isAllComplete}
          isSavedSuccess={isSavedSuccess}
          isSubmitting={submitMutation.isPending}
          onScrollToWishes={scrollToWishes}
          onSubmit={handleSubmitWishes}
        />
      )}
    </div>
  );
}
