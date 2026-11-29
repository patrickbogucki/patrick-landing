# AGENTS.md

Guidance for AI coding agents working in this repository.

## Git Workflow

- **Always create a new branch when starting new work.** Never commit or make new feature/fix changes directly on `main`.

## Commands

```bash
npm run dev      # Start dev server at http://localhost:3000
npm run build    # Production build
npm run lint     # Run ESLint
```

No test suite is configured. Always run `npm run lint` and `npm run build` after code changes to verify everything compiles cleanly.

## Architecture

Single-page Next.js 16 portfolio site (App Router). The layout is locked to dark mode via `className="dark"` on `<html>` in `src/app/layout.tsx`.

**Key paths:**
- `src/app/page.tsx` — Entry page passing project data to `PortfolioLanding`
- `src/app/layout.tsx` — Root layout, metadata, and Google Fonts (`Archivo`, `JetBrains_Mono`)
- `src/app/globals.css` — Tailwind v4 setup, shadcn theme tokens, and portfolio kinetic-split / responsive styles
- `src/components/portfolio/PortfolioLanding.tsx` — Split kinetic hero, `CONTACT_LINKS`, and projects section
- `src/components/portfolio/ChamferButton.tsx` — Chamfered contact buttons (supports both primary and dark mirror layers)
- `src/components/portfolio/ProjectCard.tsx` — Project card component
- `src/data/projects.json` — Portfolio project entries
- `src/components/ui/` — shadcn/ui components (import primitives from unified `radix-ui`)
- `src/lib/utils.ts` — `cn()` helper (`clsx` + `tailwind-merge`)
- `designs/` — Pencil design files (`.pen`), not part of the build

**Import alias:** `@/` maps to `src/`.

## Conventions

- **Icons:** Use `lucide-react` for iconography.
- **Colors & Typography:** High-contrast `#0A0A0A` ink / `#F4F4F2` paper with `#39FF14` acid-green accent; `Archivo` display headings and `JetBrains Mono` body/UI text.
- **Accessibility & Motion:** Preserve `prefers-reduced-motion` fallbacks and keep the dark hero mirror layer (`aria-hidden="true"`, `pointer-events: none`) purely visual.
- **Adding shadcn components:** `npx shadcn@latest add <component>` (uses the unified `radix-ui` package).
