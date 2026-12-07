# PolicyEngine app v2

A modern web application for policy analysis and simulation, built with React, TypeScript, and Next.js.

## Getting started

### Prerequisites

- Bun 1.2.21 (https://bun.sh), as pinned in `package.json`
- Node.js 22 or higher. Use Node 26 to match the CI Tests jobs.

### Installation

```bash
make install
```

### Development

Start the website and calculator dev servers:

```bash
make dev
```

The website runs on the first free port from 3000 (http://localhost:3000) and the calculator on the next free port after it. Set `WEBSITE_PORT` or `CALCULATOR_PORT` to pin either one.

### Building

Build the website and the calculator:

```bash
make build
```

### Storybook

```bash
cd app && bun run storybook
```

### Testing

Run tests:

```bash
make test
```

Run linters:

```bash
make lint
```

Type-check:

```bash
make typecheck
```

Format code:

```bash
make format
```

## Sign-in and saved work (v3 workspace)

The v3 workspace (the flagship shell: Ask, Build, Reforms, reports and the
account page) can sign users in with social sign-on (Auth0) and save their
reforms and reports to their PolicyEngine account through the PolicyEngine
API (`/v2/me` and `/v2/user-*`). Sign-in requires the four settings below at
build time (see `calculator-app/.env.example`). The US workspace is on by
default. To enable the UK workspace, set `NEXT_PUBLIC_FLAGSHIP_SHELL_UK=true`.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_AUTH_ENABLED` | `true` turns sign-in on |
| `NEXT_PUBLIC_AUTH0_DOMAIN` | Auth0 (custom) domain |
| `NEXT_PUBLIC_AUTH0_CLIENT_ID` | SPA application for the environment |
| `NEXT_PUBLIC_AUTH0_AUDIENCE` | PolicyEngine API resource server identifier |

The calculator browser sends PolicyEngine Public API requests to its own
route, `/api/policyengine/{API path}`. Saved-work requests carry the user's
token or browser user ID. The route adds the calculator's server credential
when configured. Production deployments default to the production API.
Set `POLICYENGINE_API_URL` to the staging API for previews and local work
(see `calculator-app/.env.example`).

- With sign-in configured in the US or UK workspace, saved reforms and reports
  go to the PolicyEngine API. Signed in, they belong to the account. Signed
  out, they belong to this browser's unauthenticated user. The calculator
  generates a random UUID on first use and sends it in the
  `PolicyEngine-Unauthenticated-User` header. It keeps the UUID in localStorage
  (`pe-browser-user-id`) with no expiry, or in memory for the current page if
  localStorage is unavailable. Keep this credential out of URLs and logs.
- A saved reform is a pointer to its PolicyEngine API policy (with its
  name, baseline and origin); its changes are read back from the policy.
  Running a report creates simulations and a report in the API and reuses the
  saved reform's policy when available.
- Signing in upgrades the browser's unauthenticated user
  (`POST /v2/me/upgrade`). On a first sign-in, an existing unauthenticated user
  becomes the account. For an existing account, the API moves the browser's saved
  work into it. The browser then starts over with a new UUID. A failed upgrade
  keeps the UUID so the next sign-in tries again.
- With sign-in off, and outside the US and UK, saved work stays in this
  browser, in v3's own keys.
- The legacy calculator (policies, households, simulations and reports
  built outside the workspace) has no sign-in and keeps its saved work in
  localStorage, as before. v3 never reads or writes that storage.

## Project structure

```
.
├── website/             # Next.js website (policyengine.org)
├── calculator-app/      # Next.js calculator (app.policyengine.org)
├── app/                 # Calculator source shared by calculator-app, Storybook and Vitest
│   ├── src/             # Source files and the data files the website reads
│   └── public/          # Static files (calculator-app/public links here)
├── packages/            # Workspace packages for Public API forwarding and the browser API client
├── .github/             # GitHub Actions workflows
└── Makefile             # Build commands
```

## Deployment

Vercel builds and deploys two projects from this repository: `policyengine-website` (root `website/`, serving policyengine.org) and `policyengine-calculator-next` (root `calculator-app/`, serving app.policyengine.org). Pushes to main deploy to production, and pull requests get preview deployments.

## Development workflow

1. Create a new branch from main
2. Make your changes
3. Format with `make format`, then run `make lint`, `make typecheck` and `make test`. CI checks formatting and runs the same linters, type checks and tests, plus a build (see "Before committing" in `docs/engineering/skills/repository-guidance.md`)
4. Create a pull request
5. Once approved and merged, changes deploy automatically

## Technologies

- React 19
- TypeScript
- Next.js
- Vite (Storybook and Vitest only)
- Redux Toolkit
- React Query
- React Router
- Plotly.js for visualisations
