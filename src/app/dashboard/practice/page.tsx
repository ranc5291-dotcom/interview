import { getSafeUser } from "@/utils/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BookOpen, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export default async function PracticePage() {
  const { user, supabase } = await getSafeUser();

  if (!user || !supabase) {
    return (
      <div className="space-y-8 p-4 md:p-8 pt-6 max-w-5xl mx-auto w-full">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Personalized Practice</h1>
          <p className="text-muted-foreground mt-2">Targeted action items generated from your past interviews.</p>
        </div>
        <Card className="bg-muted/30 border-dashed">
          <CardContent className="flex flex-col items-center justify-center p-12 text-center">
            <BookOpen className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold">Guest Practice Center</h3>
            <p className="text-sm text-muted-foreground max-w-md mt-1 mb-6">
              Personalized practice plans and improvement resources are automatically created whenever you finish a mock interview.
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

  // Fetch all learning plans from past reports
  const { data: reports, error } = await supabase
    .from("reports")
    .select("learning_plan, interviews(topic)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching reports:", error);
  }

  // Flatten learning plans
  interface LearningPlanEntry {
    topic?: string;
    action?: string;
    resource?: string;
  }

  const allPlans = (reports ?? []).flatMap((raw: unknown) => {
    const report = raw as {
      learning_plan?: unknown;
      interviews?: { topic?: string | null } | { topic?: string | null }[] | null;
    };
    const rawPlans: unknown[] = Array.isArray(report.learning_plan) ? report.learning_plan : [];
    const plans = rawPlans.filter(
      (p): p is LearningPlanEntry => typeof p === "object" && p !== null && !Array.isArray(p)
    );
    const interview = Array.isArray(report.interviews) ? report.interviews[0] : report.interviews;
    const sourceTopic = interview?.topic || "Unknown Topic";
    return plans.map((p) => ({
      ...p,
      sourceTopic,
    }));
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Personalized Practice</h1>
        <p className="text-muted-foreground mt-2">Targeted action items generated from your past interviews.</p>
      </div>

      {allPlans.length === 0 ? (
        <Card className="bg-muted/30 border-dashed">
          <CardContent className="flex flex-col items-center justify-center p-12 text-center">
            <BookOpen className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold">No study plans yet</h3>
            <p className="text-sm text-muted-foreground max-w-sm mt-1">
              Complete an interview to get a personalized learning plan based on your weak areas.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {allPlans.map((plan, i) => (
            <Card key={i}>
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="text-xs font-semibold text-primary mb-1 uppercase tracking-wider">From: {plan.sourceTopic}</div>
                    <CardTitle className="text-lg">{plan.topic}</CardTitle>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground">Action:</span> {plan.action}
                </p>
                <div className="flex items-center justify-between pt-4 border-t">
                  <div className="text-xs text-muted-foreground">
                    Resource: <span className="font-medium text-foreground">{plan.resource}</span>
                  </div>
                  <Button variant="outline" size="sm" className="h-8">
                    <CheckCircle className="mr-2 h-3.5 w-3.5" />
                    Mark Done
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
