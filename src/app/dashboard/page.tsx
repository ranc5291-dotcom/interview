import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowUpRight, Target, Activity, BookOpen, PlayCircle, Sparkles } from "lucide-react";
import { getSafeUser } from "@/utils/supabase/server";

interface ReportRow {
  overall_score: number;
  created_at: string;
  interviews: { topic: string; difficulty: string; mode: string } | null;
}

export default async function DashboardPage() {
  const { user, isGuest, supabase } = await getSafeUser();

  let interviews: { id: string; topic: string; difficulty: string; mode: string; started_at: string }[] | null = null;
  let reports: ReportRow[] | null = null;

  if (user && supabase) {
    // Fetch real data for authenticated users
    const { data: interviewRows } = await supabase
      .from("interviews")
      .select("id, topic, difficulty, mode, started_at")
      .order("started_at", { ascending: false })
      .limit(5);

    const { data: reportRows } = await supabase
      .from("reports")
      .select("overall_score, created_at, interviews(topic, difficulty, mode)")
      .order("created_at", { ascending: false })
      .limit(10);

    interviews = interviewRows;
    reports = reportRows as unknown as ReportRow[];
  }

  const totalInterviews = interviews?.length ?? 0;
  const typedReports = reports ?? [];
  const avgScore = typedReports.length > 0
    ? Math.round(typedReports.reduce((sum, r) => sum + r.overall_score, 0) / typedReports.length)
    : null;

  const userName = user?.email?.split("@")[0] ?? (isGuest ? "Guest" : "there");
  const displayName = userName.charAt(0).toUpperCase() + userName.slice(1);

  const hasData = totalInterviews > 0;

  return (
    <div className="flex-1 space-y-6 p-4 md:p-8 pt-6">
      {isGuest && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl bg-primary/5 border border-primary/20 text-sm">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold shrink-0">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <p className="font-semibold text-foreground">You are browsing in Guest Mode</p>
              <p className="text-muted-foreground text-xs">
                You can practice any AI mock interview, test your coding skills, and get real-time feedback right away.
              </p>
            </div>
          </div>
          <Link href="/login" className="shrink-0">
            <Button variant="outline" size="sm" className="h-8 text-xs border-primary/30 hover:bg-primary/10">
              Sign In to Save History
            </Button>
          </Link>
        </div>
      )}

      {/* Greeting */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Welcome back, {displayName} 👋</h2>
          <p className="text-muted-foreground mt-1">
            {hasData ? "Here's your interview readiness overview." : "Start your first interview to see your progress here."}
          </p>
        </div>
        <Link href="/dashboard/interviews">
          <Button className="rounded-full px-6">
            <PlayCircle className="h-4 w-4 mr-2" />
            Start New Interview
          </Button>
        </Link>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Interviews Completed</CardTitle>
            <Target className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{totalInterviews}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {totalInterviews === 0 ? "No interviews yet" : `Last: ${new Date(interviews![0].started_at).toLocaleDateString()}`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Average Score</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{avgScore !== null ? `${avgScore}%` : "—"}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {avgScore === null ? "Complete an interview to see scores" : avgScore >= 70 ? "Great performance!" : "Keep practicing!"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Reports Generated</CardTitle>
            <BookOpen className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{typedReports.length}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {typedReports.length === 0 ? "End an interview to generate a report" : "View in Performance tab"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Content */}
      {!hasData ? (
        /* Empty State */
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <div className="text-5xl mb-4">🎯</div>
            <h3 className="text-xl font-semibold mb-2">Ready to practice?</h3>
            <p className="text-muted-foreground max-w-sm mb-6 text-sm">
              Start your first AI-powered mock interview. Choose any topic — React, DSA, DBMS, System Design, HR, and more.
            </p>
            <Link href="/dashboard/interviews">
              <Button className="rounded-full px-8">
                <PlayCircle className="h-4 w-4 mr-2" />
                Start Your First Interview
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-7">
          {/* Recent Interviews */}
          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle>Recent Interviews</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {interviews?.map((interview) => (
                <div key={interview.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/40 hover:bg-muted/60 transition-colors">
                  <div>
                    <p className="font-medium text-sm">{interview.topic}</p>
                    <p className="text-xs text-muted-foreground capitalize">
                      {interview.difficulty} · {interview.mode} · {new Date(interview.started_at).toLocaleDateString()}
                    </p>
                  </div>
                  <Link href="/dashboard/performance">
                    <Button variant="ghost" size="sm" className="gap-1 text-xs">
                      Report <ArrowUpRight className="h-3 w-3" />
                    </Button>
                  </Link>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Quick Actions */}
          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle>Quick Start</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {["React", "DSA", "System Design", "Python", "HR"].map((topic) => (
                <Link key={topic} href={`/dashboard/interviews/configure?topic=${topic}`} className="block">
                  <div className="flex items-center justify-between p-3 rounded-lg border hover:border-primary/50 hover:bg-muted/40 transition-all">
                    <p className="text-sm font-medium">{topic}</p>
                    <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
