import { getSafeUser } from "@/utils/supabase/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Target, Calendar, BarChart2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export default async function PerformancePage() {
  const { user, supabase } = await getSafeUser();

  if (!user || !supabase) {
    return (
      <div className="space-y-8 p-4 md:p-8 pt-6 max-w-5xl mx-auto w-full">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Performance History</h1>
          <p className="text-muted-foreground mt-2">Track your scores and progress over time.</p>
        </div>
        <Card className="bg-muted/30 border-dashed">
          <CardContent className="flex flex-col items-center justify-center p-12 text-center">
            <BarChart2 className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold">Guest Mode</h3>
            <p className="text-sm text-muted-foreground max-w-md mt-1 mb-6">
              You are currently using guest access. You can take live AI mock interviews and see your score reports. To automatically record and track your history across sessions, sign in to an account.
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <Link href="/dashboard/interviews">
                <Button>Start Interview</Button>
              </Link>
              <Link href="/login">
                <Button variant="outline">Sign In</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Fetch interviews joined with reports
  const { data: history, error } = await supabase
    .from("interviews")
    .select(`
      id,
      topic,
      difficulty,
      started_at,
      reports (
        overall_score,
        summary
      )
    `)
    .eq("user_id", user.id)
    .order("started_at", { ascending: false });

  if (error) {
    console.error("Error fetching history:", error);
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Performance History</h1>
        <p className="text-muted-foreground mt-2">Track your scores and progress over time.</p>
      </div>

      {!history || history.length === 0 ? (
        <Card className="bg-muted/30 border-dashed">
          <CardContent className="flex flex-col items-center justify-center p-12 text-center">
            <BarChart2 className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold">No interviews yet</h3>
            <p className="text-sm text-muted-foreground max-w-sm mt-1">
              Complete your first practice interview to see your performance metrics and track your progress.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {history.map((item) => (
            <Card key={item.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start">
                  <div>
                    <CardTitle className="text-lg">{item.topic}</CardTitle>
                    <CardDescription className="capitalize mt-1">{item.difficulty} Level</CardDescription>
                  </div>
                  <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                    <span className="font-bold text-primary">
                      {item.reports?.[0]?.overall_score ?? "-"}
                    </span>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center text-xs text-muted-foreground mb-3">
                  <Calendar className="mr-1 h-3 w-3" />
                  {new Date(item.started_at).toLocaleDateString()}
                </div>
                <p className="text-sm text-muted-foreground line-clamp-2">
                  {item.reports?.[0]?.summary ?? "No summary available."}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
