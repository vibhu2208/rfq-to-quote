# Playwright (local latency repro)

These specs are **not** wired into CI. They exist to reproduce production DB latency locally.

## Setup

```bash
npm install
npx playwright install chromium
```

Export login credentials (same as your seeded admin):

```bash
export E2E_EMAIL=you@example.com
export E2E_PASSWORD=your-password
```

## Run with artificial API delay

The config starts `npm run dev` with `DEV_API_DELAY_MS=2000` unless `PLAYWRIGHT_SKIP_WEBSERVER=1`.

```bash
npm run test:e2e
```

To use an already-running dev server:

```bash
DEV_API_DELAY_MS=2000 PLAYWRIGHT_SKIP_WEBSERVER=1 npm run test:e2e
```

Reports are written to `e2e/playwright-report/`.