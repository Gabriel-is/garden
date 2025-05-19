
"use client";

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { authService } from '@/lib/authService';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, ShieldCheck, ShieldAlert, Home, LogIn } from 'lucide-react';
import { AppHeader } from '@/components/layout/AppHeader'; // Optional: for consistent header

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token');
  const [verificationStatus, setVerificationStatus] = useState<'pending' | 'success' | 'error'>('pending');
  const [message, setMessage] = useState('Verifying your email...');

  useEffect(() => {
    if (token) {
      authService.verifyEmail(token).then(result => {
        if (result.success) {
          setVerificationStatus('success');
          setMessage(result.message);
        } else {
          setVerificationStatus('error');
          setMessage(result.message || 'Failed to verify email.');
        }
      });
    } else {
      setVerificationStatus('error');
      setMessage('No verification token provided. Please use the link from your email.');
    }
  }, [token]);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader /> 
      <main className="flex-grow container mx-auto px-4 py-12 flex items-center justify-center">
        <Card className="w-full max-w-md shadow-xl">
          <CardHeader className="text-center">
            {verificationStatus === 'pending' && <Loader2 className="mx-auto h-12 w-12 animate-spin text-primary mb-4" />}
            {verificationStatus === 'success' && <ShieldCheck className="mx-auto h-12 w-12 text-green-500 mb-4" />}
            {verificationStatus === 'error' && <ShieldAlert className="mx-auto h-12 w-12 text-destructive mb-4" />}
            <CardTitle className="text-2xl">Email Verification</CardTitle>
          </CardHeader>
          <CardContent className="text-center space-y-6">
            <p className="text-muted-foreground">{message}</p>
            {verificationStatus === 'success' && (
              <div className="space-y-3">
                <Button onClick={() => router.push('/dashboard')} className="w-full">
                  <Home className="mr-2 h-4 w-4" /> Go to Dashboard
                </Button>
                 <p className="text-xs text-muted-foreground">If you are not automatically redirected, click above.</p>
              </div>
            )}
            {verificationStatus === 'error' && (
              <div className="space-y-3">
                 <Button onClick={() => router.push('/profile')} variant="outline" className="w-full">
                   Go to Profile to Resend
                </Button>
                <Button onClick={() => router.push('/login')} className="w-full">
                  <LogIn className="mr-2 h-4 w-4" /> Go to Login
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}


export default function VerifyEmailPage() {
  // Suspense is required by Next.js App Router when using useSearchParams
  return (
    <Suspense fallback={<div className="flex h-screen w-screen items-center justify-center"><Loader2 className="h-12 w-12 animate-spin text-primary" /></div>}>
      <VerifyEmailContent />
    </Suspense>
  );
}
