import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { login, continueAsGuest } from "./actions";
import { Sparkles, ArrowRight } from "lucide-react";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const params = await searchParams;
  
  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4 bg-muted/20">
      <div className="mb-8 flex items-center justify-center gap-2">
        <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-bold text-xl">V</div>
        <span className="text-2xl font-bold tracking-tight">VEYRIVO AI</span>
      </div>

      <Card className="w-full max-w-md shadow-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl text-center">Sign in</CardTitle>
          <CardDescription className="text-center">
            Enter your credentials or explore instantly with guest access
          </CardDescription>
        </CardHeader>
        <form>
          <CardContent className="space-y-4">
            {params?.message && (
              <div className="p-3 bg-destructive/10 text-destructive text-sm rounded-md text-center border border-destructive/20">
                {params.message}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" placeholder="m@example.com" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" required />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button className="w-full" type="submit" formAction={login}>Sign In</Button>

            <div className="relative w-full my-1">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-2 text-muted-foreground font-medium">Or</span>
              </div>
            </div>

            <Button
              className="w-full border-primary/20 hover:border-primary/50 hover:bg-primary/5 text-foreground font-medium flex items-center justify-center gap-2 h-11"
              type="submit"
              variant="outline"
              formNoValidate
              formAction={continueAsGuest}
            >
              <Sparkles className="h-4 w-4 text-primary" />
              <span>Continue as Guest</span>
              <ArrowRight className="h-4 w-4 ml-auto text-muted-foreground" />
            </Button>
            <p className="text-[12px] text-muted-foreground text-center -mt-2">
              Instant access to AI mock interviews with no login required
            </p>

            <div className="text-center text-sm pt-2 border-t w-full">
              Don&apos;t have an account?{" "}
              <Link href="/signup" className="underline underline-offset-4 font-medium text-primary">
                Sign up
              </Link>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
