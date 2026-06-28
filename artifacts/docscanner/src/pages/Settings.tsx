import { AppLayout } from "@/components/layout/AppLayout";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { GlassCard } from "@/components/ui/GlassCard";

export default function Settings() {
  return (
    <AppLayout>
      <div className="p-4 md:p-8 max-w-2xl mx-auto space-y-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
          <p className="text-muted-foreground">Manage your app preferences</p>
        </header>
        
        <div className="space-y-6">
          <section>
            <h2 className="text-lg font-medium mb-3">Appearance</h2>
            <GlassCard className="p-4 flex justify-between items-center">
              <span>Theme</span>
              <div className="w-40"><ThemeToggle /></div>
            </GlassCard>
          </section>
          
          <section>
            <h2 className="text-lg font-medium mb-3">Storage</h2>
            <GlassCard className="p-4">
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Local Storage Used</span>
                  <span className="font-medium">12.4 MB</span>
                </div>
                <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                  <div className="h-full bg-primary w-[15%]" />
                </div>
              </div>
            </GlassCard>
          </section>
        </div>
      </div>
    </AppLayout>
  );
}
