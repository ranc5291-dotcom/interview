"use client";

import { useState, Suspense } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useSearchParams, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock, Gauge, Layers, Code2, User, FileText, Loader2, CheckCircle2, X, Briefcase } from "lucide-react";
import Link from "next/link";
import type { QuestionSection } from "@/lib/interview/question-bank";
import { detectLanguagesFromResume, detectPrimaryLanguageFromResume, type StructuredResume } from "@/lib/interview/resume-types";

function ConfigureForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const defaultTopic = searchParams.get("topic") || "";
  const defaultMode = searchParams.get("mode") || "technical";

  const getInitialLang = (t: string, m: string) => {
    const lower = t.toLowerCase();
    if (lower.includes("sql") || lower.includes("dbms") || lower.includes("database") || m === "sql") return "sql";
    if (lower.includes("python")) return "python";
    if (lower.includes("c++") || lower.includes("cpp")) return "cpp";
    if (lower === "c" || lower.startsWith("c ") || lower.includes(" c ")) return "c";
    if (lower.includes("java") && !lower.includes("script")) return "java";
    if (lower.includes("typescript")) return "typescript";
    if (lower.includes("go ") || lower === "golang" || lower === "go") return "go";
    if (lower.includes("rust")) return "rust";
    if (lower.includes("c#") || lower.includes("csharp")) return "csharp";
    if (lower.includes("system design") || m === "system_design") return "none";
    return "javascript";
  };

  const [topic, setTopic] = useState(defaultTopic);
  const [difficulty, setDifficulty] = useState("intermediate");
  const [duration, setDuration] = useState("30");
  const [mode, setMode] = useState(defaultMode);
  const isResumeMode = mode === "resume";
  const [language, setLanguage] = useState(getInitialLang(defaultTopic, defaultMode));
  const [languageTouched, setLanguageTouched] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [focusSections, setFocusSections] = useState<QuestionSection[]>([]);

  // Resume upload & parsing state
  const [resumeText, setResumeText] = useState("");
  const [resumeFileName, setResumeFileName] = useState("");
  const [resumePreview, setResumePreview] = useState("");
  const [resumeMethod, setResumeMethod] = useState<string>("");
  const [structuredResume, setStructuredResume] = useState<StructuredResume | null>(null);
  const [showRawResumeText, setShowRawResumeText] = useState(false);
  const [isParsingResume, setIsParsingResume] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [jobDescription, setJobDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const sectionOptions: { id: QuestionSection; label: string }[] = [
    { id: "system_design", label: "System Design" },
    { id: "sql", label: "SQL" },
    { id: "python", label: "Python" },
    { id: "c", label: "C" },
    { id: "javascript", label: "JavaScript / DSA" },
    { id: "dsa", label: "Data Structures" },
    { id: "behavioral", label: "Behavioral" },
  ];

  const handleTopicSelect = (nextTopic: string) => {
    setTopic(nextTopic);
    setFormError(null);
    if (!languageTouched) {
      setLanguage(getInitialLang(nextTopic, mode));
    }
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setResumeError(null);
    setFormError(null);
    setIsParsingResume(true);

    try {
      const formData = new FormData();
      formData.append("resume", file);

      const res = await fetch("/api/interview/parse-resume", {
        method: "POST",
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not read resume file.");
      }

      setResumeText(data.text || "");
      setResumeFileName(data.fileName || file.name);
      setResumePreview(data.preview || "");
      setResumeMethod(data.method || "");
      const parsedStructured = (data.structured || null) as StructuredResume | null;
      setStructuredResume(parsedStructured);

      // Auto-detect coding language from the extracted resume skills
      if (isResumeMode || !languageTouched) {
        const detected = detectPrimaryLanguageFromResume(parsedStructured, data.text || "");
        setLanguage(detected);
      }

      // Auto-switch to resume-based mode if user uploaded on generic/blank topic
      if (!topic.trim() || topic === "Resume-Based") {
        setTopic("Resume-Based");
        setMode("resume");
      }
    } catch (err) {
      setResumeText("");
      setResumeFileName("");
      setResumePreview("");
      setResumeMethod("");
      setStructuredResume(null);
      setResumeError(err instanceof Error ? err.message : "Failed to parse resume.");
    } finally {
      setIsParsingResume(false);
    }
  };

  const clearResume = () => {
    setResumeText("");
    setResumeFileName("");
    setResumePreview("");
    setResumeMethod("");
    setStructuredResume(null);
    setResumeError(null);
  };

  const toggleSection = (id: QuestionSection) => {
    setFocusSections((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const handleStartInterview = () => {
    const effectiveTopic = isResumeMode ? (topic.trim() || "Resume-Based") : topic.trim();
    if (!effectiveTopic) {
      setFormError("Please enter a topic or role for the interview.");
      return;
    }

    if (isResumeMode && !resumeText.trim()) {
      setFormError("Please upload your resume (PDF, DOCX, or TXT) or paste your resume text before starting a Resume-Based interview.");
      return;
    }

    const trimmedJobDescription = jobDescription.trim();
    if (isResumeMode && trimmedJobDescription.length < 40) {
      setFormError("Please paste the job description (at least 40 characters) so ZenNat can ground the interview in both your resume and the role.");
      return;
    }

    setFormError(null);
    setIsStarting(true);

    // For Resume-Based mode, auto-detect primary coding language from extracted skills
    const detectedLang = isResumeMode
      ? detectPrimaryLanguageFromResume(structuredResume, resumeText)
      : (language !== "none" ? language : undefined);

    // Build config object
    const config = {
      topic: effectiveTopic,
      difficulty: isResumeMode ? undefined : difficulty,
      durationMinutes: parseInt(duration),
      mode,
      programmingLanguage: detectedLang,
      focusSections: isResumeMode ? undefined : (focusSections.length > 0 ? focusSections : undefined),
      resumeText: resumeText.trim() || undefined,
      resumeFileName: resumeFileName || undefined,
      structuredResume: structuredResume || undefined,
      jobDescription: trimmedJobDescription || undefined,
    };

    // Generate a unique session ID
    const sessionId = `session-${Date.now()}`;

    // Save config to sessionStorage so interview page can read it
    sessionStorage.setItem(`interview_config_${sessionId}`, JSON.stringify(config));

    // Navigate to interview room
    router.push(`/interview/${sessionId}`);
  };

  const modeInfo = {
    technical: "Conceptual + practical questions",
    dsa: "Data structures & algorithms with coding",
    "tech_dsa": "Technical questions + coding round",
    hr: "Behavioral & situational questions",
    behavioral: "Experience-based STAR method questions",
    resume: "Questions grounded in your resume + job description",
    system_design: "Architecture & scalability scenarios",
    sql: "SQL writing & database design",
    mixed: "System design + SQL + coding mix",
    coding_only: "Live coding only",
    full: "Behavioral + technical + coding",
  }[mode] || "";

  const detectedResumeLanguages = isResumeMode && (structuredResume || resumeText)
    ? detectLanguagesFromResume(structuredResume, resumeText)
    : [];

  return (
    <div className="flex-1 p-4 md:p-8 pt-6 max-w-4xl mx-auto w-full">
      {/* Header */}
      <div className="mb-8">
        <Link href="/dashboard/interviews" className="inline-flex items-center text-sm text-muted-foreground hover:text-primary mb-4 transition-colors">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Categories
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              {isResumeMode ? "Resume-Based Interview" : "Configure Interview"}
            </h1>
            <p className="text-muted-foreground mt-1">
              {isResumeMode
                ? "Upload your resume, paste the job description, and choose your interview timeline. ZenNat will ground every stage in both your resume and the target role."
                : "Set up your practice session to match your real interview."}
            </p>
          </div>
          {isResumeMode && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setMode("technical");
                setTopic("");
              }}
            >
              Switch to Topic Interview
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Form */}
        <div className="lg:col-span-2 space-y-6">

          {/* In Resume-Based mode, show ONLY Timeline + Resume Upload (no difficulty / language / topic clutter!) */}
          {!isResumeMode && (
            <>
              {/* Topic */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Layers className="h-4 w-4 text-primary" />
                    Topic / Role
                  </CardTitle>
                  <CardDescription>What are you preparing for?</CardDescription>
                </CardHeader>
                <CardContent>
                  <Input
                    value={topic}
                    onChange={(e) => handleTopicSelect(e.target.value)}
                    placeholder="e.g. React, DSA, DBMS, Python, HR, System Design..."
                    className="text-base"
                  />
                  <div className="flex flex-wrap gap-2 mt-3">
                    {["React", "Python", "C", "C++", "Java", "SQL", "DSA", "DBMS", "System Design", "HR", "Full Stack", "Machine Learning"].map((t) => (
                      <Badge
                        key={t}
                        variant={topic === t ? "default" : "outline"}
                        className="cursor-pointer text-xs"
                        onClick={() => handleTopicSelect(t)}
                      >
                        {t}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Difficulty + Duration */}
              <div className="grid sm:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Gauge className="h-4 w-4 text-primary" />
                      Difficulty
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {["beginner", "intermediate", "advanced"].map((d) => (
                      <button
                        key={d}
                        onClick={() => setDifficulty(d)}
                        className={`w-full text-left px-4 py-3 rounded-lg border transition-all text-sm ${
                          difficulty === d
                            ? "border-primary bg-primary/5 text-primary font-medium"
                            : "border-border hover:border-primary/50"
                        }`}
                      >
                        <div className="font-medium capitalize">{d}</div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {d === "beginner"
                            ? "Fundamentals & basic concepts"
                            : d === "intermediate"
                            ? "Implementation, tradeoffs & debugging"
                            : "Architecture, optimization & edge cases"}
                        </div>
                      </button>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Clock className="h-4 w-4 text-primary" />
                      Duration
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {[["15", "Quick Practice"], ["30", "Standard Session"], ["45", "Extended Interview"], ["60", "Full Interview"]].map(([val, label]) => (
                      <button
                        key={val}
                        onClick={() => setDuration(val)}
                        className={`w-full text-left px-4 py-3 rounded-lg border transition-all text-sm ${
                          duration === val
                            ? "border-primary bg-primary/5 text-primary font-medium"
                            : "border-border hover:border-primary/50"
                        }`}
                      >
                        <span className="font-medium">{val} minutes</span>
                        <span className="text-muted-foreground ml-2 text-xs">· {label}</span>
                      </button>
                    ))}
                  </CardContent>
                </Card>
              </div>

              {/* Mode + Language */}
              <div className="grid sm:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <User className="h-4 w-4 text-primary" />
                      Interview Mode
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Select value={mode} onValueChange={(v) => v && setMode(v)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="technical">Technical</SelectItem>
                        <SelectItem value="dsa">DSA / Coding</SelectItem>
                        <SelectItem value="tech_dsa">Technical + DSA</SelectItem>
                        <SelectItem value="hr">HR / Behavioral</SelectItem>
                        <SelectItem value="behavioral">Pure Behavioral</SelectItem>
                        <SelectItem value="resume">Resume Based</SelectItem>
                        <SelectItem value="system_design">System Design</SelectItem>
                        <SelectItem value="sql">SQL / Database</SelectItem>
                        <SelectItem value="mixed">Mixed (Design + SQL + Code)</SelectItem>
                        <SelectItem value="coding_only">Coding Only</SelectItem>
                        <SelectItem value="full">Full Loop</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground mt-2">{modeInfo}</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Code2 className="h-4 w-4 text-primary" />
                      Language
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Select value={language} onValueChange={(v) => { if (v) { setLanguage(v); setLanguageTouched(true); } }}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="javascript">JavaScript</SelectItem>
                        <SelectItem value="typescript">TypeScript</SelectItem>
                        <SelectItem value="python">Python</SelectItem>
                        <SelectItem value="java">Java</SelectItem>
                        <SelectItem value="cpp">C++</SelectItem>
                        <SelectItem value="c">C</SelectItem>
                        <SelectItem value="csharp">C#</SelectItem>
                        <SelectItem value="go">Go</SelectItem>
                        <SelectItem value="rust">Rust</SelectItem>
                        <SelectItem value="sql">SQL</SelectItem>
                        <SelectItem value="none">Not Applicable</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground mt-2">Preferred coding language</p>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Question mix</CardTitle>
                  <CardDescription>
                    Pick sections to include (shown one at a time during the interview). Leave empty to auto-detect from topic.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  {sectionOptions.map((s) => (
                    <Badge
                      key={s.id}
                      variant={focusSections.includes(s.id) ? "default" : "outline"}
                      className="cursor-pointer"
                      onClick={() => toggleSection(s.id)}
                    >
                      {s.label}
                    </Badge>
                  ))}
                </CardContent>
              </Card>
            </>
          )}

          {/* In Resume-Based mode, show ONLY Timeline selector cleanly */}
          {isResumeMode && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Clock className="h-4 w-4 text-primary" />
                  Interview Timeline
                </CardTitle>
                <CardDescription>
                  Choose how long your resume-based interview should run. The AI will pace questions strictly within this timeline and wrap up automatically when time ends.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid sm:grid-cols-2 gap-3">
                {[
                  ["15", "Quick Screening", "Background, project & 1 coding/tech Q"],
                  ["30", "Standard Interview", "Projects, core skills & coding challenge"],
                  ["45", "Deep Dive", "Multiple projects, technical & coding"],
                  ["60", "Full Loop", "Full resume coverage + architecture & code"],
                ].map(([val, label, desc]) => (
                  <button
                    key={val}
                    onClick={() => setDuration(val)}
                    className={`w-full text-left px-4 py-3 rounded-lg border transition-all text-sm ${
                      duration === val
                        ? "border-primary bg-primary/5 text-primary font-medium ring-1 ring-primary/20"
                        : "border-border hover:border-primary/50"
                    }`}
                  >
                    <div className="font-semibold">{val} minutes · {label}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">{desc}</div>
                  </button>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Resume */}
          <Card className={mode === "resume" ? "border-primary/50 ring-1 ring-primary/20" : ""}>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                Resume{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  {mode === "resume" ? "(Required for Resume-Based mode)" : "(Optional)"}
                </span>
              </CardTitle>
              <CardDescription>
                Upload a PDF, DOCX, or TXT resume — the AI will read your projects, skills, and experience to ask tailored questions.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input
                type="file"
                accept=".pdf,.docx,.txt,.md"
                className="text-sm cursor-pointer"
                onChange={handleResumeUpload}
                disabled={isParsingResume}
              />

              {isParsingResume && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                  <span>Extracting full resume details (PDF text / OCR + AI structuring)...</span>
                </div>
              )}

              {resumeError && (
                <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-md px-3 py-2">
                  {resumeError}
                </p>
              )}

              {resumeFileName && resumeText && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 flex-wrap">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span className="truncate max-w-[200px]">{resumeFileName}</span>
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                        {resumeText.length.toLocaleString()} chars
                      </Badge>
                      {resumeMethod && (
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 uppercase">
                          {resumeMethod === "ocr" ? "OCR Extracted" : resumeMethod}
                        </Badge>
                      )}
                    </div>
                    <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={clearResume} title="Remove resume">
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  {structuredResume ? (
                    <div className="space-y-2 text-[11px] bg-background/80 rounded-md border p-2.5">
                      {(structuredResume.name || structuredResume.email || structuredResume.phone) && (
                        <div className="space-y-0.5">
                          {structuredResume.name && (
                            <p className="font-semibold text-xs text-foreground">{structuredResume.name}</p>
                          )}
                          <p className="text-muted-foreground">
                            {[structuredResume.email, structuredResume.phone, structuredResume.location]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                      )}

                      {structuredResume.skills.length > 0 && (
                        <div className="space-y-1">
                          <span className="font-semibold text-foreground">Skills ({structuredResume.skills.length})</span>
                          <div className="flex flex-wrap gap-1">
                            {structuredResume.skills.slice(0, 18).map((skill, idx) => (
                              <Badge key={idx} variant="outline" className="text-[10px] px-1.5 py-0 font-normal">
                                {skill}
                              </Badge>
                            ))}
                            {structuredResume.skills.length > 18 && (
                              <span className="text-[10px] text-muted-foreground">
                                +{structuredResume.skills.length - 18} more
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {structuredResume.experience.length > 0 && (
                        <div className="space-y-1">
                          <span className="font-semibold text-foreground">Experience</span>
                          <ul className="space-y-0.5 text-muted-foreground">
                            {structuredResume.experience.map((exp, idx) => (
                              <li key={idx}>
                                • <span className="text-foreground font-medium">{exp.role}</span> at {exp.company}
                                {exp.duration ? ` (${exp.duration})` : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {structuredResume.projects.length > 0 && (
                        <div className="space-y-1">
                          <span className="font-semibold text-foreground">Projects ({structuredResume.projects.length})</span>
                          <ul className="space-y-0.5 text-muted-foreground">
                            {structuredResume.projects.map((proj, idx) => (
                              <li key={idx}>
                                • <span className="text-foreground font-medium">{proj.name}</span>
                                {proj.techStack && proj.techStack.length > 0
                                  ? ` — ${proj.techStack.slice(0, 5).join(", ")}`
                                  : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {structuredResume.education.length > 0 && (
                        <div className="space-y-1">
                          <span className="font-semibold text-foreground">Education</span>
                          <ul className="space-y-0.5 text-muted-foreground">
                            {structuredResume.education.map((ed, idx) => (
                              <li key={idx}>
                                • <span className="text-foreground font-medium">{ed.degree}</span> — {ed.institution}
                                {ed.year ? ` (${ed.year})` : ""}
                                {ed.score ? ` · ${ed.score}` : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : resumePreview ? (
                    <p className="text-[11px] text-muted-foreground line-clamp-3">
                      {resumePreview}...
                    </p>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => setShowRawResumeText((v) => !v)}
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    {showRawResumeText ? "Hide extracted raw text" : "Verify / edit full extracted text"}
                  </button>
                </div>
              )}

              <div className="space-y-1">
                <Label htmlFor="resume-paste" className="text-xs text-muted-foreground">
                  {resumeFileName ? "Extracted text (editable)" : "Or paste resume text directly"}
                </Label>
                {(showRawResumeText || !resumeFileName) && (
                  <textarea
                    id="resume-paste"
                    value={resumeText}
                    onChange={(e) => {
                      setResumeText(e.target.value);
                      if (!e.target.value.trim()) {
                        setResumeFileName("");
                        setStructuredResume(null);
                      }
                      setFormError(null);
                    }}
                    placeholder="Paste your experience, projects, and technical skills here..."
                    className="w-full min-h-[110px] rounded-md border bg-background px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring resize-y"
                  />
                )}
              </div>
            </CardContent>
          </Card>

          {/* Job Description */}
          <Card className={isResumeMode ? "border-primary/50 ring-1 ring-primary/20" : ""}>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-primary" />
                Job Description{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  {isResumeMode ? "(Required for Resume-Based mode)" : "(Optional)"}
                </span>
              </CardTitle>
              <CardDescription>
                Paste the job description — responsibilities, required skills, tools, and seniority. ZenNat will connect technical, coding, and system-design questions to both your resume and this role.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <Label htmlFor="job-description" className="text-xs text-muted-foreground">
                Job description text
              </Label>
              <textarea
                id="job-description"
                value={jobDescription}
                onChange={(e) => {
                  setJobDescription(e.target.value);
                  setFormError(null);
                }}
                placeholder="Paste the full job description here, e.g. role title, responsibilities, required skills, preferred qualifications..."
                className="w-full min-h-[140px] rounded-md border bg-background px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring resize-y"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1">
                  {jobDescription.trim().length >= 40 ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      <span>ZenNat will ground questions in this role alongside your resume.</span>
                    </>
                  ) : (
                    <span>
                      {isResumeMode
                        ? "Include responsibilities and required skills (at least 40 characters)."
                        : "Optional — add a role to tailor questions to it."}
                    </span>
                  )}
                </span>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal">
                  {jobDescription.trim().length.toLocaleString()} chars
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Sidebar — Summary + Start */}
        <div className="space-y-4">
          <Card className="sticky top-24">
            <CardHeader>
              <CardTitle className="text-lg">Interview Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Mode</span>
                  <span className="font-medium capitalize">
                    {isResumeMode ? "Resume-Based" : mode.replace("_", " + ")}
                  </span>
                </div>
                {!isResumeMode && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Topic</span>
                      <span className="font-medium text-right max-w-[150px] truncate">{topic || "—"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Difficulty</span>
                      <span className="font-medium capitalize">{difficulty}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Language</span>
                      <span className="font-medium capitalize">{language === "none" ? "N/A" : language}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Timeline</span>
                  <span className="font-medium">{duration} min</span>
                </div>
                {isResumeMode && detectedResumeLanguages.length > 0 && (
                  <div className="flex justify-between items-start gap-2">
                    <span className="text-muted-foreground shrink-0">Detected Stack</span>
                    <span className="font-medium text-right capitalize text-xs">
                      {detectedResumeLanguages.slice(0, 4).join(", ")}
                    </span>
                  </div>
                )}
              </div>

              <div className="border-t pt-4 space-y-3">
                {formError && (
                  <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-md px-3 py-2">
                    {formError}
                  </p>
                )}
                <div className="flex justify-between text-xs text-muted-foreground px-1">
                  <span>Resume</span>
                  <span className={resumeText ? "text-emerald-600 dark:text-emerald-400 font-medium" : ""}>
                    {resumeText ? (resumeFileName || "Text added") : "Not attached"}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground px-1">
                  <span>Job Description</span>
                  <span className={jobDescription.trim().length >= 40 ? "text-emerald-600 dark:text-emerald-400 font-medium" : ""}>
                    {jobDescription.trim().length >= 40
                      ? `${jobDescription.trim().length.toLocaleString()} chars`
                      : isResumeMode
                        ? "Required"
                        : "Not added"}
                  </span>
                </div>
                <Button
                  className="w-full rounded-full h-12 text-base font-semibold"
                  onClick={handleStartInterview}
                  disabled={(isResumeMode ? (!resumeText.trim() || jobDescription.trim().length < 40) : !topic.trim()) || isStarting || isParsingResume}
                >
                  {isStarting ? "Preparing..." : isParsingResume ? "Parsing Resume..." : "Start Interview"}
                  {!isStarting && !isParsingResume && <ArrowRight className="ml-2 h-4 w-4" />}
                </Button>
                <p className="text-xs text-muted-foreground text-center">
                  You&apos;ll see a setup screen before the interview begins.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function ConfigurePage() {
  return (
    <Suspense fallback={<div className="flex-1 p-8 flex items-center justify-center text-muted-foreground">Loading...</div>}>
      <ConfigureForm />
    </Suspense>
  );
}
