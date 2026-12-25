import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { getSafeUser } from "@/utils/supabase/server";
import { LogOut, UserCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isGuest } = await getSafeUser();

  const userEmail = user?.email ?? (isGuest ? "Guest User" : "User");
  const initial = isGuest ? "G" : userEmail.charAt(0).toUpperCase();

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Navbar */}
      <header className="sticky top-0 z-20 flex h-16 items-center gap-4 border-b bg-background/95 backdrop-blur px-4 md:px-8">
        <Link href="/dashboard" className="flex items-center gap-2 font-bold tracking-tight">
          <div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xs">V</div>
          <span className="text-primary hidden sm:inline-block">VEYRIVO AI</span>
        </Link>

        <nav className="flex items-center gap-1 md:gap-2 ml-4 md:ml-8 flex-1 overflow-x-auto no-scrollbar">
          <Link href="/dashboard" className="px-3 py-2 text-sm font-medium rounded-md hover:bg-muted transition-colors">
            Overview
          </Link>
          <Link href="/dashboard/interviews" className="px-3 py-2 text-sm font-medium rounded-md hover:bg-muted transition-colors">
            Interviews
          </Link>
          <Link href="/dashboard/practice" className="px-3 py-2 text-sm font-medium rounded-md hover:bg-muted transition-colors">
            Practice
          </Link>
          <Link href="/dashboard/performance" className="px-3 py-2 text-sm font-medium rounded-md hover:bg-muted transition-colors">
            Performance
          </Link>
        </nav>

        <div className="flex items-center gap-3 ml-auto shrink-0">
          <div className="hidden sm:flex flex-col items-end mr-1">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-medium leading-none">{isGuest ? "Guest User" : userEmail.split('@')[0]}</span>
              {isGuest && (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 bg-primary/10 text-primary border-primary/20">
                  Guest
                </Badge>
              )}
            </div>
            <span className="text-xs text-muted-foreground mt-1">
              {isGuest ? "Unsaved Session" : userEmail}
            </span>
          </div>
          <Avatar className="h-9 w-9 border border-border">
            <AvatarImage src="" alt="User" />
            <AvatarFallback className="bg-primary/10 text-primary font-medium">{initial}</AvatarFallback>
          </Avatar>
          <form action="/auth/signout" method="POST">
            <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full text-muted-foreground hover:text-foreground" title={isGuest ? "Exit Guest Mode" : "Sign out"}>
              <LogOut className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col relative">
        {children}
      </main>
    </div>
  );
}
