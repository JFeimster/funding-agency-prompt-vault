# The Funding Agency Prompt Vault

A CAPITAL AMMO local-first workstation for 40 approved prompts from two AI Agent Arsenal packages. React, TypeScript, Vite, React Router, CSS tokens, Lucide icons, browser local storage, Vitest.

## Run

`npm ci`
`npm run dev`

Open `http://localhost:5173/`. No login or API keys are required.

## Validate

`npm run validate:source` checks pinned package hashes and 25 + 15 approved prompts.
`npm run validate:routes` checks all 67 concrete routes.
`npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` check implementation.

## Content and privacy

Canonical packages are vendored in `data/packages/`; generated registries are in `src/data/`. Prompt IDs, templates, variables, and provenance remain unchanged. Only favorites, recent IDs, personal collections, stacks and context profiles persist in browser local storage. No AI API, database, auth, or automatic funding submission exists. Avoid entering sensitive client data.

The 305 legacy broker prompts are private and excluded. `robots.txt`, page metadata, and Vercel headers keep this build noindex/nofollow. Production release is not authorized by the local build.
