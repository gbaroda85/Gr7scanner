import { Link } from "wouter";
import { Button } from "@/components/ui/button";

export default function Onboarding() {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center">
      <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-[var(--neon-purple)] to-[var(--neon-cyan)] flex items-center justify-center text-white mb-8 shadow-[var(--neon-glow-purple)]">
        <span className="text-4xl">📸</span>
      </div>
      <h1 className="text-4xl font-bold tracking-tight mb-4">DocScanner Pro</h1>
      <p className="text-xl text-muted-foreground mb-12 max-w-md">
        A professional-grade document scanner that lives entirely in your browser.
      </p>
      <Link href="/">
        <Button size="lg" className="w-full sm:w-auto text-lg px-12 h-14 bg-primary hover:bg-primary/90">
          Get Started
        </Button>
      </Link>
    </div>
  );
}
