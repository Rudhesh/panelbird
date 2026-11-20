import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { BarChart3, Zap, Shield, Database, LayoutDashboard, ArrowRight } from "lucide-react";

const features = [
  {
    icon: Database,
    title: "Connect Any Data",
    description: "Upload CSV files or connect directly to MongoDB. More databases coming soon.",
  },
  {
    icon: Zap,
    title: "Instant Dashboards",
    description: "Auto-detect columns and generate a starter dashboard in seconds — no queries to write.",
  },
  {
    icon: LayoutDashboard,
    title: "Drag & Resize Panels",
    description: "Build your view with time-series, bar charts, big numbers, tables, and gauges.",
  },
  {
    icon: Shield,
    title: "Secure by Default",
    description: "Encrypted credentials, read-only queries, row limits, and per-user data isolation.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-panelbird-bg">
      {/* Navigation */}
      <nav className="border-b border-panelbird-border bg-panelbird-bg-secondary/80 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Link href="/" className="flex items-center gap-2 text-xl font-bold text-panelbird-accent">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 3v18h18" />
                <path d="m19 9-5 5-4-4-3 3" />
              </svg>
              <span>Panelbird</span>
            </Link>
            <div className="flex items-center gap-4">
              <Link href="/login" className="text-sm text-panelbird-text-secondary hover:text-panelbird-text transition-colors">
                Sign in
              </Link>
              <Link href="/signup">
                <Button size="sm">Get Started</Button>
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-20 pb-32 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-panelbird-accent-bg border border-panelbird-accent/30 text-panelbird-accent text-sm font-medium mb-8">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-panelbird-accent opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-panelbird-accent" />
            </span>
            Now in Early Access
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-panelbird-text tracking-tight mb-6">
            Grafana-style dashboards,{" "}
            <span className="text-panelbird-accent">without the complexity</span>
          </h1>
          <p className="text-xl text-panelbird-text-secondary max-w-3xl mx-auto mb-10 leading-relaxed">
            Connect your data — CSV, MongoDB, and more — and see beautiful, live dashboards within minutes.
            No query language. No JSON editing. Just insights.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link href="/signup">
              <Button size="lg" className="w-full sm:w-auto gap-2">
                Start Free
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            <Link href="/login">
              <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                Sign In
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-panelbird-bg-secondary/50">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-panelbird-text mb-4">
              Everything you need to visualize your data
            </h2>
            <p className="text-lg text-panelbird-text-secondary max-w-2xl mx-auto">
              Built for small businesses who want answers, not another tool to learn.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => (
              <Card key={index} variant="default" className="h-full hover:border-panelbird-accent/50 transition-colors">
                <CardContent className="pt-6">
                  <div className="w-12 h-12 rounded-lg bg-panelbird-accent-bg border border-panelbird-accent/30 flex items-center justify-center mb-4">
                    <feature.icon className="w-6 h-6 text-panelbird-accent" />
                  </div>
                  <h3 className="text-lg font-semibold text-panelbird-text mb-2">{feature.title}</h3>
                  <p className="text-panelbird-text-secondary text-sm leading-relaxed">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-panelbird-text mb-4">
              From data to dashboard in 3 steps
            </h2>
          </div>
          <div className="grid sm:grid-cols-3 gap-8">
            {[
              {
                step: "01",
                title: "Connect your data",
                description: "Upload a CSV or spreadsheet, or enter your MongoDB connection string. We'll handle the rest.",
              },
              {
                step: "02",
                title: "Auto-generate a dashboard",
                description: "We detect time columns, numbers, and categories — then build a starter dashboard with charts, stats, and tables.",
              },
              {
                step: "03",
                title: "Customize & share",
                description: "Drag, resize, and edit panels. Add filters, change chart types, and save multiple dashboards per project.",
              },
            ].map((item, index) => (
              <div key={index} className="relative">
                <div className="absolute -left-6 top-0 w-12 h-12 rounded-full bg-panelbird-accent-bg border border-panelbird-accent/30 flex items-center justify-center text-panelbird-accent font-bold text-lg">
                  {item.step}
                </div>
                <div className="pl-16">
                  <h3 className="text-xl font-semibold text-panelbird-text mb-2">{item.title}</h3>
                  <p className="text-panelbird-text-secondary">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-panelbird-bg-secondary/50">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-panelbird-text mb-4">
            Ready to see your data differently?
          </h2>
          <p className="text-lg text-panelbird-text-secondary mb-8">
            Create your free account and build your first dashboard in minutes.
          </p>
          <Link href="/signup">
            <Button size="lg" className="w-full sm:w-auto gap-2">
              Get Started Free
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-panelbird-border bg-panelbird-bg-secondary/50 py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <Link href="/" className="flex items-center gap-2 text-xl font-bold text-panelbird-accent">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 3v18h18" />
                <path d="m19 9-5 5-4-4-3 3" />
              </svg>
              <span>Panelbird</span>
            </Link>
            <p className="text-sm text-panelbird-text-muted">
              © 2024 Panelbird. Built for small businesses.
            </p>
            <div className="flex items-center gap-6">
              <Link href="/login" className="text-sm text-panelbird-text-secondary hover:text-panelbird-text transition-colors">
                Sign in
              </Link>
              <Link href="/signup" className="text-sm text-panelbird-text-secondary hover:text-panelbird-text transition-colors">
                Sign up
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}