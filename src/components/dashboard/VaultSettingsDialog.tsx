
"use client";

import type { FC } from 'react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { authService, type StoredUser } from '@/lib/authService';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
  DialogClose,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ShieldCheck, ShieldOff, KeyRound, Info, Loader2, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface VaultSettingsDialogProps {
  currentUser: StoredUser;
  onAuthStateChange: (updatedUser: StoredUser) => void;
  children: React.ReactNode; // For the DialogTrigger
}

const setPasswordSchema = z.object({
  newPassword: z.string().min(8, "Password must be at least 8 characters."),
  confirmPassword: z.string(),
}).refine(data => data.newPassword === data.confirmPassword, {
  message: "Passwords don't match.",
  path: ["confirmPassword"],
});
type SetPasswordFormValues = z.infer<typeof setPasswordSchema>;

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required."),
  newPassword: z.string().min(8, "New password must be at least 8 characters."),
  confirmPassword: z.string(),
}).refine(data => data.newPassword === data.confirmPassword, {
  message: "New passwords don't match.",
  path: ["confirmPassword"],
});
type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

const removePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required."),
});
type RemovePasswordFormValues = z.infer<typeof removePasswordSchema>;


export const VaultSettingsDialog: FC<VaultSettingsDialogProps> = ({ currentUser, onAuthStateChange, children }) => {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState(currentUser.vaultPasswordHash ? "change" : "set");
  const [showResetConfirmDialog, setShowResetConfirmDialog] = useState(false);

  const setPasswordForm = useForm<SetPasswordFormValues>({ resolver: zodResolver(setPasswordSchema), defaultValues: { newPassword: '', confirmPassword: '' } });
  const changePasswordForm = useForm<ChangePasswordFormValues>({ resolver: zodResolver(changePasswordSchema), defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' } });
  const removePasswordForm = useForm<RemovePasswordFormValues>({ resolver: zodResolver(removePasswordSchema), defaultValues: { currentPassword: '' } });
  
  const handleOpenChange = (open: boolean) => {
    if (!open) {
        setPasswordForm.reset();
        changePasswordForm.reset();
        removePasswordForm.reset();
    }
    // Reset active tab based on current vault password state when dialog opens
    if (open) {
        setActiveTab(currentUser.vaultPasswordHash ? "change" : "set");
    }
    setIsOpen(open);
  };

  const handleSetPassword = async (data: SetPasswordFormValues) => {
    setIsLoading(true);
    const result = await authService.setVaultPassword(currentUser.id, data.newPassword);
    setIsLoading(false);
    if (result.success && result.updatedUser) {
      toast({ title: "Success", description: result.message });
      onAuthStateChange(result.updatedUser);
      setPasswordForm.reset();
      setActiveTab("change"); // Switch to change tab as password is now set
    } else {
      toast({ title: "Error", description: result.message || "Failed to set password.", variant: "destructive" });
    }
  };

  const handleChangePassword = async (data: ChangePasswordFormValues) => {
    setIsLoading(true);
    const result = await authService.changeVaultPassword(currentUser.id, data.currentPassword, data.newPassword);
    setIsLoading(false);
    if (result.success && result.updatedUser) {
      toast({ title: "Success", description: result.message });
      onAuthStateChange(result.updatedUser);
      changePasswordForm.reset();
    } else {
      toast({ title: "Error", description: result.message || "Failed to change password.", variant: "destructive" });
      if (result.message?.toLowerCase().includes("incorrect current")) {
        changePasswordForm.setError("currentPassword", {type: "manual", message: result.message});
      }
    }
  };

  const handleRemovePassword = async (data: RemovePasswordFormValues) => {
    setIsLoading(true);
    const result = await authService.removeVaultPassword(currentUser.id, data.currentPassword);
    setIsLoading(false);
    if (result.success && result.updatedUser) {
      toast({ title: "Success", description: result.message });
      onAuthStateChange(result.updatedUser);
      removePasswordForm.reset();
      setActiveTab("set"); // Switch to set tab as password is now removed
    } else {
      toast({ title: "Error", description: result.message || "Failed to remove password.", variant: "destructive" });
       if (result.message?.toLowerCase().includes("incorrect")) {
        removePasswordForm.setError("currentPassword", {type: "manual", message: result.message});
      }
    }
  };

  const handleResetPassword = async () => {
    setShowResetConfirmDialog(false); // Close confirmation first
    setIsLoading(true);
    const result = await authService.resetVaultPassword(currentUser.id);
    setIsLoading(false);
    if (result.success && result.updatedUser) {
      toast({ title: "Success", description: result.message });
      onAuthStateChange(result.updatedUser);
      setActiveTab("set"); // Switch to set tab as password is now removed
    } else {
      toast({ title: "Error", description: result.message || "Failed to reset password.", variant: "destructive" });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center">
            <KeyRound className="mr-2 h-6 w-6 text-primary" />
            Vault Password Settings
          </DialogTitle>
          <DialogDescription>
            Manage the password for your seed vault. The vault protects your archived seeds.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full pt-2">
          <TabsList className="grid w-full grid-cols-2">
            {currentUser.vaultPasswordHash ? (
              <>
                <TabsTrigger value="change">Change Password</TabsTrigger>
                <TabsTrigger value="remove">Remove Password</TabsTrigger>
              </>
            ) : (
              <TabsTrigger value="set" className="col-span-2">Set Password</TabsTrigger>
            )}
          </TabsList>

          {/* Set Password Tab */}
          <TabsContent value="set">
            <Card className="mt-4">
              <CardHeader>
                <CardTitle>Set Vault Password</CardTitle>
                <CardDescription>Create a password to secure your vault. If you forget this, you can reset it if 2FA is enabled on your account.</CardDescription>
              </CardHeader>
              <CardContent>
                {currentUser.vaultPasswordHash ? (
                     <Alert variant="default">
                        <ShieldCheck className="h-4 w-4" />
                        <AlertTitle>Vault Password Active</AlertTitle>
                        <AlertDescription>
                        Your vault is already protected. Use the &quot;Change&quot; or &quot;Remove&quot; password tabs.
                        </AlertDescription>
                    </Alert>
                ) : (
                <Form {...setPasswordForm}>
                  <form onSubmit={setPasswordForm.handleSubmit(handleSetPassword)} className="space-y-4">
                    <FormField control={setPasswordForm.control} name="newPassword" render={({ field }) => (
                      <FormItem>
                        <FormLabel>New Vault Password</FormLabel>
                        <FormControl><Input type="password" placeholder="Enter new password" {...field} disabled={isLoading} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={setPasswordForm.control} name="confirmPassword" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Confirm New Password</FormLabel>
                        <FormControl><Input type="password" placeholder="Confirm new password" {...field} disabled={isLoading} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <Button type="submit" className="w-full" disabled={isLoading}>
                        {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Setting Password...</> : <><ShieldCheck className="mr-2 h-4 w-4" /> Set Vault Password</>}
                    </Button>
                  </form>
                </Form>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Change Password Tab */}
          <TabsContent value="change">
            <Card className="mt-4">
              <CardHeader>
                <CardTitle>Change Vault Password</CardTitle>
                <CardDescription>Update your existing vault password.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                 {!currentUser.vaultPasswordHash ? (
                     <Alert variant="destructive">
                        <ShieldOff className="h-4 w-4" />
                        <AlertTitle>No Vault Password Set</AlertTitle>
                        <AlertDescription>
                        Please set a vault password first using the &quot;Set Password&quot; tab.
                        </AlertDescription>
                    </Alert>
                ) : (
                <Form {...changePasswordForm}>
                  <form onSubmit={changePasswordForm.handleSubmit(handleChangePassword)} className="space-y-4">
                    <FormField control={changePasswordForm.control} name="currentPassword" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Current Vault Password</FormLabel>
                        <FormControl><Input type="password" placeholder="Enter current password" {...field} disabled={isLoading} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={changePasswordForm.control} name="newPassword" render={({ field }) => (
                      <FormItem>
                        <FormLabel>New Vault Password</FormLabel>
                        <FormControl><Input type="password" placeholder="Enter new password" {...field} disabled={isLoading} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={changePasswordForm.control} name="confirmPassword" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Confirm New Password</FormLabel>
                        <FormControl><Input type="password" placeholder="Confirm new password" {...field} disabled={isLoading} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <Button type="submit" className="w-full" disabled={isLoading}>
                        {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Changing Password...</> : <><KeyRound className="mr-2 h-4 w-4" /> Change Vault Password</>}
                    </Button>
                  </form>
                </Form>
                )}
                 {currentUser.vaultPasswordHash && (
                  <div className="pt-4 border-t">
                    <FormLabel className="text-sm font-medium">Forgot Vault Password?</FormLabel>
                    <p className="text-xs text-muted-foreground mb-2">
                      If 2FA is enabled on your account, you can reset (remove) your vault password.
                    </p>
                    <Button 
                        variant="outline" 
                        className="w-full text-destructive border-destructive hover:bg-destructive/10"
                        onClick={() => setShowResetConfirmDialog(true)}
                        disabled={isLoading || !currentUser.isTwoFactorEnabled}
                    >
                        <Trash2 className="mr-2 h-4 w-4" /> Reset Vault Password
                    </Button>
                    {!currentUser.isTwoFactorEnabled && (
                        <p className="mt-1 text-xs text-red-500">Enable 2FA on your account to use this feature.</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Remove Password Tab */}
          <TabsContent value="remove">
            <Card className="mt-4">
              <CardHeader>
                <CardTitle>Remove Vault Password</CardTitle>
                <CardDescription>This will make your vault accessible without a password. This is less secure.</CardDescription>
              </CardHeader>
              <CardContent>
                {!currentUser.vaultPasswordHash ? (
                     <Alert variant="destructive">
                        <ShieldOff className="h-4 w-4" />
                        <AlertTitle>No Vault Password Set</AlertTitle>
                        <AlertDescription>
                        There is no password set on your vault to remove.
                        </AlertDescription>
                    </Alert>
                ) : (
                <Form {...removePasswordForm}>
                  <form onSubmit={removePasswordForm.handleSubmit(handleRemovePassword)} className="space-y-4">
                     <FormField control={removePasswordForm.control} name="currentPassword" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Current Vault Password (to confirm)</FormLabel>
                        <FormControl><Input type="password" placeholder="Enter current password" {...field} disabled={isLoading} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <Button type="submit" variant="destructive" className="w-full" disabled={isLoading}>
                        {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Removing Password...</> : <><ShieldOff className="mr-2 h-4 w-4" /> Remove Vault Password</>}
                    </Button>
                  </form>
                </Form>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <DialogFooter className="mt-4 pt-4 border-t">
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={isLoading}>Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>

      {/* Confirmation Dialog for Resetting Vault Password */}
      <AlertDialog open={showResetConfirmDialog} onOpenChange={setShowResetConfirmDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure you want to reset your vault password?</AlertDialogTitle>
            <AlertDialogDescription>
              This action will remove your current vault password. Your vault will become accessible without a password until you set a new one. This can only be done if 2FA is enabled on your account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleResetPassword}
              disabled={isLoading}
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
            >
              {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Resetting...</> : "Yes, Reset Vault Password"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
};
