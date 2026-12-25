"use client";

import { useEffect, useState, use, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, ArrowLeft, CheckCircle2, XCircle, BookOpen, Target, TrendingUp } from "lucide-react";
import Link from "next/link";
import type { FinalReport } from "@/lib/interview/engine";

export default function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [report, setReport] = useState<FinalReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasFetchedRef = useRef(false);

  useEffect(() => {
    if (hasFetchedRef.current) return;
    hasFetchedRef.current = true;

    const fetchReport = async () => {
      try {
        const savedState = sessionStorage.getItem(`interview_${id}`);
        if (!savedState) {
          throw new Error("No interview data found. Did you finish the interview?");
        }

        const state = JSON.parse(savedState);

        const res = await fetch("/api/interview/report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Failed to generate report");
        }

        setReport(data.report);
        // Only remove saved state once the report succeeded so errors/retries don't lose data
        sessionStorage.removeItem(`interview_${id}`);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "An error occurred");
      } finally {
        setIsLoading(false);
      }
    };

    fetchReport();
  }, [id]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-4 bg-muted/20">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <h2 className="text-xl font-semibold">Generating Your Performance Report...</h2>
        <p className="text-muted-foreground mt-2">Analyzing your answers and building a learning plan.</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-4 bg-muted/20 text-center">
        <XCircle className="h-12 w-12 text-destructive mb-4" />
        <h2 className="text-xl font-semibold">Oops! Something went wrong.</h2>
        <p className="text-muted-foreground mt-2">{error}</p>
        <Link href="/dashboard" className="mt-6">
          <Button>Return to Dashboard</Button>
        </Link>
      </div>
    );
  }

  // Calculate a quick grade based on the score
  const grade = report.overallScore >= 90 ? "A" : report.overallScore >= 80 ? "B" : report.overallScore >= 70 ? "C" : "Needs Improvement";

  return (
    <div className="min-h-screen bg-muted/10 p-4 md:p-8">
      <div className="mx-auto max-w-4xl space-y-8">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <Link href="/dashboard" className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-primary mb-2 transition-colors">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Dashboard
            </Link>
            <h1 className="text-3xl font-bold tracking-tight">Interview Performance Report</h1>
            <p className="text-muted-foreground mt-1">Review your results and personalized learning plan.</p>
          </div>
          
          <div className="flex items-center gap-4 bg-background p-4 rounded-xl border shadow-sm">
            <div className="text-center">
              <div className="text-3xl font-bold text-primary">{report.overallScore}<span className="text-lg text-muted-foreground">/100</span></div>
              <div className="text-xs uppercase font-semibold text-muted-foreground tracking-wider mt-1">Overall Score</div>
            </div>
            <div className="w-px h-12 bg-border mx-2"></div>
            <div className="text-center">
              <div className="text-3xl font-bold">{grade}</div>
              <div className="text-xs uppercase font-semibold text-muted-foreground tracking-wider mt-1">Grade</div>
            </div>
          </div>
        </div>

        {/* Summary Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="h-5 w-5 text-primary" />
              Executive Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground leading-relaxed">
              {report.summary}
            </p>

            {report.metrics && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t">
                {[
                  { label: "Accuracy", value: report.metrics.accuracy },
                  { label: "Relevance", value: report.metrics.relevance },
                  { label: "Completeness", value: report.metrics.completeness },
                  { label: "Communication", value: report.metrics.communication },
                ].map((m) => (
                  <div key={m.label} className="rounded-lg border bg-muted/30 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-muted-foreground">{m.label}</span>
                      <span className="font-bold text-foreground">{m.value}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${Math.max(0, Math.min(100, m.value))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Question-by-Question Review */}
        {report.questionBreakdown && report.questionBreakdown.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Question-by-Question Analysis</CardTitle>
              <CardDescription>Accurate breakdown based on your actual interview conversation.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {report.questionBreakdown.map((item, i) => (
                <div key={i} className="rounded-lg border p-4 space-y-2 bg-background">
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="font-semibold text-sm leading-snug">
                      Q{i + 1}: {item.question}
                    </h4>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold border ${
                      item.score >= 75
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800"
                        : item.score >= 50
                        ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800"
                        : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-800"
                    }`}>
                      {item.score}/100
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Your Answer:</span> {item.answerSummary}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Feedback:</span> {item.feedback}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Strengths & Weaknesses */}
        <div className="grid md:grid-cols-2 gap-6">
          <Card className="border-green-100 bg-green-50/30 dark:bg-green-950/10 dark:border-green-900">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-green-700 dark:text-green-400 text-lg">
                <CheckCircle2 className="h-5 w-5" />
                Key Strengths
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                {report.strengths.map((strength, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-green-500 mt-2 shrink-0" />
                    <span className="text-sm font-medium">{strength}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card className="border-orange-100 bg-orange-50/30 dark:bg-orange-950/10 dark:border-orange-900">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-orange-700 dark:text-orange-400 text-lg">
                <TrendingUp className="h-5 w-5" />
                Areas for Improvement
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                {report.weaknesses.map((weakness, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-orange-500 mt-2 shrink-0" />
                    <span className="text-sm font-medium">{weakness}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        {/* Personalized Learning Plan */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" />
              Personalized Learning Plan
            </CardTitle>
            <CardDescription>Targeted actions to improve your weak areas before your real interview.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {report.learningPlan.map((plan, i) => (
                <div key={i} className="flex gap-4 border-l-2 border-primary/20 pl-4 py-1 relative">
                  <div className="absolute -left-[9px] top-2 h-4 w-4 rounded-full bg-background border-2 border-primary"></div>
                  <div>
                    <h3 className="font-semibold text-lg">{plan.topic}</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      <span className="font-medium text-foreground">Action:</span> {plan.action}
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">
                      <span className="font-medium text-foreground">Recommended Resource:</span> {plan.resource}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-center pt-4 pb-12">
          <Link href="/dashboard/interviews">
            <Button size="lg" className="px-8 rounded-full">
              Start Another Practice Interview
            </Button>
          </Link>
        </div>
        
      </div>
    </div>
  );
}
