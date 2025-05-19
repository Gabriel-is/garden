import { ShieldCheck } from 'lucide-react';
import { cn } from "@/lib/utils"; // Assuming cn is available

interface LogoProps {
  size?: number;
  className?: string;
}

export function Logo({ size = 24, className }: LogoProps) {
  return <ShieldCheck className={cn("text-primary", className)} size={size} suppressHydrationWarning />;
}
