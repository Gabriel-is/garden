
"use client";

import type { ChangeEvent } from 'react';
import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

import { AppHeader } from '@/components/layout/AppHeader';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { authService, type StoredUser } from '@/lib/authService';
import { UserCircle, Mail, Edit3, Save, Loader2, UploadCloud, ShieldCheck, ShieldAlert, Send, X, Info, MailWarning, KeyRound } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Separator } from '@/components/ui/separator';


const profileFormSchema = z.object({
  name: z.string().min(2, { message: "Username must be at least 2 characters." }).max(50, { message: "Username cannot exceed 50 characters." }),
  email: z.string().email({ message: "Invalid email address." }),
  recoveryEmail: z.string().email({ message: "Invalid recovery email address." }).nullable().or(z.literal('')).optional(),
});
type ProfileFormValues = z.infer<typeof profileFormSchema>;

export default function ProfilePage() {
  const router = useRouter();
  const { toast } = useToast();
  const [currentUser, setCurrentUser] = useState<StoredUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSendingResetLink, setIsSendingResetLink] = useState(false);
  const [isSendingPrimaryVerification, setIsSendingPrimaryVerification] = useState(false);
  const [isSendingRecoveryVerification, setIsSendingRecoveryVerification] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [showPrimaryVerificationToken, setShowPrimaryVerificationToken] = useState<string | null>(null);
  const [showRecoveryVerificationToken, setShowRecoveryVerificationToken] = useState<string | null>(null);

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      name: '',
      email: '',
      recoveryEmail: '',
    },
  });

  const fetchCurrentUser = useCallback(() => {
    const user = authService.getCurrentUser();
    if (!user) {
      router.replace('/login');
    } else {
      setCurrentUser(user);
      profileForm.reset({ name: user.name, email: user.email, recoveryEmail: user.recoveryEmail || '' });
      if (user.profilePictureUrl) {
        setImagePreview(user.profilePictureUrl);
      }
      setIsLoading(false);
    }
  }, [router, profileForm]);

  useEffect(() => {
    fetchCurrentUser();
  }, [fetchCurrentUser]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) { // 2MB limit
        toast({
          title: "Image Too Large",
          description: "Please select an image smaller than 2MB.",
          variant: "destructive",
        });
        return;
      }
      if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
        toast({
          title: "Invalid File Type",
          description: "Please select a JPG, PNG, GIF or WEBP image.",
          variant: "destructive",
        });
        return;
      }
      setSelectedFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const onProfileSubmit = async (data: ProfileFormValues) => {
    if (!currentUser) return;
    setIsSavingProfile(true);
    setShowPrimaryVerificationToken(null); 
    setShowRecoveryVerificationToken(null);

    const updates: { name?: string; email?: string; profilePictureUrl?: string | null; recoveryEmail?: string | null } = {};
    let primaryEmailChanged = false;
    let recoveryEmailChangedOrSet = false;

    if (data.name !== currentUser.name) updates.name = data.name;
    if (data.email !== currentUser.email) {
      updates.email = data.email;
      primaryEmailChanged = true;
    }
    
    const newRecoveryEmail = data.recoveryEmail === '' ? null : data.recoveryEmail;
    if (newRecoveryEmail !== currentUser.recoveryEmail) {
        updates.recoveryEmail = newRecoveryEmail;
        recoveryEmailChangedOrSet = true;
    }

    if (imagePreview && imagePreview !== currentUser.profilePictureUrl) {
         updates.profilePictureUrl = imagePreview;
    }

    if (Object.keys(updates).length === 0 && !selectedFile) { 
      toast({ title: "No Changes", description: "No changes were detected." });
      setIsSavingProfile(false);
      return;
    }
    
    if (selectedFile && !updates.profilePictureUrl && imagePreview) {
        updates.profilePictureUrl = imagePreview;
    }

    const result = await authService.updateUserProfile(currentUser.id, updates);
    setIsSavingProfile(false);

    if (result.success && result.updatedUser) {
      toast({ title: "Profile Updated", description: "Your profile has been successfully updated." });
      setCurrentUser(result.updatedUser); 
      profileForm.reset({ name: result.updatedUser.name, email: result.updatedUser.email, recoveryEmail: result.updatedUser.recoveryEmail || '' }); 
      if (result.updatedUser.profilePictureUrl) {
        setImagePreview(result.updatedUser.profilePictureUrl);
      } else {
        setImagePreview(null);
      }
      setSelectedFile(null); 

      if (primaryEmailChanged && !result.updatedUser.isEmailVerified) {
        toast({
          title: "Primary Email Changed",
          description: "Your primary email address has changed. Please verify your new email (check console for link/token).",
          duration: 7000,
        });
      }
      if (recoveryEmailChangedOrSet && result.updatedUser.recoveryEmail && !result.updatedUser.isRecoveryEmailVerified) {
         toast({
          title: "Recovery Email Updated",
          description: "Your recovery email address has been updated. Please verify it (check console for link/token).",
          duration: 7000,
        });
      }

    } else {
      toast({
        title: "Update Failed",
        description: result.message || "Could not update profile.",
        variant: "destructive",
      });
    }
  };
  
  const handleSendPasswordReset = async () => {
    if (!currentUser) return;
    setIsSendingResetLink(true);
    const result = await authService.requestPasswordReset(currentUser.email);
    setIsSendingResetLink(false);
    toast({
      title: "Password Reset Requested",
      description: result.message, // This message is generic: "If an account with this email..."
      duration: 7000,
    });
  };

  const handleResendPrimaryVerificationEmail = async () => {
    if (!currentUser) return;
    setIsSendingPrimaryVerification(true);
    setShowPrimaryVerificationToken(null);
    const result = await authService.sendVerificationEmail(currentUser.id);
    setIsSendingPrimaryVerification(false);
    if (result.success && result.verificationToken) {
      toast({
        title: "Primary Verification Email Sent",
        description: "A new verification link has been sent (check console).",
      });
      setShowPrimaryVerificationToken(result.verificationToken); 
    } else {
      toast({
        title: "Failed to Send Primary Verification",
        description: result.message || "Could not send verification email.",
        variant: "destructive",
      });
    }
  };

  const handleResendRecoveryVerificationEmail = async () => {
    if (!currentUser || !currentUser.recoveryEmail) return;
    setIsSendingRecoveryVerification(true);
    setShowRecoveryVerificationToken(null);
    const result = await authService.sendRecoveryVerificationEmail(currentUser.id);
    setIsSendingRecoveryVerification(false);
    if (result.success && result.verificationToken) {
      toast({
        title: "Recovery Verification Email Sent",
        description: "A new verification link for your recovery email has been sent (check console).",
      });
      setShowRecoveryVerificationToken(result.verificationToken);
    } else {
      toast({
        title: "Failed to Send Recovery Verification",
        description: result.message || "Could not send recovery verification email.",
        variant: "destructive",
      });
    }
  };

  if (isLoading || !currentUser) {
    return (
      <>
        <AppHeader />
        <div className="flex-grow container mx-auto px-4 py-8 flex justify-center">
          <Card className="w-full max-w-2xl">
            <CardHeader>
              <Skeleton className="h-8 w-48 mb-2" />
              <Skeleton className="h-4 w-64" />
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex flex-col items-center space-y-4">
                <Skeleton className="h-32 w-32 rounded-full" />
                <Skeleton className="h-8 w-40" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-10 w-full" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-10 w-full" />
              </div>
               <div className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-10 w-full" />
              </div>
            </CardContent>
            <CardFooter>
              <Skeleton className="h-10 w-32" />
            </CardFooter>
          </Card>
        </div>
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 py-8 flex justify-center">
        <div className="w-full max-w-2xl space-y-8">
          {/* Profile Details Card */}
          <Card className="shadow-xl relative">
            <CardHeader className="flex flex-row justify-between items-start">
              <div>
                  <CardTitle className="text-3xl font-semibold text-primary">User Profile</CardTitle>
                  <CardDescription>Manage your account details and preferences.</CardDescription>
              </div>
              <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => router.push('/dashboard')}
                  aria-label="Close profile"
                  className="absolute top-4 right-4 text-muted-foreground hover:text-foreground"
              >
                  <X className="h-6 w-6" />
              </Button>
            </CardHeader>
            <Form {...profileForm}>
              <form onSubmit={profileForm.handleSubmit(onProfileSubmit)}>
                <CardContent className="space-y-8 pt-6">
                  <div className="flex flex-col items-center space-y-4">
                    <div className="relative h-32 w-32 rounded-full overflow-hidden border-2 border-primary/50 shadow-md bg-muted">
                      {imagePreview ? (
                        <Image src={imagePreview} alt="Profile Preview" layout="fill" objectFit="cover" unoptimized={imagePreview.startsWith('data:image')}/>
                      ) : (
                        <UserCircle className="h-full w-full text-muted-foreground p-2" />
                      )}
                    </div>
                    <FormField
                      name="profilePicture" 
                      control={profileForm.control} 
                      render={() => (
                         <FormItem className="flex flex-col items-center">
                          <FormLabel htmlFor="profile-picture-upload" className={cn(buttonVariants({ variant: "outline", size:"sm" }), "cursor-pointer")}>
                              <UploadCloud className="mr-2 h-4 w-4" /> Change Picture
                          </FormLabel>
                          <FormControl>
                              <Input
                                  id="profile-picture-upload"
                                  type="file"
                                  accept="image/jpeg,image/png,image/gif,image/webp"
                                  className="sr-only" 
                                  onChange={handleFileChange}
                                  disabled={isSavingProfile}
                              />
                          </FormControl>
                          <FormMessage />
                          <p className="text-xs text-muted-foreground mt-1">Max 2MB. JPG, PNG, GIF, WEBP.</p>
                         </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={profileForm.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-lg">Username</FormLabel>
                        <div className="relative">
                          <Edit3 className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                          <FormControl>
                            <Input placeholder="Your username" {...field} className="pl-10 text-base h-12" disabled={isSavingProfile} />
                          </FormControl>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={profileForm.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center justify-between">
                          <FormLabel className="text-lg">Primary Email Address</FormLabel>
                          {currentUser.isEmailVerified ? (
                              <span className="text-xs text-green-600 flex items-center bg-green-100 px-2 py-1 rounded-full">
                                  <ShieldCheck className="mr-1 h-4 w-4" /> Verified
                              </span>
                          ) : (
                              <span className="text-xs text-red-600 flex items-center bg-red-100 px-2 py-1 rounded-full">
                                  <ShieldAlert className="mr-1 h-4 w-4" /> Not Verified
                              </span>
                          )}
                        </div>
                         <div className="relative">
                          <Mail className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                          <FormControl>
                            <Input type="email" placeholder="you@example.com" {...field} className="pl-10 text-base h-12" disabled={isSavingProfile} />
                          </FormControl>
                        </div>
                        <FormMessage />
                        {!currentUser.isEmailVerified && (
                          <div className="mt-2">
                            <Button 
                              type="button" 
                              variant="outline" 
                              size="sm" 
                              onClick={handleResendPrimaryVerificationEmail} 
                              disabled={isSendingPrimaryVerification || isSavingProfile}
                            >
                              {isSendingPrimaryVerification ? 
                                <><Loader2 className="mr-2 h-4 w-4 animate-spin"/> Sending...</> : 
                                <><Send className="mr-2 h-4 w-4"/> Resend Verification Email</>
                              }
                            </Button>
                            {showPrimaryVerificationToken && (
                              <Alert variant="default" className="mt-3 text-xs">
                                  <Info className="h-4 w-4" />
                                  <AlertTitle>Primary Verification Token (for testing)</AlertTitle>
                                  <AlertDescription className="break-all">
                                      <p>Normally, you&apos;d click a link in your email. For this prototype, use this token:</p>
                                      <code className="font-mono bg-muted p-1 rounded">{showPrimaryVerificationToken}</code>
                                      <p>Or go to: <code className="font-mono bg-muted p-1 rounded">{`/verify-email?token=${showPrimaryVerificationToken}`}</code></p>
                                  </AlertDescription>
                              </Alert>
                            )}
                          </div>
                        )}
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={profileForm.control}
                    name="recoveryEmail"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center justify-between">
                          <FormLabel className="text-lg">Recovery Email Address (Optional)</FormLabel>
                           {currentUser.recoveryEmail && (
                              currentUser.isRecoveryEmailVerified ? (
                                  <span className="text-xs text-green-600 flex items-center bg-green-100 px-2 py-1 rounded-full">
                                      <ShieldCheck className="mr-1 h-4 w-4" /> Verified
                                  </span>
                              ) : (
                                  <span className="text-xs text-red-600 flex items-center bg-red-100 px-2 py-1 rounded-full">
                                      <ShieldAlert className="mr-1 h-4 w-4" /> Not Verified
                                  </span>
                              )
                           )}
                        </div>
                         <div className="relative">
                          <MailWarning className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                          <FormControl>
                            <Input 
                              type="email" 
                              placeholder="recovery@example.com (optional)" 
                              {...field} 
                              value={field.value ?? ''} 
                              className="pl-10 text-base h-12" 
                              disabled={isSavingProfile} />
                          </FormControl>
                        </div>
                        <FormMessage />
                        {currentUser.recoveryEmail && !currentUser.isRecoveryEmailVerified && (
                          <div className="mt-2">
                            <Button 
                              type="button" 
                              variant="outline" 
                              size="sm" 
                              onClick={handleResendRecoveryVerificationEmail} 
                              disabled={isSendingRecoveryVerification || isSavingProfile}
                            >
                              {isSendingRecoveryVerification ? 
                                <><Loader2 className="mr-2 h-4 w-4 animate-spin"/> Sending...</> : 
                                <><Send className="mr-2 h-4 w-4"/> Resend Recovery Verification</>
                              }
                            </Button>
                            {showRecoveryVerificationToken && (
                              <Alert variant="default" className="mt-3 text-xs">
                                  <Info className="h-4 w-4" />
                                  <AlertTitle>Recovery Verification Token (for testing)</AlertTitle>
                                  <AlertDescription className="break-all">
                                      <p>Use this token for recovery email verification:</p>
                                      <code className="font-mono bg-muted p-1 rounded">{showRecoveryVerificationToken}</code>
                                      <p>Or go to: <code className="font-mono bg-muted p-1 rounded">{`/verify-recovery-email?token=${showRecoveryVerificationToken}`}</code></p>
                                  </AlertDescription>
                              </Alert>
                            )}
                          </div>
                        )}
                        {!currentUser.recoveryEmail && (
                            <p className="text-xs text-muted-foreground mt-1">Adding a verified recovery email can help you regain access if you lose your main account credentials.</p>
                        )}
                      </FormItem>
                    )}
                  />
                </CardContent>
                <CardFooter className="border-t pt-6">
                  <Button type="submit" className="w-full sm:w-auto text-lg py-3 bg-primary hover:bg-primary/90" disabled={isSavingProfile || (!profileForm.formState.isDirty && !selectedFile)}>
                    {isSavingProfile ? (
                      <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Saving Profile...</>
                    ) : (
                      <><Save className="mr-2 h-5 w-5" /> Save Profile Changes</>
                    )}
                  </Button>
                </CardFooter>
              </form>
            </Form>
          </Card>

          {/* Change Password Card - Updated Flow */}
          <Card className="shadow-xl">
            <CardHeader>
              <CardTitle className="text-2xl font-semibold text-primary flex items-center">
                <KeyRound className="mr-2 h-6 w-6"/> Change Password
              </CardTitle>
              <CardDescription>To change your password, we&apos;ll send a secure reset link to your primary email address ({currentUser.email}). Follow the instructions in the email to set a new password.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button 
                onClick={handleSendPasswordReset} 
                className="w-full text-lg py-3 bg-primary hover:bg-primary/90" 
                disabled={isSendingResetLink}
              >
                {isSendingResetLink ? (
                  <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Sending Link...</>
                ) : (
                  <><Send className="mr-2 h-5 w-5" /> Send Password Reset Link</>
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}

    