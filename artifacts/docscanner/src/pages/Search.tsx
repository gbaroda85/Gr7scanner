import { AppLayout } from "@/components/layout/AppLayout";
import { Input } from "@/components/ui/input";
import { Search as SearchIcon } from "lucide-react";

export default function Search() {
  return (
    <AppLayout>
      <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">Search</h1>
          <p className="text-muted-foreground">Find documents by name, content, or tags</p>
        </header>
        
        <div className="relative max-w-2xl">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={20} />
          <Input 
            placeholder="Type to search..." 
            className="w-full pl-10 h-14 text-lg bg-[var(--glass-bg)] border-[var(--glass-border)] backdrop-blur-md rounded-xl"
            autoFocus
          />
        </div>
        
        <div className="pt-8 text-center text-muted-foreground">
          Enter a search term to find documents
        </div>
      </div>
    </AppLayout>
  );
}
