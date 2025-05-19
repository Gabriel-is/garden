import type { ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Logo } from "@/components/icons/Logo";

interface AuthCardProps {
  title: string;
  description: string;
  children: ReactNode;
  footerContent?: ReactNode;
}

export function AuthCard({ title, description, children, footerContent }: AuthCardProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="text-center">
          <div className="mb-4 flex justify-center">
            <Logo size={48} />
          </div>
          <CardTitle className="text-3xl font-bold text-primary">Walled Garden</CardTitle>
          <CardDescription className="text-muted-foreground">{description}</CardDescription>
        </CardHeader>
        <CardContent>
          {children}
          {footerContent && <div className="mt-6 text-center text-sm">{footerContent}</div>}
        </CardContent>
      </Card>
    </div>
  );
}
