"use client";

import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';

export function useCopyToClipboard() {
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const copy = async (text: string) => {
    if (!navigator?.clipboard) {
      toast({
        title: 'Error',
        description: 'Clipboard API not available in this browser.',
        variant: 'destructive',
      });
      return false;
    }

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast({
        title: 'Success!',
        description: 'Password copied to clipboard.',
      });
      setTimeout(() => {
        setCopied(false);
      }, 2000); // Reset copied state after 2 seconds
      return true;
    } catch (error) {
      console.error('Failed to copy text: ', error);
      toast({
        title: 'Error',
        description: 'Failed to copy password.',
        variant: 'destructive',
      });
      setCopied(false);
      return false;
    }
  };

  return { copied, copy };
}
