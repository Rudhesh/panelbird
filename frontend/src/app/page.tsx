import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Database, Zap, Users } from "lucide-react";

const features = [
  {
    icon: Database,
    title: "Connect in seconds",
    description: "Hook up MongoDB or upload a CSV file. No drivers to install, no config files to write.",
  },
  {
    icon: Zap,
    title: "See it instantly",
    description: "Automatic charts and tables appear the moment your data lands — no queries, no setup.",
  },
  {
    icon: Users,
    title: "Built for small teams",
    description: "Simple enough for anyone to use, affordable enough for any budget.",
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
                Log in
              </Link>
              <Link href="/signup">
                <Button size="sm">Get started free</Button>
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="pt-28 pb-24 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto text-center">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-panelbird-text tracking-tight mb-6">
            Your data, ready to see in minutes.
          </h1>
          <p className="text-xl text-panelbird-text-secondary mb-10 leading-relaxed">
            Connect your database or upload a spreadsheet, and get a clean dashboard without writing a single query.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link href="/signup">
              <Button size="lg" className="w-full sm:w-auto">
                Get started free
              </Button>
            </Link>
            <Link
              href="/login"
              className="text-sm text-panelbird-text-secondary hover:text-panelbird-text transition-colors"
            >
              Log in
            </Link>
          </div>
        </div>
      </section>

      {/* Feature Cards */}
      <section className="py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto">
          <div className="grid sm:grid-cols-3 gap-6">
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

      {/* Footer */}
      <footer className="border-t border-panelbird-border bg-panelbird-bg-secondary/50 py-10 px-4 sm:px-6 lg:px-8 mt-8">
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
                Log in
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