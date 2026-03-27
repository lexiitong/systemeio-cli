# OpenCLI-SIO — Systeme.io & Higgsfield.ai CLI Adapters

## Project Goal
Build CLI interfaces for **systeme.io** and **higgsfield.ai** using the OpenCLI framework. These sites have limited/no APIs, so we use browser automation to scrape and interact with the platforms via CLI commands. This enables AI agents (Claude, etc.) to operate them programmatically.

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
- Pagination: `pagination[limit]=N` (min 10, max 50), response: `{items: [...], hasMore: bool}`
- Cursor pagination: `pagination[startFrom]=<lastItemId>` — works on all list endpoints
- `sioList()` handles multi-page fetching automatically when `limit > 50`
- Filtering: `filter[key]=value` (e.g. `filter[isActive]=true`)
- All API calls go through browser's `fetch()` with `credentials: 'include'`
- Offer/plan names live in `paymentItems[0].orderItem.pricePlan.name` (not `productName`)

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

## Higgsfield.ai Adapters (src/clis/higgsfield/)

### Available Commands
```bash
opencli higgsfield me                    # Account info (Clerk session)

# Image generation (UI automation — ~90-120s per generation)
opencli higgsfield generate "<prompt>"   # Generate image from text prompt
opencli higgsfield generate "<prompt>" --count 4 --unlimited --extra-free
opencli higgsfield generate-ref "<prompt>" "<image-path>"  # With reference image

opencli higgsfield history --limit 10    # List recent generations
opencli higgsfield get-image 1           # Get URL of most recent image

# Browser connection
opencli higgsfield setup                 # Setup guide
opencli higgsfield browsers              # List available browsers
opencli higgsfield launch chrome         # Launch with CDP debugging
```

### Generation Options
- `--model`: Model slug (default: `nano_banana_2`)
- `--count`: Number of images 1-4 (default: 1)
- `--unlimited`: Use unlimited credits toggle (default: true)
- `--extra-free`: Enable "Extra free gens" toggle (default: true)
- `--wait`: Wait for completion and return URLs (default: true)
- `--timeout`: Max seconds to wait (default: 120)

### Technical Notes
- **No REST API** — Higgsfield is fully SSR with React Server Components
- **All commands use UI automation** (COOKIE strategy + DOM manipulation)
- **Clerk authentication** — uses browser session cookies
- **Timeout**: Set `OPENCLI_BROWSER_COMMAND_TIMEOUT=300` for generation commands
- **Image CDN**: Generated images served via `images.higgs.ai` → `d8j0ntlcm91z4.cloudfront.net`
- **Modals**: The adapter auto-dismisses promo popups (e.g. "Continue generating")
