# Openclifier

> Turn **any website** into a command-line interface. Clone this repo, point an AI agent at it, and get a working CLI in minutes.

Built on [OpenCLI](https://github.com/jackwener/opencli) — the framework that turns websites into CLIs by reusing your browser's logged-in session. No API keys, no credentials stored.

## How It Works

```
CLI command → Daemon (localhost:19825) → Chrome Extension → Your Browser → Website API → Structured output
```

Your browser does all the authentication. The CLI only receives the data.

## Quick Start: Build a CLI for Any Website

```bash
# 1. Clone and install
git clone https://github.com/lexiitong/openclifier.git mysite-cli
cd mysite-cli
npm install
npm run build

# 2. Connect your browser
# → Open chrome://extensions → Enable Developer Mode
# → Click "Load unpacked" → select the extension/ folder
# → Log into your target website in Chrome

# 3. Let AI build your adapters
# In Claude Code, open the project and run:
/new-site https://mysite.com
```

The `/new-site` slash command walks you (and your AI agent) through the entire process:
1. **Discover** the website's internal API endpoints
2. **Build** CLI commands that call those endpoints
3. **Integrate** with AI agents (AGENT.md, slash commands)

### When done, push to your own repo

```bash
# Create a new repo on GitHub, then:
git remote set-url origin https://github.com/yourname/mysite-cli.git
git push -u origin main
```

## What's Inside

### Framework
| File | Purpose |
|------|---------|
| `PLAYBOOK.md` | Complete methodology guide (API discovery, adapter building, AI integration) |
| `src/clis/_template/` | Starter adapter files — copy and customize for your site |
| `scripts/discover-api.ts.template` | Reusable API discovery script |
| `.claude/commands/new-site.md` | AI-guided slash command for bootstrapping |

### Reference Implementation (Systeme.io)

A complete, working adapter for [systeme.io](https://systeme.io) is included as a reference. It covers all the patterns you'll need:

| Pattern | Example | File |
|---------|---------|------|
| Fetch helpers (utils) | `sioFetch()`, `sioList()` | `src/clis/systemeio/utils.ts` |
| Account / user info | `opencli systemeio me` | `account.ts` |
| Paginated lists | `opencli systemeio contacts --limit 50` | `contacts.ts` |
| Detail by ID | `opencli systemeio funnel-detail 123` | `funnels.ts` |
| Stats / analytics | `opencli systemeio funnel-stats 123` | `funnels.ts` |
| DOM scraping (SSR) | `opencli systemeio mailing-stats 911170` | `emails.ts` |
| Filters | `opencli systemeio funnels --active` | `funnels.ts` |
| Browser helpers | `opencli systemeio launch chrome` | `connect.ts` |
| AI slash command | `/sio what are my funnels?` | `.claude/commands/sio.md` |

### All Systeme.io Commands

```bash
# Account
opencli systemeio me                    # Account info
opencli systemeio domains               # Your domains
opencli systemeio notifications         # Notifications

# Contacts (CRM)
opencli systemeio contacts --limit 50   # List contacts
opencli systemeio contacts-count        # Total count
opencli systemeio contact-fields        # Custom field definitions

# Funnels
opencli systemeio funnels               # List all funnels
opencli systemeio funnels --active      # Active funnels only
opencli systemeio funnel-detail 123     # Funnel details
opencli systemeio funnel-steps 123      # Steps in a funnel
opencli systemeio funnel-stats 123      # Per-step analytics (views, sales, revenue)

# Email Marketing
opencli systemeio newsletters           # Newsletters (with sent, opened, clicks)
opencli systemeio campaigns             # Email campaigns
opencli systemeio campaign-steps 123    # Steps in a campaign
opencli systemeio mailing-stats 911170  # Detailed email stats (open/click/bounce rates)

# Sales & Payments
opencli systemeio transactions          # Sales transactions
opencli systemeio subscriptions         # Active subscriptions

# Automation
opencli systemeio rules                 # Automation rules
opencli systemeio workflows             # Workflows
```

## The 3-Phase Process

> Full details in [PLAYBOOK.md](PLAYBOOK.md)

### Phase 1: API Discovery

Find the website's internal API endpoints using:
- **Browser DevTools** — Network tab, filter by Fetch/XHR
- **Automated probing** — Script that brute-forces endpoint patterns
- **XHR interception** — Capture client-side API calls
- **DOM scraping** — For SSR pages (Next.js, Nuxt) where data is in HTML

### Phase 2: Build Adapters

Create TypeScript adapters in `src/clis/<site>/`:
```typescript
import { cli, Strategy } from '../../registry.js';
import { apiList } from './utils.js';

cli({
  site: 'mysite',
  name: 'items',
  description: 'List items',
  domain: 'mysite.com',
  strategy: Strategy.COOKIE,
  args: [{ name: 'limit', type: 'int', default: 50 }],
  columns: ['id', 'name', 'status'],
  func: async (page, args) => {
    await page.goto('https://mysite.com/dashboard');
    return apiList(page, '/items', { limit: Number(args.limit) });
  },
});
```

### Phase 3: AI Agent Integration

- `AGENT.md` — Command reference for any AI tool (Claude, Cursor, Windsurf)
- `.claude/commands/<site>.md` — Slash command for natural language queries
- `CLAUDE.md` — Full project context for AI agents working in the repo

## Output Formats

All commands support multiple output formats:

```bash
opencli mysite items              # Table (default)
opencli mysite items -f json      # JSON (for scripts & AI)
opencli mysite items -f csv       # CSV
opencli mysite items -f yaml      # YAML
opencli mysite items -f md        # Markdown
```

## Browser Connection

### Method A: Chrome Extension (Recommended)

1. Open `chrome://extensions` → Enable Developer Mode
2. Click **Load unpacked** → select the `extension/` folder
3. Log into your target website
4. Run `opencli doctor` to verify

### Method B: CDP Direct (No extension needed)

```bash
opencli <site> launch chrome                  # Launch with debugging
export OPENCLI_CDP_ENDPOINT=http://127.0.0.1:9222
opencli <site> me                             # Now commands work
```

Works with Chrome, Brave, Edge, or any Chromium browser.

## Prerequisites

- **Node.js** >= 20.0.0
- **Chrome** (or any Chromium browser)
- **Claude Code** (or any AI coding assistant) — for the `/new-site` workflow

## Credits

- Built on [OpenCLI](https://github.com/jackwener/opencli) by [@jackwener](https://github.com/jackwener)
- Framework and methodology developed with Claude

## License

Apache-2.0 (same as OpenCLI)
