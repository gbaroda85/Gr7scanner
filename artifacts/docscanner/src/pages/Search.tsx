import { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useSearch } from 'wouter';
import { AppLayout } from '@/components/layout/AppLayout';
import { useScanContext } from '@/contexts/ScanContext';
import { Scan } from '@/lib/db';
import { GlassCard } from '@/components/ui/GlassCard';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Search as SearchIcon, FileText, Star, Filter, SortAsc, X,
} from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuCheckboxItem,
  DropdownMenuSeparator, DropdownMenuLabel, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';

type SortMode = 'date_desc' | 'date_asc' | 'name_asc' | 'name_desc';

function highlight(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text;
  const parts = text.split(new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
  return parts.map((p, i) =>
    p.toLowerCase() === query.toLowerCase()
      ? <mark key={i} className="bg-primary/30 text-foreground rounded px-0.5">{p}</mark>
      : p
  );
}

export default function Search() {
  const locationSearch = useSearch();
  const initialQ = new URLSearchParams(locationSearch).get('q') ?? '';
  const [query, setQuery] = useState(initialQ);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQ);
  const [, setLocation] = useLocation();
  const { scans } = useScanContext();

  const [filterFavorites, setFilterFavorites] = useState(false);
  const [filterOCR, setFilterOCR] = useState(false);
  const [filterType, setFilterType] = useState<string>('');
  const [sort, setSort] = useState<SortMode>('date_desc');

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Debounce query
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 250);
    return () => clearTimeout(t);
  }, [query]);

  const filtered = useCallback((): Scan[] => {
    let results = scans.filter(s => !s.isDeleted && !s.isArchived);
    const q = debouncedQuery.trim().toLowerCase();
    if (q) {
      results = results.filter(s =>
        s.name.toLowerCase().includes(q) ||
        s.tags.some(t => t.toLowerCase().includes(q)) ||
        (s.ocrText ?? '').toLowerCase().includes(q) ||
        s.documentType.toLowerCase().includes(q)
      );
    }
    if (filterFavorites) results = results.filter(s => s.isFavorite);
    if (filterOCR) results = results.filter(s => s.ocrCompleted);
    if (filterType) results = results.filter(s => s.documentType === filterType);

    results.sort((a, b) => {
      switch (sort) {
        case 'date_asc':  return a.createdAt.getTime() - b.createdAt.getTime();
        case 'date_desc': return b.createdAt.getTime() - a.createdAt.getTime();
        case 'name_asc':  return a.name.localeCompare(b.name);
        case 'name_desc': return b.name.localeCompare(a.name);
      }
    });
    return results;
  }, [scans, debouncedQuery, filterFavorites, filterOCR, filterType, sort]);

  const results = filtered();
  const hasFilters = filterFavorites || filterOCR || !!filterType;
  const docTypes = [...new Set(scans.map(s => s.documentType))].sort();

  return (
    <AppLayout>
      <div className="p-4 md:p-8 max-w-5xl mx-auto pb-24 md:pb-8 space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Search</h1>

        {/* Search bar */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
            <Input
              ref={inputRef}
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search by name, tag, or text content…"
              className="pl-10 h-11 rounded-xl"
              data-testid="search-input"
            />
            {query && (
              <button className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                onClick={() => { setQuery(''); setDebouncedQuery(''); }}
                data-testid="clear-search">
                <X size={16} />
              </button>
            )}
          </div>

          {/* Filter */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant={hasFilters ? 'default' : 'outline'} size="icon" className="h-11 w-11 rounded-xl shrink-0" data-testid="filter-btn">
                <Filter size={16} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel>Filter</DropdownMenuLabel>
              <DropdownMenuCheckboxItem checked={filterFavorites} onCheckedChange={setFilterFavorites}>
                <Star size={13} className="mr-2" />Favorites only
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem checked={filterOCR} onCheckedChange={setFilterOCR}>
                <FileText size={13} className="mr-2" />OCR completed
              </DropdownMenuCheckboxItem>
              {docTypes.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-xs">Document Type</DropdownMenuLabel>
                  {docTypes.map(t => (
                    <DropdownMenuCheckboxItem key={t} checked={filterType === t}
                      onCheckedChange={v => setFilterType(v ? t : '')}>
                      <span className="capitalize">{t}</span>
                    </DropdownMenuCheckboxItem>
                  ))}
                </>
              )}
              {hasFilters && (
                <>
                  <DropdownMenuSeparator />
                  <button className="text-xs text-destructive px-2 py-1 hover:underline w-full text-left"
                    onClick={() => { setFilterFavorites(false); setFilterOCR(false); setFilterType(''); }}>
                    Clear filters
                  </button>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Sort */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="h-11 w-11 rounded-xl shrink-0" data-testid="sort-btn">
                <SortAsc size={16} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Sort by</DropdownMenuLabel>
              {([['date_desc','Newest first'],['date_asc','Oldest first'],['name_asc','Name A–Z'],['name_desc','Name Z–A']] as [SortMode, string][]).map(([v, l]) => (
                <DropdownMenuCheckboxItem key={v} checked={sort === v} onCheckedChange={() => setSort(v)}>
                  {l}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Results count */}
        {debouncedQuery && (
          <p className="text-sm text-muted-foreground">
            {results.length} result{results.length !== 1 ? 's' : ''} for "{debouncedQuery}"
          </p>
        )}

        {/* Results */}
        {results.length === 0 ? (
          <GlassCard className="py-16 flex flex-col items-center gap-3 text-center">
            <SearchIcon size={40} className="text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">
              {debouncedQuery ? `No results for "${debouncedQuery}"` : 'Start typing to search your documents.'}
            </p>
          </GlassCard>
        ) : (
          <AnimatePresence mode="popLayout">
            <motion.div className="space-y-2"
              initial="hidden" animate="show"
              variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }}>
              {results.map(scan => {
                const snippet = scan.ocrText
                  ? (() => {
                    const q = debouncedQuery.toLowerCase();
                    const idx = scan.ocrText.toLowerCase().indexOf(q);
                    if (idx < 0) return null;
                    const start = Math.max(0, idx - 60);
                    const end = Math.min(scan.ocrText.length, idx + 120);
                    return (start > 0 ? '…' : '') + scan.ocrText.slice(start, end) + (end < scan.ocrText.length ? '…' : '');
                  })()
                  : null;
                return (
                  <motion.div key={scan.id}
                    variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
                    layout>
                    <GlassCard
                      className="flex items-center gap-3 p-3 cursor-pointer hover:border-primary/40 transition-colors"
                      onClick={() => setLocation(`/scan/${scan.id}`)}
                      data-testid={`result-${scan.id}`}
                    >
                      <img src={scan.thumbnail} alt={scan.name}
                        className="w-12 h-16 object-cover rounded-md border border-border flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm truncate">
                          {highlight(scan.name, debouncedQuery)}
                        </p>
                        <p className="text-[11px] text-muted-foreground mb-1">
                          {format(scan.createdAt, 'MMM d, yyyy')} · {scan.pages.length}p
                        </p>
                        {snippet && (
                          <p className="text-[11px] text-muted-foreground line-clamp-2">
                            {highlight(snippet, debouncedQuery)}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          <Badge variant="secondary" className="text-[9px] px-1.5 py-0 capitalize">
                            {scan.documentType}
                          </Badge>
                          {scan.isFavorite && (
                            <Badge variant="outline" className="text-[9px] px-1.5 py-0 text-yellow-500 border-yellow-500/40">
                              Starred
                            </Badge>
                          )}
                          {scan.tags.filter(t => t.toLowerCase().includes(debouncedQuery.toLowerCase())).map(t => (
                            <Badge key={t} variant="outline" className="text-[9px] px-1.5 py-0">
                              {highlight(t, debouncedQuery)}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </GlassCard>
                  </motion.div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </AppLayout>
  );
}
