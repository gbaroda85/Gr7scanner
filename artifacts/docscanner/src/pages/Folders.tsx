import { AppLayout } from "@/components/layout/AppLayout";

export default function Folders() {
  return (
    <AppLayout>
      <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">Folders</h1>
          <p className="text-muted-foreground">Organize your scans</p>
        </header>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <div className="p-6 border border-dashed border-border rounded-xl flex flex-col items-center justify-center text-muted-foreground hover:bg-muted/50 transition-colors cursor-pointer min-h-[160px]">
            <span className="text-3xl mb-2">+</span>
            <span className="font-medium">New Folder</span>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
