import { Link, useLocation } from "wouter";
import { Home, Camera, FolderOpen, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

export function BottomNav() {
  const [location] = useLocation();

  const navItems = [
    { href: "/", label: "Home", icon: Home },
    { href: "/folders", label: "Folders", icon: FolderOpen },
    { href: "/scan", label: "Scan", icon: Camera, isPrimary: true },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-background/80 backdrop-blur-lg border-t border-border flex items-center justify-around z-40 px-2 pb-safe">
      {navItems.map((item) => {
        const isActive = location === item.href;
        
        if (item.isPrimary) {
          return (
            <Link key={item.href} href={item.href} className="relative -top-5 flex flex-col items-center justify-center">
              <div className={cn(
                "h-14 w-14 rounded-full flex items-center justify-center text-white shadow-lg",
                "bg-gradient-to-br from-[var(--neon-purple)] to-[var(--neon-cyan)]",
                isActive ? "shadow-[var(--neon-glow-cyan)]" : "shadow-primary/20"
              )}>
                <item.icon size={24} />
              </div>
              <span className="text-[10px] mt-1 font-medium text-foreground">{item.label}</span>
            </Link>
          );
        }

        return (
          <Link key={item.href} href={item.href} className="flex flex-col items-center justify-center w-16 h-full text-muted-foreground hover:text-foreground transition-colors">
            <item.icon size={20} className={cn("mb-1", isActive && "text-primary")} />
            <span className={cn("text-[10px]", isActive && "text-primary font-medium")}>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
