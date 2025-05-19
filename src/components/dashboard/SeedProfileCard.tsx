
"use client";

import type { FC } from 'react';
import Image from 'next/image';
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { type Seed, authService } from '@/lib/authService';
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard';
import { generatePassword, type GeneratePasswordInput } from '@/ai/flows/password-generator';
import { Copy, RefreshCw, Trash2, Archive, ArchiveRestore, ShieldAlert, EyeOff, Eye, ShieldCheckIcon, ShieldBanIcon, VaultNoPassIcon, LockIcon, UnlockIcon, Loader2 } from 'lucide-react'; // Removed Smile
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const passwordSchema = z.object({
  phrase: z.string().min(1, { message: 'Please enter a phrase.' }),
});
type PasswordFormValues = z.infer<typeof passwordSchema>;

interface SeedCardProps {
  seed: Seed;
  listType: 'active' | 'vaulted';
  onVault?: (seedId: string) => void;
  onUnvault?: (seedId: string) => void;
  onDelete?: (seedId: string) => void;
  isVaultOpen?: boolean;
  vaultHasPassword?: boolean;
  onSeedUpdated: () => void; // Kept for potential future use, but emoji editing is removed
}

export const SeedProfileCard: FC<SeedCardProps> = ({ seed, listType, onVault, onUnvault, onDelete, isVaultOpen, vaultHasPassword, onSeedUpdated }) => {
  const { toast } = useToast();
  const { copy: copyToClipboard, copied } = useCopyToClipboard();
  const [isGeneratingPassword, setIsGeneratingPassword] = useState(false);
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { phrase: '' },
  });

  useEffect(() => {
    // Reset password form if the seed changes to avoid showing old generated password
    passwordForm.reset({ phrase: '' });
    setGeneratedPassword(null);
  }, [seed.id, passwordForm]);


  async function onPasswordSubmit(data: PasswordFormValues) {
    setIsGeneratingPassword(true);
    setGeneratedPassword(null);

    try {
      const input: GeneratePasswordInput = {
        phrase: data.phrase,
        userSalt: seed.salt,
      };
      const result = await generatePassword(input);
      if (result && result.password) {
        setGeneratedPassword(result.password);
        toast({
          title: "Password Generated!",
          description: `A new password has been generated using the seed "${seed.aiGeneratedName}".`,
        });
      } else {
        throw new Error('Password generation failed or returned an unexpected result.');
      }
    } catch (error) {
      console.error('Password generation error:', error);
      toast({
        title: 'Error Generating Password',
        description: error instanceof Error ? error.message : 'An unknown error occurred.',
        variant: 'destructive',
      });
    } finally {
      setIsGeneratingPassword(false);
    }
  }

  const safeHexColor = (color: string | undefined, defaultColor: string = '#CCCCCC'): string => {
    if (color && /^#[0-9A-F]{6}$/i.test(color)) {
      return color;
    }
    return defaultColor;
  };

  const profileColor = safeHexColor(seed.aiGeneratedColor);
  const profileName = seed.aiGeneratedName || "Unnamed Seed";

  const getTextColor = (hexColor: string): string => {
    const r = parseInt(hexColor.slice(1, 3), 16);
    const g = parseInt(hexColor.slice(3, 5), 16);
    const b = parseInt(hexColor.slice(5, 7), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.5 ? '#000000' : '#FFFFFF';
  };

  const textColorOnDynamicBg = getTextColor(profileColor);

  const cardDynamicStyle = {
    backgroundColor: profileColor,
    color: textColorOnDynamicBg,
  };

  const imageBorderStyle = {
    borderColor: textColorOnDynamicBg === '#FFFFFF' ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.2)',
  };
  
  const separatorColor = textColorOnDynamicBg === '#FFFFFF' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.1)';
  
  const canGeneratePassword = listType === 'active' || (listType === 'vaulted' && isVaultOpen);

  let vaultStatusIconOnCard = null;
  if (seed.isVaulted) {
    if (vaultHasPassword) {
      if (isVaultOpen) {
        vaultStatusIconOnCard = <ShieldBanIcon className="h-5 w-5 text-green-500" title="Vaulted & Unlocked" />;
      } else {
        vaultStatusIconOnCard = <ShieldCheckIcon className="h-5 w-5 text-red-500" title="Vaulted & Locked" />;
      }
    } else {
      vaultStatusIconOnCard = <Archive className="h-5 w-5" style={{ color: textColorOnDynamicBg }} title="Vaulted (No Password Set)" />;
    }
  }

  return (
    <Card className="w-full max-w-xl shadow-xl flex flex-col md:flex-row overflow-hidden bg-card">
      {/* Left Column: Seed Info (Dynamic Color) */}
      <div
        className="md:w-1/3 p-4 flex flex-col items-center md:items-start text-center md:text-left border-b md:border-b-0 md:border-r relative"
        style={{ ...cardDynamicStyle, borderColor: separatorColor }}
      >
        {vaultStatusIconOnCard && (
           <div className="absolute top-2 right-2">
             {vaultStatusIconOnCard}
           </div>
        )}
        <div className="relative w-20 h-20 rounded-full overflow-hidden border-2 shadow-md mx-auto md:mx-0 mb-2" style={imageBorderStyle}>
          {seed.displayCharacter ? (
             <div className="text-6xl flex items-center justify-center w-full h-full" role="img" aria-label={profileName}>
              {seed.displayCharacter}
            </div>
          ) : (
            <div className="text-6xl flex items-center justify-center w-full h-full font-bold" style={{ color: textColorOnDynamicBg }}>
              {profileName.charAt(0).toUpperCase() || 'S'}
            </div>
          )}
        </div>
        <CardTitle className="text-xl font-bold mt-2" style={{ color: textColorOnDynamicBg }}>{profileName}</CardTitle>
        <CardDescription style={{ color: textColorOnDynamicBg, opacity: 0.9 }} className="text-xs mt-1">
          Created: {new Date(seed.createdAt).toLocaleDateString()}
        </CardDescription>
      </div>

      {/* Right Column: Password Generation & Actions (Standard Background) */}
      <div className="md:w-2/3 p-4 flex flex-col space-y-4 bg-background/30 text-foreground">
        {canGeneratePassword ? (
          <div className="rounded-md bg-card/50 dark:bg-card/20 p-3">
            <Form {...passwordForm}>
              <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-3">
                <FormField
                  control={passwordForm.control}
                  name="phrase"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel htmlFor={`phrase-input-${seed.id}`} className="text-xs font-medium text-muted-foreground">Your Secret Phrase</FormLabel>
                      <FormControl>
                        <Input
                          id={`phrase-input-${seed.id}`}
                          placeholder='e.g., "My cat loves sunny spots"'
                          {...field}
                          className="bg-background/80 text-foreground focus:bg-background text-sm h-9"
                          disabled={isGeneratingPassword}
                        />
                      </FormControl>
                      <FormMessage className="text-red-400 text-xs" />
                    </FormItem>
                  )}
                />
                <Button
                  type="submit"
                  className="w-full h-9 text-sm bg-primary hover:bg-primary/90 text-primary-foreground"
                  disabled={isGeneratingPassword}
                >
                  {isGeneratingPassword ? (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    'Generate Password'
                  )}
                </Button>
              </form>
            </Form>
          </div>
        ) : (
          <div className="rounded-md p-3 text-center flex flex-col items-center justify-center h-full bg-muted/50">
            <EyeOff className="h-8 w-8 mb-2 text-muted-foreground opacity-70" />
            <p className="text-sm font-medium text-muted-foreground opacity-90">Vault is locked</p>
            <p className="text-xs text-muted-foreground opacity-80">Unlock vault to generate password.</p>
          </div>
        )}

        {generatedPassword && canGeneratePassword && (
          <div className="rounded-md bg-card/50 dark:bg-card/20 p-3">
            <Label className="text-xs font-semibold text-muted-foreground">Generated Password:</Label>
            <div className="flex w-full items-center space-x-2 mt-1">
              <Input
                readOnly
                value={generatedPassword}
                className="font-mono flex-grow bg-background/80 text-foreground text-sm h-9"
                aria-label="Generated Password"
              />
              <Button
                variant="outline"
                size="icon"
                onClick={() => copyToClipboard(generatedPassword)}
                className="flex-shrink-0 h-9 w-9 border-border hover:bg-accent"
                aria-label="Copy password"
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            {copied && <p className="text-xs mt-1 text-accent-foreground">Copied!</p>}
          </div>
        )}

        <div className="flex justify-end space-x-2 mt-auto pt-2">
          {listType === 'active' && onVault && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="border-slate-400 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700">
                  <Archive className="mr-1 h-4 w-4" /> Vault
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Vault Seed?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to move the seed "{profileName}" to the vault? Vaulted seeds can still be used if the vault is unlocked.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => onVault(seed.id)}>Confirm Vault</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          {listType === 'vaulted' && onUnvault && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                 <Button variant="outline" size="sm" disabled={!isVaultOpen} className="border-slate-400 text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700">
                  <ArchiveRestore className="mr-1 h-4 w-4" /> Unvault
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Unvault Seed?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to move the seed "{profileName}" out of the vault and make it active?
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => onUnvault(seed.id)}>Confirm Unvault</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          {onDelete && (
             <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm" disabled={(listType === 'vaulted' && !isVaultOpen) || isGeneratingPassword }>
                  <Trash2 className="mr-1 h-4 w-4" /> Delete
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete Seed?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This action cannot be undone. Are you sure you want to permanently delete the seed "{profileName}"?
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => onDelete(seed.id)} className="bg-destructive hover:bg-destructive/90">Confirm Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>
    </Card>
  );
};
