# Unseen Talent

`unseen-talent-app` is a blind technical assessment and skill verification web application built with TanStack Start, React 19, Vite, Tailwind CSS v4, and Zustand.

## Tech Stack

- **Framework:** TanStack Start & TanStack Router (file-based routing)
- **UI:** React 19, Tailwind CSS v4, shadcn/ui (Radix UI primitives), Lucide icons
- **State & Data:** TanStack Query, Zustand
- **Build & Runtime:** Vite 8, Nitro
- **Testing & Quality:** Vitest, Testing Library, ESLint, Prettier, TypeScript

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_ENABLE_MOCKS` | enabled (`!== "false"`) | Set to `"false"` to disable the in-browser mock API transport and send requests to `VITE_API_BASE_URL`. |
| `VITE_API_BASE_URL` | `""` | Base URL for the backend API (for example `https://api.example.com`). |

## Getting Started

Install dependencies (Node.js 22+ recommended):

```sh
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start the Vite development server
- `npm run build` — Build the production bundle
- `npm run build:dev` — Build in development mode
- `npm run preview` — Preview the production build locally
- `npm test` — Run the Vitest test suite once
- `npm run test:watch` — Run Vitest in watch mode
- `npm run lint` — Run ESLint (including Prettier formatting checks)
- `npm run format` — Format files with Prettier
