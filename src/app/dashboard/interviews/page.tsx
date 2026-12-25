import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Code2, Server, Database, BrainCircuit, Users, Binary, Calculator, Layers, Cpu, Globe } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export default function InterviewsPage() {
  const categories = [
    {
      id: "system-design",
      title: "System Design & Architecture",
      description: "Distributed Systems, Microservices, Scalability, Caching, Load Balancing, CAP Theorem.",
      icon: <Layers className="h-6 w-6 text-indigo-400" />,
      topics: ["System Design", "URL Shortener", "Rate Limiter", "Real-Time Chat"],
      popular: true,
      mode: "system_design",
      defaultTopic: "System Design",
    },
    {
      id: "sql-database",
      title: "SQL & Database Engineering",
      description: "Complex Queries, Joins, Window Functions, Indexing, Transactions & ACID properties.",
      icon: <Database className="h-6 w-6 text-amber-500" />,
      topics: ["SQL", "PostgreSQL", "Query Optimization", "Database Schema"],
      popular: true,
      mode: "sql",
      defaultTopic: "SQL",
    },
    {
      id: "python",
      title: "Python Engineering",
      description: "OOP, Generators, Decorators, Memory Model, AsyncIO, Backend & Data manipulation.",
      icon: <Code2 className="h-6 w-6 text-yellow-500" />,
      topics: ["Python", "AsyncIO", "OOP", "Data Structures"],
      popular: true,
      mode: "technical",
      defaultTopic: "Python",
    },
    {
      id: "c-cpp",
      title: "C / C++ Systems Programming",
      description: "Pointers, Memory Management (malloc/free), Structs, Concurrency, Algorithms.",
      icon: <Cpu className="h-6 w-6 text-orange-500" />,
      topics: ["C", "C++", "Memory Management", "Pointers"],
      popular: false,
      mode: "technical",
      defaultTopic: "C",
    },
    {
      id: "dsa",
      title: "Data Structures & Algorithms",
      description: "Trees, Graphs, Dynamic Programming, Sliding Window, Heaps, Sorting & Searching.",
      icon: <Binary className="h-6 w-6 text-rose-500" />,
      topics: ["DSA", "Binary Search", "Two Pointers", "Dynamic Programming"],
      popular: true,
      mode: "dsa",
      defaultTopic: "DSA",
    },
    {
      id: "frontend",
      title: "Frontend Development",
      description: "React, Next.js, UI/UX Architecture, Browser APIs, TypeScript, Web Performance.",
      icon: <Globe className="h-6 w-6 text-blue-500" />,
      topics: ["React", "Next.js", "TypeScript", "JavaScript"],
      popular: true,
      mode: "technical",
      defaultTopic: "React",
    },
    {
      id: "backend",
      title: "Backend & Cloud Systems",
      description: "Node.js, Go, REST & gRPC APIs, Docker, Kubernetes, Message Queues.",
      icon: <Server className="h-6 w-6 text-green-500" />,
      topics: ["Node.js", "Go", "Microservices", "REST APIs"],
      popular: false,
      mode: "technical",
      defaultTopic: "Node.js",
    },
    {
      id: "ai-ml",
      title: "AI & Machine Learning",
      description: "Deep Learning, NLP, Generative AI, PyTorch, RAG Pipelines, Model Evaluation.",
      icon: <BrainCircuit className="h-6 w-6 text-violet-500" />,
      topics: ["Machine Learning", "LLMs", "NLP", "RAG"],
      popular: false,
      mode: "technical",
      defaultTopic: "Machine Learning",
    },
    {
      id: "behavioral",
      title: "HR & Behavioral (STAR)",
      description: "Leadership, Team Collaboration, Conflict Resolution, Culture Fit, Production Incidents.",
      icon: <Users className="h-6 w-6 text-cyan-500" />,
      topics: ["Leadership", "Conflict Resolution", "STAR Method"],
      popular: false,
      mode: "behavioral",
      defaultTopic: "Behavioral",
    },
    {
      id: "aptitude",
      title: "Aptitude & Logical Reasoning",
      description: "Problem solving, quantitative analysis, data interpretation, critical thinking.",
      icon: <Calculator className="h-6 w-6 text-emerald-500" />,
      topics: ["Logical Reasoning", "Quantitative Aptitude"],
      popular: false,
      mode: "technical",
      defaultTopic: "Logical Reasoning",
    }
  ];

  return (
    <div className="flex-1 space-y-6 p-4 md:p-8 pt-6 max-w-7xl mx-auto w-full">
      <div className="flex flex-col space-y-2">
        <h2 className="text-3xl font-bold tracking-tight">AI Interviews</h2>
        <p className="text-muted-foreground">Select a category to start your mock interview.</p>
      </div>

      {/* Quick Start for Resume */}
      <Card className="bg-primary/5 border-primary/20 shadow-sm">
        <CardContent className="flex flex-col sm:flex-row items-center justify-between p-6 gap-6">
          <div className="space-y-1">
            <h3 className="font-semibold text-lg flex items-center gap-2">
              <span className="text-xl">📄</span> Resume-Based Interview
            </h3>
            <p className="text-muted-foreground text-sm">Upload your resume and the AI will tailor the questions exactly to your past experience and listed skills.</p>
          </div>
          <Link href="/dashboard/interviews/configure?topic=Resume-Based&mode=resume" className="shrink-0">
            <Button size="lg" className="rounded-full px-8">Upload Resume</Button>
          </Link>
        </CardContent>
      </Card>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {categories.map((category) => (
          <Card key={category.id} className="flex flex-col hover:border-primary/50 transition-colors group">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-start mb-2">
                <div className="p-2.5 bg-muted rounded-xl group-hover:bg-primary/10 transition-colors">
                  {category.icon}
                </div>
                {category.popular && (
                  <Badge variant="secondary" className="bg-blue-100 text-blue-700 hover:bg-blue-100 border-transparent text-[10px]">
                    POPULAR
                  </Badge>
                )}
              </div>
              <CardTitle className="text-lg">{category.title}</CardTitle>
              <CardDescription className="line-clamp-2 text-xs">
                {category.description}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex-1 pb-4">
              <div className="flex flex-wrap gap-1.5">
                {category.topics.map((topic) => (
                  <Badge key={topic} variant="outline" className="text-[10px] font-normal px-1.5 py-0">
                    {topic}
                  </Badge>
                ))}
              </div>
            </CardContent>
            <CardFooter className="pt-0">
              <Link href={`/dashboard/interviews/configure?topic=${encodeURIComponent(category.defaultTopic)}&mode=${category.mode}`} className="w-full">
                <Button variant="secondary" className="w-full group-hover:bg-primary group-hover:text-primary-foreground transition-all">
                  Configure
                </Button>
              </Link>
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  );
}
