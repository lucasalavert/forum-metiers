// 1. Responsabilité : Section de sélection et classement des vœux (catalogue + panier) sur le portail élève
// 2. Dépendances clés : react, lucide-react, src/types/domain.ts, src/components/portal/*
// 3. Mots-clés métier : portal_wish_bucket, catalog_picker, ordered_wishes, specialty_section

import React from 'react';
import { Sparkles } from 'lucide-react';
import { FormationItem } from '@/types/domain';
import { FormationCatalogSelector } from '@/components/portal/FormationCatalogSelector';
import { WishOrderedList } from '@/components/portal/WishOrderedList';

export interface PortalWishBucketSectionProps {
  formations: FormationItem[];
  wishes: FormationItem[];
  requiredCount: number;
  listTitle: string;
  listSubtitle?: string;
  bannerTitle?: string;
  bannerSubtitle?: string;
  accentTheme?: 'default' | 'specialty';
  hideSubmitButton?: boolean;
  anchorId?: string;
  isSubmitting?: boolean;
  isSaved?: boolean;
  onAddWish: (formation: FormationItem) => void;
  onMoveUp: (idx: number) => void;
  onMoveDown: (idx: number) => void;
  onRemove: (idx: number) => void;
  onSubmit?: () => void;
}

export const PortalWishBucketSection: React.FC<PortalWishBucketSectionProps> = ({
  formations,
  wishes,
  requiredCount,
  listTitle,
  listSubtitle,
  bannerTitle,
  bannerSubtitle,
  accentTheme = 'default',
  hideSubmitButton = false,
  anchorId,
  isSubmitting = false,
  isSaved = false,
  onAddWish,
  onMoveUp,
  onMoveDown,
  onRemove,
  onSubmit,
}) => {
  const isSpec = accentTheme === 'specialty';

  return (
    <section className="space-y-4">
      {bannerTitle && (
        <div
          className={
            isSpec
              ? 'bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200/80 rounded-2xl p-4 flex items-center gap-2.5'
              : 'bg-white border border-gray-200 rounded-2xl p-4'
          }
        >
          {isSpec && (
            <div className="p-2 rounded-xl bg-purple-700 text-white shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
          )}
          <div>
            <h3 className="font-heading font-bold text-sm text-[#272154]">{bannerTitle}</h3>
            {bannerSubtitle && <p className="text-[11px] text-gray-600">{bannerSubtitle}</p>}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <FormationCatalogSelector
            formations={formations}
            selectedFormationIds={wishes.map((f) => f.id)}
            onAddWish={onAddWish}
            maxWishesReached={wishes.length >= requiredCount}
            accentTheme={accentTheme}
          />
        </div>
        <div id={anchorId} className="lg:col-span-5 scroll-mt-20">
          <WishOrderedList
            wishes={wishes}
            requiredCount={requiredCount}
            title={listTitle}
            subtitle={listSubtitle}
            hideSubmitButton={hideSubmitButton}
            onMoveUp={onMoveUp}
            onMoveDown={onMoveDown}
            onRemove={onRemove}
            onSubmit={onSubmit}
            isSubmitting={isSubmitting}
            isSaved={isSaved}
          />
        </div>
      </div>
    </section>
  );
};
