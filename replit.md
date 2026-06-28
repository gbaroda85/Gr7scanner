# DocScanner Pro

A production-ready, mobile-first document scanning web application that runs entirely in the browser — no installation required. Rivals premium native scanner apps like Clear Scanner and OpenScanner with a premium glassmorphism + neon UI.

## Run & Operate

- `pnpm --filter @workspace/docscanner run dev` — run the frontend (assigned port via workflow)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9 (strict)
- Frontend: React + Vite + Tailwind CSS + Framer Motion
- Storage: Dexie.js (IndexedDB) — fully offline, zero data loss
- OCR: Tesseract.js (Web Worker, multi-language)
- PDF: jsPDF + pdf-lib
- Export: JSZip, file-saver
- Routing: wouter
- Icons: lucide-react
- UI: shadcn/ui components
- Theme: next-themes (dark/light/system)

## Where things live

- `artifacts/docscanner/src/pages/` — page components (Dashboard, Scanner, Editor, etc.)
- `artifacts/docscanner/src/components/` — reusable UI components
- `artifacts/docscanner/src/lib/` — core services (db, imageProcessor, ocrService, pdfService, exportService)
- `artifacts/docscanner/src/contexts/` — React context providers
- `artifacts/docscanner/src/hooks/` — custom React hooks

## Architecture decisions

- **Pure frontend** — no backend server needed; all scanning, OCR, and PDF generation runs client-side in the browser
- **IndexedDB via Dexie.js** — structured local storage for scans, pages (base64), folders, tags; survives browser refresh
- **Canvas API for image processing** — GPU-accelerated via CSS filters + pixel manipulation fallback; Web Workers for heavy OCR tasks
- **Tesseract.js worker pool** — OCR runs in a Web Worker to avoid blocking the UI thread
- **jsPDF for PDF generation** — client-side PDF assembly with embedded images, metadata, watermarks, and optional password

## Product

- **Scan** — camera capture with edge detection overlay, perspective correction, and auto-enhancement
- **Edit** — full suite: brightness, contrast, saturation, temperature, sharpen, denoise, crop, rotate, flip, plus 10+ filter modes
- **OCR** — Tesseract.js with English, Hindi, Gujarati, and 6 more languages; searchable, editable, exportable
- **Export** — PDF (A4/Letter/Legal/A3/A5, portrait/landscape, margins, DPI, quality, password), JPG, PNG, WEBP, TXT, ZIP
- **Organize** — folders, favorites, tags, archive, trash with restore, batch operations
- **Search** — full-text OCR search across all scans

## User preferences

- Dark mode by default (glassmorphism + neon purple/cyan palette)
- Mobile-first layout with bottom nav; desktop sidebar
- No emojis in UI

## Gotchas

- Camera access requires HTTPS or localhost; on Replit preview this works fine
- Tesseract.js downloads language data on first OCR use (~4-10 MB per language)
- HEIC import requires browser support (Safari only natively); HEIC files may need a polyfill on Chrome
- Large file processing (>50 MB) should use chunked canvas operations to avoid memory pressure
- Base64-encoded pages stored in IndexedDB can grow large; storage analytics page shows usage

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
