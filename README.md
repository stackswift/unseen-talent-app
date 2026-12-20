# Unseen Talent

`unseen-talent-app` is a blind technical assessment and skill verification web application built with TanStack Start, React 19, Vite, Tailwind CSS v4, and Zustand.

## Tech Stack

- **Framework:** TanStack Start & TanStack Router (file-based routing)
- **UI:** React 19, Tailwind CSS v4, shadcn/ui (Radix UI primitives), Lucide icons
- **State & Data:** TanStack Query, Zustand
- **Build & Runtime:** Vite 8, Nitro
- **Testing & Quality:** Vitest, Testing Library, ESLint, Prettier, TypeScript

## Environment Variables

See `.env.example`.

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_ENABLE_MOCKS` | `false` (disabled) | Set to `"true"` to opt in to the in-browser mock API transport. |
| `VITE_ENABLE_MSW` | unset | Set to `"false"` to force mocks off (honored alongside `VITE_ENABLE_MOCKS`). |
| `VITE_API_BASE_URL` | `""` | Leave empty to keep all `/api/v1/*` calls relative and routed through the single-origin proxy. |

## API Proxy & Vercel Deployment

All API requests stay relative (`/api/v1/...`) so both local development and Vercel production avoid CORS and mixed-content issues against the single-origin Caddy backend (`http://20.42.96.94`):

- **Local dev (`npm run dev`)**: Vite serves on port `5173` and proxies `/api/v1` to `http://20.42.96.94`.
- **Vercel production**: Nitro's Vercel preset builds the TanStack Start SSR app into `.vercel/output` and compiles the `/api/v1/**` proxy rule in `vite.config.ts` into a CDN-level edge rewrite (`http://20.42.96.94/api/v1/$1`), mirrored in `vercel.json`.

## Getting Started

Install dependencies (Node.js 22+ recommended):

```sh
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start the Vite development server on port 5173
- `npm run build` — Build the production bundle
- `npm run build:dev` — Build in development mode
- `npm run preview` — Preview the production build locally
- `npm test` — Run the Vitest test suite once
- `npm run test:watch` — Run Vitest in watch mode
- `npm run lint` — Run ESLint (including Prettier formatting checks)
- `npm run format` — Format files with Prettier
