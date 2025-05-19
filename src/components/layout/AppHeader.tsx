
"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/icons/Logo';
import { authService, type StoredUser } from '@/lib/authService';
import { LogOut, User as UserIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ThemeToggle } from './ThemeToggle';

const HOW_IT_WORKS_CLICKED_KEY = 'walledGarden.hasClickedHowItWorks';

export function AppHeader() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<StoredUser | null>(null);
  const [hasMounted, setHasMounted] = useState(false);
  const [showHowItWorksHint, setShowHowItWorksHint] = useState(false);

  useEffect(() => {
    setHasMounted(true);
    setCurrentUser(authService.getCurrentUser());
    if (typeof window !== 'undefined') {
      const hasClicked = localStorage.getItem(HOW_IT_WORKS_CLICKED_KEY);
      setShowHowItWorksHint(hasClicked !== 'true');
    }
  }, []);

  const handleLogout = () => {
    authService.logout();
    setCurrentUser(null);
    router.push('/'); 
    router.refresh();
  };

  const handleHowItWorksClick = () => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(HOW_IT_WORKS_CLICKED_KEY, 'true');
    }
    setShowHowItWorksHint(false);
  };

  const getInitials = (name: string | undefined) => {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
  };

  const isAuthenticated = hasMounted && currentUser;

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-16 max-w-screen-2xl items-center justify-between">
        <Link href={isAuthenticated ? "/dashboard" : "/"} className="flex items-center space-x-2">
          <Logo size={28} suppressHydrationWarning />
          <span className="text-xl font-bold text-primary">Walled Garden</span>
        </Link>
        <div className="flex items-center space-x-2 sm:space-x-4">
          <Popover open={showHowItWorksHint} onOpenChange={(isOpenValue) => {
             if (!isOpenValue && showHowItWorksHint) { 
              setShowHowItWorksHint(false);
            }
          }}>
            <PopoverTrigger asChild>
               <Link href="/how-it-works">
                <Button
                  onClick={handleHowItWorksClick}
                  className="shadow-sm" // Changed: Use default variant and add shadow
                >
                  Overview
                </Button>
              </Link>
            </PopoverTrigger>
            {showHowItWorksHint && (
              <PopoverContent side="bottom" align="center" className="w-auto p-3 shadow-lg bg-accent text-accent-foreground">
                <div className="flex items-center space-x-2">
                  <span className="font-semibold">New to Walled Garden? Start here!</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="transform -rotate-45">
                    <path d="M12 2L12 12M12 12L16 8M12 12L8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </div>
              </PopoverContent>
            )}
          </Popover>

          {hasMounted && <ThemeToggle />}

          {hasMounted && (
            <>
              {currentUser ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="relative h-10 w-10 rounded-full p-0">
                      <Avatar className="h-9 w-9 border border-primary/30">
                        {currentUser.profilePictureUrl ? (
                          <AvatarImage src={currentUser.profilePictureUrl} alt={currentUser.name || "User"} />
                        ) : null}
                        <AvatarFallback className="bg-primary/20 text-primary font-semibold">
                          {getInitials(currentUser.name)}
                        </AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-56" align="end" forceMount>
                    <DropdownMenuLabel className="font-normal">
                      <div className="flex flex-col space-y-1">
                        <p className="text-sm font-medium leading-none">{currentUser.name}</p>
                        <p className="text-xs leading-none text-muted-foreground">
                          {currentUser.email}
                        </p>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild className="cursor-pointer">
                      <Link href="/profile">
                        <UserIcon className="mr-2 h-4 w-4" />
                        <span>Profile</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleLogout} className="cursor-pointer text-destructive focus:text-destructive focus:bg-destructive/10">
                      <LogOut className="mr-2 h-4 w-4" />
                      Logout
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Link href="/login">
                  <Button variant="outline" className="border-primary text-primary hover:bg-primary/5">Login</Button>
                </Link>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
}
