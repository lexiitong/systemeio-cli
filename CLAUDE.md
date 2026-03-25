# OpenCLI-SIO — Systeme.io CLI Adapter

## Project Goal
Build a CLI interface for **systeme.io** using the OpenCLI framework. Systeme.io has a limited/poor API, so we use browser automation to scrape and interact with the platform via CLI commands. This enables AI agents (Claude, etc.) to operate systeme.io programmatically.

## Architecture (OpenCLI Framework)
- **Adapters** live in `src/clis/<site>/` as `.ts` or `.yaml` files
- **Browser bridge**: CLI → HTTP → daemon (port 19825) → WebSocket → Chrome extension → Chrome APIs
- **Strategies**: PUBLIC (no browser), COOKIE (reuse login), HEADER, INTERCEPT (capture XHR), UI (click/type)
- **Registry**: `cli()` function in TS adapters registers commands globally
- **Pipeline**: YAML adapters define declarative fetch/evaluate/map/filter/limit steps

## Commands
```bash
npm run dev          # Run CLI in dev mode (tsx)
npm run build        # Build to dist/
npm test             # Unit tests
npm run test:all     # All tests
opencli doctor       # Check daemon + extension health
opencli explore <url> # Discover API endpoints on a site
opencli synthesize   # Generate adapter from explore results
```

## Key Files
- `src/registry.ts` — Command registry and `cli()` function
- `src/execution.ts` — Command dispatch, arg validation, browser setup
- `src/pipeline/executor.ts` — YAML pipeline runner
- `src/daemon.ts` — Local daemon server
- `src/browser/page.ts` — Browser Page abstraction
- `src/clis/` — All site adapters

## Conventions
- TS adapters use `cli({...})` to register; export nothing
- YAML adapters use pipeline steps: navigate, evaluate, fetch, map, filter, limit
- Browser commands must specify `strategy` and `domain`
- Output columns define table rendering schema
- Lazy loading via manifest — run `npm run build` after adding adapters

## Systeme.io Adapters (src/clis/systemeio/)

### Available Commands
```bash
opencli systemeio me                    # Account info
opencli systemeio domains               # User domains
opencli systemeio notifications         # Notifications

opencli systemeio contacts --limit 50   # List contacts
opencli systemeio contacts-count        # Total contact count
opencli systemeio contact-fields        # Custom field definitions

opencli systemeio funnels               # List all funnels
opencli systemeio funnel-detail <id>    # Funnel details
opencli systemeio funnel-steps <id>     # List funnel steps
opencli systemeio funnel-stats <id>     # Per-step stats (views, opt-ins, sales, revenue)

opencli systemeio transactions          # Sales transactions
opencli systemeio subscriptions         # Active subscriptions

opencli systemeio campaigns             # Email campaigns
opencli systemeio campaign-steps <id>   # Campaign steps (subject, delay, mailingId)
opencli systemeio newsletters           # Newsletters with stats (sent, opened, clicks)
opencli systemeio mailing-stats <id>    # Detailed email stats (open/click/bounce rates)

opencli systemeio rules                 # Automation rules
opencli systemeio workflows             # Workflows
```

### API Base & Patterns
- Base: `https://systeme.io/api/dashboard`
- Auth: COOKIE strategy (reuses browser session)
- Pagination: `pagination[limit]=N` (min 10), response: `{items: [...], hasMore: bool}`
- Filtering: `filter[key]=value` (e.g. `filter[isActive]=true`)
- All API calls go through browser's `fetch()` with `credentials: 'include'`

### Browser Connection
Two methods for connecting to systeme.io:
- **Extension mode** (default): Install `extension/` in Chrome, auto-connects via daemon on port 19825
- **CDP mode**: `OPENCLI_CDP_ENDPOINT=http://127.0.0.1:9222` — direct connection, no extension needed

Helper commands:
- `opencli systemeio setup` — step-by-step guide
- `opencli systemeio browsers` — list browsers and Chrome profiles
- `opencli systemeio launch chrome --profile "Name"` — launch browser with debugging

### Adding New Adapters
1. Find the API endpoint (use `scripts/explore-sio.ts` or browser DevTools)
2. Create adapter in `src/clis/systemeio/` using `sioList()` or `sioFetch()` from `utils.ts`
3. Run `npm run build`
