
"use client";

import type { FC } from 'react';
import { type Seed } from '@/lib/authService'; // Changed from SaltProfile to Seed
import { SeedProfileCard } from './SeedProfileCard'; // File name not changed yet, but internal types will be
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";

interface SeedListProps { // Changed from SeedProfileListProps
  seeds: Seed[]; // Changed from profiles to seeds
  onSelectSeed: (seedId: string) => void; // Changed from profileId to seedId
  activeSeedId: string | null; // Changed from activeProfileId to activeSeedId
}

export const SeedList: FC<SeedListProps> = ({ seeds, onSelectSeed, activeSeedId }) => { // Renamed props
  if (!seeds || seeds.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <p>No seeds found. Create one to get started!</p>
      </div>
    );
  }

  return (
    <div className="w-full py-4">
        <h2 className="text-2xl font-semibold mb-6 text-center text-primary">Your Seeds</h2>
        <ScrollArea className="w-full whitespace-nowrap pb-4">
            <div className="flex w-max space-x-6 p-4">
            {seeds.map((seedItem) => ( // Changed from profile to seedItem
                <SeedProfileCard // Component file name not changed yet, but props will be
                key={seedItem.id}
                seed={seedItem} // Pass as seed
                onSelectSeed={onSelectSeed}
                isActive={seedItem.id === activeSeedId}
                />
            ))}
            </div>
            <ScrollBar orientation="horizontal" />
        </ScrollArea>
    </div>
  );
};

    