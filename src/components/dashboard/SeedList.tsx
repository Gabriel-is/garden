
"use client";

import type { FC } from 'react';
import { type Seed } from '@/lib/authService';
import { SeedProfileCard } from './SeedProfileCard'; 

interface SeedListProps {
  seeds: Seed[];
  listType: 'active' | 'vaulted';
  onVault?: (seedId: string) => void;
  onUnvault?: (seedId: string) => void;
  onDelete?: (seedId: string) => void;
  isVaultOpen?: boolean;
  vaultHasPassword?: boolean;
}

export const SeedList: FC<SeedListProps> = ({ seeds, listType, onVault, onUnvault, onDelete, isVaultOpen, vaultHasPassword }) => {
  if (!seeds || seeds.length === 0) {
    if (listType === 'active') {
      // Message for empty active seeds is handled on the dashboard page
      return null; 
    } else { // listType === 'vaulted'
      return <p className="text-center text-muted-foreground py-4">The vault is empty.</p>;
    }
  }

  return (
    <div className="w-full py-4">
        <div className="flex flex-col space-y-8 items-center p-4">
        {seeds.map((seedItem) => (
            <SeedProfileCard
              key={seedItem.id}
              seed={seedItem}
              listType={listType}
              onVault={listType === 'active' ? onVault : undefined}
              onUnvault={listType === 'vaulted' ? onUnvault : undefined}
              onDelete={onDelete}
              isVaultOpen={isVaultOpen}
              vaultHasPassword={listType === 'vaulted' ? vaultHasPassword : undefined}
            />
        ))}
        </div>
    </div>
  );
};
