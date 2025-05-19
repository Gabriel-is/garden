
"use client";

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { authService, type StoredUser, type Seed } from '@/lib/authService';
import { TwoFactorAuthSetup } from '@/components/dashboard/TwoFactorAuthSetup';
import { CreateNewSeedDialog } from '@/components/dashboard/CreateNewSeedDialog';
import { VaultSettingsDialog } from '@/components/dashboard/VaultSettingsDialog';
import { SeedList } from '@/components/dashboard/SeedList';
import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { PlusCircle, AlertTriangle, Trash2, LockIcon, ArchiveIcon, UnlockIcon, ChevronDown, ChevronUp, Settings, KeyRound, Loader2, ShieldBanIcon, ShieldCheckIcon, Info } from 'lucide-react';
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from "@/hooks/use-toast";
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";


const vaultPasswordSchema = z.object({
  password: z.string().min(1, "Password is required."),
});
type VaultPasswordFormValues = z.infer<typeof vaultPasswordSchema>;

export default function DashboardPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [currentUser, setCurrentUser] = useState<StoredUser | null>(null);
  const [currentYear, setCurrentYear] = useState<number | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);
  const [isArchiving, setIsArchiving] = useState(false);
  
  const [isVaultOpen, setIsVaultOpen] = useState(false); 
  const [isVaultCurrentlyUnlocked, setIsVaultCurrentlyUnlocked] = useState(false); 
  const [showVaultPasswordDialog, setShowVaultPasswordDialog] = useState(false);
  const [isVaultPasswordSubmitting, setIsVaultPasswordSubmitting] = useState(false);

  const vaultPasswordForm = useForm<VaultPasswordFormValues>({
    resolver: zodResolver(vaultPasswordSchema),
    defaultValues: { password: '' },
  });

  const fetchUser = useCallback(() => {
    setIsLoadingUser(true);
    const user = authService.getCurrentUser();
    if (!user) {
      router.replace('/login');
    } else {
      setCurrentUser(user);
      const sessionUnlocked = authService.isVaultSessionUnlocked();
      setIsVaultCurrentlyUnlocked(sessionUnlocked);
      if (sessionUnlocked && user.vaultPasswordHash) {
        setIsVaultOpen(true); 
      } else if (!user.vaultPasswordHash) {
        setIsVaultCurrentlyUnlocked(true); 
        setIsVaultOpen(true); 
      }
    }
    setIsLoadingUser(false);
  }, [router]);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  useEffect(() => {
    setCurrentYear(new Date().getFullYear());
  }, []);
  
  const handleAuthStateChange = (updatedUser?: StoredUser) => {
    if (updatedUser) {
      setCurrentUser(updatedUser);
      if (!updatedUser.vaultPasswordHash) {
        setIsVaultCurrentlyUnlocked(true);
        authService.setVaultSessionUnlocked(true); 
        setIsVaultOpen(true); 
      }
    } else {
      const user = authService.getCurrentUser();
      setCurrentUser(user);
      if (user) {
          const sessionUnlocked = authService.isVaultSessionUnlocked();
          setIsVaultCurrentlyUnlocked(sessionUnlocked);
          if (sessionUnlocked && user.vaultPasswordHash) setIsVaultOpen(true);
          else if (!user.vaultPasswordHash) {
            setIsVaultCurrentlyUnlocked(true);
            setIsVaultOpen(true);
          } else {
            setIsVaultOpen(false); 
          }
      }
    }
  };

  const handleSeedAction = async (
    action: (userId: string, seedId: string) => Promise<{ success: boolean; message: string; updatedUser?: StoredUser }>,
    seedId: string,
    successMessage: string,
    failureMessagePrefix: string
  ) => {
    if (!currentUser) return;
    const result = await action(currentUser.id, seedId);
    if (result.success && result.updatedUser) {
      toast({ title: "Success", description: successMessage });
      handleAuthStateChange(result.updatedUser);
    } else {
      toast({ title: "Error", description: `${failureMessagePrefix}: ${result.message}`, variant: "destructive" });
    }
  };

  const handleVaultSeed = (seedId: string) => handleSeedAction(authService.vaultSeed, seedId, "Seed moved to vault.", "Failed to vault seed");
  const handleUnvaultSeed = (seedId: string) => handleSeedAction(authService.unvaultSeed, seedId, "Seed moved from vault.", "Failed to unvault seed");
  const handleDeleteSeed = (seedId: string) => handleSeedAction(authService.deleteSeed, seedId, "Seed deleted.", "Failed to delete seed");


  const handleAccountArchive = async () => {
    if (!currentUser) return;
    if (!currentUser.isTwoFactorEnabled) {
      toast({
        title: "Action Required",
        description: "2FA must be enabled to delete your account.",
        variant: "destructive",
      });
      return;
    }
    setIsArchiving(true);
    const result = await authService.archiveAccount(currentUser.id);
    setIsArchiving(false);
    if (result.success) {
      toast({
        title: "Account Deleted Successfully",
        description: result.message,
      });
      router.replace('/login'); 
    } else {
      toast({
        title: "Account Deletion Failed",
        description: result.message,
        variant: "destructive",
      });
    }
  };

  const handleVaultExpansionToggle = (requestedOpenState: boolean) => {
    if (!currentUser) return;

    if (requestedOpenState) { 
      if (currentUser.vaultPasswordHash && !isVaultCurrentlyUnlocked) {
        setShowVaultPasswordDialog(true); 
      } else {
        setIsVaultOpen(true); 
      }
    } else { 
      setIsVaultOpen(false);
    }
  };

  const handleVaultUnlockSubmit = async (data: VaultPasswordFormValues) => {
    if (!currentUser) return;
    setIsVaultPasswordSubmitting(true);
    const success = await authService.verifyVaultPassword(currentUser.id, data.password);
    setIsVaultPasswordSubmitting(false);

    if (success) {
      authService.setVaultSessionUnlocked(true);
      setIsVaultCurrentlyUnlocked(true);
      setIsVaultOpen(true); 
      setShowVaultPasswordDialog(false);
      vaultPasswordForm.reset();
      toast({ title: "Vault Unlocked", description: "The vault is now accessible." });
    } else {
      toast({ title: "Incorrect Vault Password", description: "Please try again.", variant: "destructive" });
      vaultPasswordForm.setError("password", { type: "manual", message: "Incorrect password."});
    }
  };
  
  const onVaultSettingsChanged = (updatedUser: StoredUser) => {
    setCurrentUser(updatedUser);
    if (!updatedUser.vaultPasswordHash) { 
      setIsVaultCurrentlyUnlocked(true);
      authService.setVaultSessionUnlocked(true);
      setIsVaultOpen(true); 
    } else { 
      setIsVaultCurrentlyUnlocked(false); 
      authService.setVaultSessionUnlocked(false); 
      setIsVaultOpen(false); 
    }
  };

  const handleLockVault = () => {
    if (!currentUser || !currentUser.vaultPasswordHash) return; 
    authService.setVaultSessionUnlocked(false);
    setIsVaultCurrentlyUnlocked(false);
    setIsVaultOpen(false); 
    toast({title: "Vault Locked", description: "The vault is now locked."});
  };

  if (isLoadingUser || !currentUser) {
    return (
      <div className="flex min-h-screen flex-col">
        <Skeleton className="h-16 w-full" />
        <main className="flex-grow container mx-auto px-4 py-8">
          <Skeleton className="h-12 w-full max-w-lg mx-auto mb-8" />
          <Skeleton className="h-64 w-full max-w-2xl mx-auto mb-8" />
           <Skeleton className="mt-8 h-64 w-full max-w-lg mx-auto" />
        </main>
      </div>
    );
  }
  
  const activeSeeds = currentUser.seeds?.filter(seed => !seed.isVaulted) || [];
  const vaultedSeeds = currentUser.seeds?.filter(seed => seed.isVaulted) || [];
  const hasActiveSeeds = activeSeeds.length > 0;
  const vaultHasPassword = !!currentUser.vaultPasswordHash;

  let vaultIcon;
  let vaultStatusText;

  if (vaultHasPassword) {
    if (isVaultCurrentlyUnlocked) {
      vaultIcon = <UnlockIcon className="mr-3 h-6 w-6 text-green-500" />;
      vaultStatusText = "Seed Vault (Unlocked)";
    } else {
      vaultIcon = <LockIcon className="mr-3 h-6 w-6 text-red-500" />;
      vaultStatusText = "Seed Vault (Locked)";
    }
  } else {
    vaultIcon = <ArchiveIcon className="mr-3 h-6 w-6 text-primary" />; 
    vaultStatusText = "Seed Vault";
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 py-8 space-y-12">
        
        <div className="w-full max-w-md mx-auto">
           <CreateNewSeedDialog currentUser={currentUser} onSeedAdded={handleAuthStateChange}>
            <Button className="w-full bg-accent hover:bg-accent/80 text-accent-foreground text-lg py-6 shadow-lg">
              <PlusCircle className="mr-2 h-6 w-6" /> Create New Seed
            </Button>
          </CreateNewSeedDialog>
        </div>

        {hasActiveSeeds ? (
          <div className="space-y-6">
            <h2 className="text-3xl font-semibold mb-6 text-center text-primary">Your Active Seeds</h2>
            <SeedList 
              seeds={activeSeeds} 
              listType="active"
              onVault={handleVaultSeed}
              onDelete={handleDeleteSeed}
            />
          </div>
        ) : (
          <Card className="w-full max-w-lg mx-auto shadow-xl my-12 border-primary">
            <CardHeader className="items-center text-center">
                <KeyRound className="h-12 w-12 text-primary mb-3" />
                <CardTitle className="text-2xl">No Active Seeds Yet</CardTitle>
                <CardDescription>
                To generate passwords, you first need to create a seed, or unvault an existing one. 
                Use the button above to craft your first unique seed!
                </CardDescription>
            </CardHeader>
          </Card>
        )}
        
        <Separator />

        <Collapsible open={isVaultOpen} onOpenChange={handleVaultExpansionToggle} className="w-full max-w-3xl mx-auto">
          <div className="flex items-center justify-between mb-2">
            <CollapsibleTrigger asChild>
              <Button variant="outline" className="text-xl py-6 shadow-md flex-grow">
                <div className="flex items-center">
                  {vaultIcon}
                  <span>{vaultStatusText}</span>
                  <span className="ml-2 text-sm text-muted-foreground">({vaultedSeeds.length} seed{vaultedSeeds.length === 1 ? '' : 's'})</span>
                </div>
                {isVaultOpen ? <ChevronUp className="h-5 w-5 ml-auto" /> : <ChevronDown className="h-5 w-5 ml-auto" />}
              </Button>
            </CollapsibleTrigger>
            {vaultHasPassword && isVaultCurrentlyUnlocked && (
                 <Button variant="ghost" size="icon" className="ml-2" onClick={handleLockVault} aria-label="Lock Vault">
                    <LockIcon className="h-6 w-6 text-primary" />
                </Button>
            )}
            <VaultSettingsDialog currentUser={currentUser} onAuthStateChange={onVaultSettingsChanged}>
                <Button variant="ghost" size="icon" className="ml-2" aria-label="Vault Settings">
                    <Settings className="h-6 w-6 text-primary" />
                </Button>
            </VaultSettingsDialog>
          </div>
          <CollapsibleContent className="mt-4 border-t pt-6">
             {isVaultOpen && (vaultHasPassword ? isVaultCurrentlyUnlocked : true) && vaultedSeeds.length > 0 ? (
                <SeedList 
                  seeds={vaultedSeeds} 
                  listType="vaulted"
                  onUnvault={handleUnvaultSeed}
                  onDelete={handleDeleteSeed}
                  isVaultOpen={isVaultOpen}
                  vaultHasPassword={vaultHasPassword}
                />
            ) : isVaultOpen && (vaultHasPassword ? isVaultCurrentlyUnlocked : true) && vaultedSeeds.length === 0 ? (
                <p className="text-center text-muted-foreground py-4">The vault is empty. You can move active seeds here.</p>
            ) : isVaultOpen && vaultHasPassword && !isVaultCurrentlyUnlocked ? ( 
                <p className="text-center text-muted-foreground py-4">Vault is locked. Click to enter password.</p>
            ) : null}
          </CollapsibleContent>
        </Collapsible>
        
        <Separator />
        
        <TwoFactorAuthSetup currentUser={currentUser} onAuthStateChange={handleAuthStateChange} />

        <Separator />

        <Card className="w-full max-w-lg mx-auto shadow-xl border-destructive">
          <CardHeader>
            <CardTitle className="flex items-center text-2xl text-destructive">
              <AlertTriangle className="mr-2 h-6 w-6" />
              Danger Zone
            </CardTitle>
            <CardDescription>
              Proceed with caution. These actions are irreversible.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" className="w-full" disabled={isArchiving || !currentUser.isTwoFactorEnabled}>
                  {isArchiving ? <Trash2 className="mr-2 h-4 w-4 animate-ping" /> : <Trash2 className="mr-2 h-4 w-4" />}
                  Delete Account
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Are you absolutely sure you want to delete your account?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This action cannot be undone. This will archive your account and make it inaccessible. 
                    All your data (seeds, 2FA settings) will be preserved but hidden. You will be logged out.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={isArchiving}>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleAccountArchive}
                    disabled={isArchiving}
                    className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                  >
                    {isArchiving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Deleting...</> : "Yes, Delete My Account"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            {!currentUser.isTwoFactorEnabled && (
                 <p className="mt-2 text-xs text-muted-foreground text-center flex items-center justify-center">
                    <Info className="mr-1 h-3 w-3 text-orange-500" /> 2FA must be enabled to delete your account.
                </p>
            )}
            <p className="mt-2 text-xs text-muted-foreground text-center">
              {currentUser.isTwoFactorEnabled ? "Deleting your account will archive all data and log you out." : "Enable 2FA in settings above to allow account deletion."}
            </p>
          </CardContent>
        </Card>

      </main>
      <footer className="py-6 text-center text-sm text-muted-foreground">
        © {currentYear !== null ? currentYear : new Date().getFullYear()} Walled Garden. All rights reserved.
      </footer>

      <Dialog open={showVaultPasswordDialog} onOpenChange={(isOpenDialog) => {
        if (!isOpenDialog) {
          setShowVaultPasswordDialog(false);
          vaultPasswordForm.reset();
        }
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center">
                <KeyRound className="mr-2 h-6 w-6 text-primary"/>
                Unlock Seed Vault
            </DialogTitle>
            <DialogDescription>
              Enter your vault password to access vaulted seeds.
            </DialogDescription>
          </DialogHeader>
          <Form {...vaultPasswordForm}>
            <form onSubmit={vaultPasswordForm.handleSubmit(handleVaultUnlockSubmit)} className="space-y-4 pt-4">
              <FormField
                control={vaultPasswordForm.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Vault Password</FormLabel>
                    <FormControl>
                      <Input 
                        type="password"
                        placeholder="Enter vault password" 
                        {...field} 
                        disabled={isVaultPasswordSubmitting}
                       />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => {
                    setShowVaultPasswordDialog(false);
                    vaultPasswordForm.reset();
                }} disabled={isVaultPasswordSubmitting}>
                  Cancel
                </Button>
                <Button type="submit" className="bg-primary hover:bg-primary/90" disabled={isVaultPasswordSubmitting}>
                  {isVaultPasswordSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Unlocking...</> : 'Unlock Vault'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

    </div>
  );
}

    