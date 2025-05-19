
"use client";

import { useState, useEffect } from 'react'; // Added useEffect here
import { authService, type StoredUser } from '@/lib/authService';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { ShieldCheck, ShieldOff, QrCode, Loader2, Info } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  // DialogTrigger, // Not used directly if dialog is controlled by state
} from '@/components/ui/dialog';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';

const verifyTokenSchema = z.object({
  token: z.string().length(6, "Token must be 6 digits."),
});
type VerifyTokenFormValues = z.infer<typeof verifyTokenSchema>;


interface TwoFactorAuthSetupProps {
  currentUser: StoredUser;
  onAuthStateChange: (updatedUser?: StoredUser) => void; // Callback to refresh user state in parent
}

export function TwoFactorAuthSetup({ currentUser, onAuthStateChange }: TwoFactorAuthSetupProps) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [secretKey, setSecretKey] = useState<string | null>(currentUser.twoFactorSecret || null); // Initialize with current user's secret if exists
  const [showVerificationDialog, setShowVerificationDialog] = useState(false);

  const form = useForm<VerifyTokenFormValues>({
    resolver: zodResolver(verifyTokenSchema),
    defaultValues: { token: '' },
  });

  // Sync secretKey with currentUser prop if it changes (e.g., after disabling 2FA)
  useEffect(() => {
    setSecretKey(currentUser.twoFactorSecret || null);
  }, [currentUser.twoFactorSecret]);


  const handleInitiateSetup = async () => {
    setIsLoading(true);
    const result = await authService.initiateTwoFactorSetup(currentUser.id);
    setIsLoading(false);
    if (result.success && result.secret) {
      setSecretKey(result.secret); // This will be the new secret from the service
      setShowVerificationDialog(true);
      toast({ title: '2FA Setup Initiated', description: 'Scan the secret with your authenticator app.' });
    } else {
      toast({ title: 'Error', description: result.message || 'Could not initiate 2FA setup.', variant: 'destructive' });
    }
  };

  const handleConfirmSetup = async (data: VerifyTokenFormValues) => {
    setIsLoading(true);
    const result = await authService.confirmTwoFactorSetup(currentUser.id, data.token);
    setIsLoading(false);
    if (result.success) {
      toast({ title: 'Success!', description: result.message });
      setShowVerificationDialog(false);
      // Fetch the updated user from authService to ensure it has the latest 2FA status and secret
      const updatedUser = authService.getCurrentUser(); 
      if(updatedUser) onAuthStateChange(updatedUser); 
      else onAuthStateChange(); // Fallback if somehow user is null
    } else {
      toast({ title: 'Verification Failed', description: result.message, variant: 'destructive' });
      form.reset();
    }
  };
  
  const handleDisable2FA = async () => {
    // Using window.confirm for simplicity, consider a custom dialog for better UX
    if (typeof window !== 'undefined' && !window.confirm("Are you sure you want to disable Two-Factor Authentication? This will reduce your account security.")) {
      return;
    }
    setIsLoading(true);
    const result = await authService.disableTwoFactor(currentUser.id);
    setIsLoading(false);
    if (result.success) {
      toast({ title: "2FA Disabled", description: result.message });
      setSecretKey(null); // Clear local secret key state
      const updatedUser = authService.getCurrentUser();
      if(updatedUser) onAuthStateChange(updatedUser);
      else onAuthStateChange();
    } else {
      toast({ title: "Error", description: result.message || "Failed to disable 2FA.", variant: "destructive" });
    }
  };


  return (
    <Card className="w-full max-w-lg mx-auto shadow-xl mt-8">
      <CardHeader>
        <CardTitle className="flex items-center text-2xl">
          {currentUser.isTwoFactorEnabled ? 
            <ShieldCheck className="mr-2 h-6 w-6 text-green-500" /> :
            <ShieldOff className="mr-2 h-6 w-6 text-red-500" />
          }
          Two-Factor Authentication (2FA)
        </CardTitle>
        <CardDescription>
          {currentUser.isTwoFactorEnabled 
            ? "2FA is currently active on your account." 
            : "Add an extra layer of security to your account using an authenticator app."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {currentUser.isTwoFactorEnabled ? (
          <div className="space-y-4">
             <Alert variant="default" className="border-green-500">
              <ShieldCheck className="h-5 w-5 text-green-500" />
              <AlertTitle className="text-green-600">2FA is Active</AlertTitle>
              <AlertDescription>
                Your account is protected with Two-Factor Authentication.
              </AlertDescription>
            </Alert>
            <Button onClick={handleDisable2FA} variant="destructive" className="w-full" disabled={isLoading}>
              {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldOff className="mr-2 h-4 w-4" />}
              Disable 2FA
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <Alert variant="default" className="border-orange-500">
              <Info className="h-5 w-5 text-orange-500" />
              <AlertTitle className="text-orange-600">2FA is Inactive</AlertTitle>
              <AlertDescription>
                Enable 2FA to enhance your account security. You&apos;ll need an authenticator app (like Google Authenticator, Authy, etc.).
              </AlertDescription>
            </Alert>
            <Button onClick={handleInitiateSetup} className="w-full bg-primary hover:bg-primary/90" disabled={isLoading}>
              {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
              Enable 2FA
            </Button>
          </div>
        )}
      </CardContent>

      <Dialog open={showVerificationDialog} onOpenChange={(isOpenDialog) => {
          // If dialog is closed *before* successfully enabling 2FA, clear the temporary secretKey.
          // The permanent secret is only set on successful confirmation.
          if (!isOpenDialog && !currentUser.isTwoFactorEnabled) {
             setSecretKey(null); 
             // Optionally, could call a service method to clear the pending secret from backend/localStorage if it was stored there temporarily by initiateTwoFactorSetup
          }
          setShowVerificationDialog(isOpenDialog);
          form.reset(); // Reset form when dialog visibility changes
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center">
                <QrCode className="mr-2 h-6 w-6 text-primary"/>
                Configure Authenticator App
            </DialogTitle>
            <DialogDescription>
              Scan the QR code (not available in this prototype) or manually enter the secret key into your authenticator app. Then, enter the 6-digit code generated by the app.
            </DialogDescription>
          </DialogHeader>
          
          {secretKey && ( // Only show if secretKey is available
            <div className="my-4 p-3 bg-muted rounded-md">
              <Label htmlFor="secretKeyDisplay" className="text-sm font-medium">Secret Key (Manual Entry):</Label>
              <Input id="secretKeyDisplay" readOnly value={secretKey} className="mt-1 font-mono text-center tracking-wider" />
              <p className="mt-2 text-xs text-muted-foreground">
                This is a prototype. In a real app, you would also see a QR code here for easy scanning.
              </p>
            </div>
          )}

          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleConfirmSetup)} className="space-y-4">
              <FormField
                  control={form.control}
                  name="token"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Verification Code</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="123456" 
                          {...field} 
                          maxLength={6} 
                          className="text-center text-lg tracking-[0.3em]"
                          disabled={isLoading}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => {
                    setShowVerificationDialog(false);
                     // If cancelling, and 2FA not yet enabled, clear the temporary secret
                    if (!currentUser.isTwoFactorEnabled) setSecretKey(null);
                }} disabled={isLoading}>Cancel</Button>
                <Button type="submit" className="bg-primary hover:bg-primary/90" disabled={isLoading || !secretKey}>
                  {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Verifying & Enabling...</> : 'Verify & Enable 2FA'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
