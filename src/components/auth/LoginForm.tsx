
"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { authService, type StoredUser } from '@/lib/authService';
import { Mail, Lock, ShieldCheck, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose
} from '@/components/ui/dialog';


const loginSchema = z.object({
  email: z.string().email({ message: 'Invalid email address.' }),
  password: z.string().min(1, { message: 'Password is required.' }),
});

const twoFactorSchema = z.object({
  token: z.string().min(6, {message: "Token must be 6 digits."}).max(6, {message: "Token must be 6 digits."}),
});

const forgotPasswordSchema = z.object({
  email: z.string().email({ message: "Please enter a valid email address."}),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type TwoFactorFormValues = z.infer<typeof twoFactorSchema>;
type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export function LoginForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [isForgotPasswordLoading, setIsForgotPasswordLoading] = useState(false);
  const [showTwoFactorDialog, setShowTwoFactorDialog] = useState(false);
  const [showForgotPasswordDialog, setShowForgotPasswordDialog] = useState(false);
  const [currentUserFor2FA, setCurrentUserFor2FA] = useState<StoredUser | null>(null);

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const twoFactorForm = useForm<TwoFactorFormValues>({
    resolver: zodResolver(twoFactorSchema),
    defaultValues: { token: '' },
  });

  const forgotPasswordForm = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  async function onLoginSubmit(data: LoginFormValues) {
    setIsLoading(true);
    const result = await authService.login(data.email, data.password);
    setIsLoading(false);

    if (result.success) {
      if (result.twoFactorRequired && result.user) {
        setCurrentUserFor2FA(result.user);
        setShowTwoFactorDialog(true);
        toast({ title: 'Login Step 1 Complete', description: result.message });
      } else {
        toast({ title: 'Login Successful', description: 'Redirecting to dashboard...' });
        router.push('/dashboard');
        router.refresh();
      }
    } else {
      toast({
        title: 'Login Failed',
        description: result.message,
        variant: 'destructive',
      });
    }
  }

  async function onTwoFactorSubmit(data: TwoFactorFormValues) {
    if (!currentUserFor2FA?.id) {
        toast({ title: 'Error', description: 'User context lost for 2FA.', variant: 'destructive' });
        setShowTwoFactorDialog(false);
        return;
    }
    setIsLoading(true);
    const result = await authService.verifyTwoFactorToken(currentUserFor2FA.id, data.token);
    setIsLoading(false);

    if (result.success) {
      setShowTwoFactorDialog(false);
      toast({ title: 'Login Successful', description: 'Redirecting to dashboard...' });
      router.push('/dashboard');
      router.refresh();
    } else {
      toast({
        title: '2FA Failed',
        description: result.message,
        variant: 'destructive',
      });
       twoFactorForm.reset(); 
    }
  }

  async function onForgotPasswordSubmit(data: ForgotPasswordFormValues) {
    setIsForgotPasswordLoading(true);
    const result = await authService.requestPasswordReset(data.email);
    setIsForgotPasswordLoading(false);
    
    toast({
      title: "Request Submitted", // Keep this title generic
      description: result.message, // This message is already generic
      duration: 7000,
    });
    setShowForgotPasswordDialog(false);
    forgotPasswordForm.reset();
  }


  return (
    <>
      <Form {...loginForm}>
        <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-6">
          <FormField
            control={loginForm.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <FormControl>
                    <Input type="email" placeholder="you@example.com" {...field} className="pl-10" disabled={isLoading} />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={loginForm.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Password</FormLabel>
                 <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <FormControl>
                    <Input type="password" placeholder="••••••••" {...field} className="pl-10" disabled={isLoading} />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" className="w-full bg-primary hover:bg-primary/90" disabled={isLoading}>
            {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Logging in...</> : 'Login'}
          </Button>
        </form>
      </Form>

      <div className="mt-4 text-center text-sm">
        <Button variant="link" onClick={() => setShowForgotPasswordDialog(true)} className="p-0 h-auto font-normal text-primary hover:underline">
          Forgot password
        </Button>
      </div>

      {/* Two Factor Auth Dialog */}
      <Dialog open={showTwoFactorDialog} onOpenChange={(isOpen) => {
          if (!isOpen) { 
              authService.logout(); 
              setCurrentUserFor2FA(null);
          }
          setShowTwoFactorDialog(isOpen);
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center">
              <ShieldCheck className="mr-2 h-6 w-6 text-primary" />
              Two-Factor Authentication
            </DialogTitle>
            <DialogDescription>
              Enter the 6-digit code from your authenticator app.
            </DialogDescription>
          </DialogHeader>
          <Form {...twoFactorForm}>
            <form onSubmit={twoFactorForm.handleSubmit(onTwoFactorSubmit)} className="space-y-4 pt-4">
              <FormField
                control={twoFactorForm.control}
                name="token"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Authentication Code</FormLabel>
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
                    setShowTwoFactorDialog(false);
                    authService.logout(); 
                    setCurrentUserFor2FA(null);
                }} disabled={isLoading}>
                  Cancel
                </Button>
                <Button type="submit" className="bg-primary hover:bg-primary/90" disabled={isLoading}>
                  {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Verifying...</> : 'Verify Code'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Forgot Password Dialog */}
      <Dialog open={showForgotPasswordDialog} onOpenChange={(isOpen) => {
          if (!isOpen) forgotPasswordForm.reset();
          setShowForgotPasswordDialog(isOpen);
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Forgot Password</DialogTitle>
            <DialogDescription>
              Enter your primary or recovery email address below. If an account is associated with it and it's verified, we'll send a password reset link.
            </DialogDescription>
          </DialogHeader>
          <Form {...forgotPasswordForm}>
            <form onSubmit={forgotPasswordForm.handleSubmit(onForgotPasswordSubmit)} className="space-y-4 pt-4">
              <FormField
                control={forgotPasswordForm.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email Address</FormLabel>
                     <div className="relative">
                        <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <FormControl>
                        <Input 
                            type="email" 
                            placeholder="Enter your email" 
                            {...field} 
                            className="pl-10"
                            disabled={isForgotPasswordLoading}
                        />
                        </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setShowForgotPasswordDialog(false)} disabled={isForgotPasswordLoading}>
                  Cancel
                </Button>
                <Button type="submit" className="bg-primary hover:bg-primary/90" disabled={isForgotPasswordLoading}>
                  {isForgotPasswordLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending...</> : 'Send Reset Link'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
}


    