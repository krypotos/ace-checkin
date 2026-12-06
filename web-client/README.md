# Ace Check-in Web Client

Front-desk web app for logging member presence and payments from a laptop at the club.
Greek UI, React + Vite + TypeScript.

## Development

Requires Node 20 (see `.nvmrc`) and the API running on `http://localhost:8000`.

```bash
npm install
npm run dev        # http://localhost:5173, /api is proxied to the server
```

Point the proxy elsewhere with `API_PROXY_TARGET=http://localhost:8765 npm run dev`.

If the server has no `API_KEY` and no `WEB_PASSWORD` set (development mode), login is skipped.
To try the real login flow, start the server with `WEB_PASSWORD` and `SESSION_SECRET` set.

## Scripts

| Command | |
|---|---|
| `npm run dev` | Dev server with API proxy |
| `npm test` | Unit tests (Vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production build into `dist/` |

## How it talks to the API

- The app is served from the same origin as the API (Vite proxy in dev, nginx in production),
  so there is no CORS and no API key in the browser.
- `POST /api/auth/login` with the front-desk password sets an HttpOnly session cookie; every
  other call just sends that cookie. Any 401 sends the user back to the login screen.
- Money amounts arrive as strings (`"25.50"`); timestamps are UTC without a timezone suffix and
  are shown in Athens time (`src/format.ts`).
- All UI text lives in `src/strings.ts`.
