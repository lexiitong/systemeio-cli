# Systeme.io CLI

> Turn [Systeme.io](https://systeme.io) into a command-line interface. Query contacts, funnels, sales, campaigns, and automation — all from your terminal or via AI agents.

Built on [OpenCLI](https://github.com/jackwener/opencli) — the framework that turns any website into a CLI by reusing your browser's logged-in session.

## Why?

Systeme.io's API is limited. This CLI gives you **full programmatic access** to your dashboard data by connecting to your authenticated browser session. No API keys needed, no credentials stored — it talks to systeme.io through your Chrome session.

**Perfect for AI agents**: Claude Code, Cursor, Windsurf, or any AI tool can use these commands to answer questions about your systeme.io account in natural language.

## Quick Start

```bash
# 1. Clone and install
git clone https://github.com/lexiitong/systemeio-cli.git
cd systemeio-cli
npm install
npm run build

# 2. Connect your browser (choose one method)

# Method A: Chrome Extension (recommended)
# → Open chrome://extensions → Enable Developer Mode
# → Click "Load unpacked" → select the extension/ folder
# → Log into systeme.io in Chrome

# Method B: CDP Direct (any Chromium browser, no extension)
# → Launch: npx tsx src/main.ts systemeio launch chrome
# → Log into systeme.io in the launched browser
# → Set: export OPENCLI_CDP_ENDPOINT=http://127.0.0.1:9222

# 3. Test
npx tsx src/main.ts systemeio me
```

## Commands

### Account
```bash
opencli systemeio me                  # Account info
opencli systemeio domains             # Your domains
opencli systemeio notifications       # Notifications
```

### Contacts (CRM)
```bash
opencli systemeio contacts            # List contacts (email, name, tags, status)
opencli systemeio contacts --limit 50 # With pagination
opencli systemeio contacts-count      # Total count (e.g. 8,362)
opencli systemeio contact-fields      # Custom field definitions
```

### Funnels
```bash
opencli systemeio funnels             # List all funnels
opencli systemeio funnels --active    # Active funnels only
opencli systemeio funnel-detail 123   # Funnel details
opencli systemeio funnel-steps 123    # List steps in a funnel
opencli systemeio funnel-stats 123    # Per-step analytics:
                                      #   page views, opt-ins, conversion rates,
                                      #   sales, revenue, earnings per pageview
```

Example output for `funnel-stats`:
```
┌─────────────────────┬───────────┬────────┬───────────┬───────┬───────────┬─────────┐
│ Name                │ PageViews │ OptIns │ OptInRate │ Sales │ SalesRate │ Revenue │
├─────────────────────┼───────────┼────────┼───────────┼───────┼───────────┼─────────┤
│ Landing Page        │ 1418      │ 0      │ -         │ -     │ -         │ -       │
│ Order Form          │ 28        │ 0      │ -         │ 5     │ 18%       │ €88.00  │
│ ── TOTAL            │           │        │           │       │           │ €122.00 │
└─────────────────────┴───────────┴────────┴───────────┴───────┴───────────┴─────────┘
```

### Sales & Payments
```bash
opencli systemeio transactions        # Sales transactions
opencli systemeio subscriptions       # Active subscriptions
```

### Email Marketing
```bash
opencli systemeio newsletters         # Newsletters (with sent, opened, clicks)
opencli systemeio campaigns           # Email campaigns
opencli systemeio campaign-steps 123  # Steps in a campaign (subject, delay, mailingId)
opencli systemeio mailing-stats 911170  # Detailed stats for any email:
                                      #   open rate, click rate, bounced, spam reports
```

Example output for `mailing-stats`:
```
┌──────────────────┬────────┬───────┐
│ Metric           │ Value  │ Count │
├──────────────────┼────────┼───────┤
│ Subject          │ ...    │       │
│ Emails Sent      │ 4624   │       │
│ Open Rate        │ 25.15% │ 1219  │
│ Click Rate       │ 6.04%  │ 293   │
│ Bounced Rate     │ 0.41%  │ 20    │
│ Spam Report Rate │ 0.57%  │ 2     │
└──────────────────┴────────┴───────┘
```

### Automation
```bash
opencli systemeio rules               # Automation rules (triggers → actions)
opencli systemeio workflows           # Workflows
```

### Connection Helpers
```bash
opencli systemeio setup               # Step-by-step setup guide
opencli systemeio browsers            # List available browsers & Chrome profiles
opencli systemeio launch chrome       # Launch Chrome with CDP debugging
opencli systemeio launch brave        # Launch Brave with CDP debugging
opencli systemeio launch chrome --profile "Work"  # Specific Chrome profile
```

## Output Formats

All commands support multiple output formats:

```bash
opencli systemeio funnels             # Table (default, human-readable)
opencli systemeio funnels -f json     # JSON (for scripts & AI agents)
opencli systemeio funnels -f yaml     # YAML
opencli systemeio funnels -f csv      # CSV
opencli systemeio funnels -f md       # Markdown
```

## AI Agent Integration

### Claude Code

A slash command is included. Use it directly:

```
/sio how many contacts do I have?
/sio what are my best performing funnels?
/sio show me recent sales
```

### Any AI Agent (Cursor, Windsurf, etc.)

The `AGENT.md` file at the project root provides instructions that any AI tool will pick up automatically. The agent learns to:

1. Translate natural language → opencli commands
2. Look up funnel IDs by name before querying stats
3. Chain commands for multi-step analysis
4. Present results conversationally

### Programmatic / Scripts

```bash
# Get funnel stats as JSON, pipe to jq
opencli systemeio funnel-stats 4732269 -f json | jq '.[].revenue'

# Export contacts to CSV
opencli systemeio contacts --limit 1000 -f csv > contacts.csv

# Quick revenue check
opencli systemeio transactions -f json | jq '[.[].amount | tonumber] | add'
```

## Browser Connection

Two methods — choose what works for you:

### Method A: Chrome Extension (Recommended for personal use)

1. Open `chrome://extensions` in Chrome
2. Enable **Developer Mode** (top-right toggle)
3. Click **Load unpacked** → select the `extension/` folder from this repo
4. Log into systeme.io in Chrome
5. Run `opencli doctor` to verify

### Method B: CDP Direct (Best for sharing / teams)

No extension needed. Works with Chrome, Brave, Edge, or Chromium.

```bash
# Launch browser with debugging
opencli systemeio launch chrome

# Or with a specific Chrome profile
opencli systemeio launch chrome --profile "Work"

# Set the connection endpoint
export OPENCLI_CDP_ENDPOINT=http://127.0.0.1:9222

# Now all commands work
opencli systemeio me
```

## How It Works

```
You (CLI) → Daemon (localhost:19825) → Chrome Extension → Your Browser → systeme.io
```

1. **You run a command** — e.g. `opencli systemeio funnels`
2. **OpenCLI daemon** relays it to the Chrome extension via WebSocket
3. **Extension executes** `fetch()` in your browser with your logged-in cookies
4. **Data comes back** as structured JSON → rendered as table/json/csv

Your credentials **never leave the browser**. The CLI only receives the API response data.

## Prerequisites

- **Node.js** >= 20.0.0
- **Chrome** (or any Chromium browser) — logged into systeme.io

## Project Structure

```
src/clis/systemeio/
├── utils.ts          # Shared API fetch helpers (sioFetch, sioList)
├── account.ts        # me, domains, notifications
├── contacts.ts       # contacts, contacts-count, contact-fields
├── funnels.ts        # funnels, funnel-detail, funnel-steps, funnel-stats
├── transactions.ts   # transactions, subscriptions
├── emails.ts         # campaigns, campaign-steps, newsletters, mailing-stats
├── automation.ts     # rules, workflows
└── connect.ts        # setup, browsers, launch
```

## Adding New Commands

1. Find the API endpoint (use browser DevTools → Network tab on systeme.io)
2. Create/edit an adapter in `src/clis/systemeio/`
3. Use `sioList()` for paginated endpoints or `sioFetch()` for single responses
4. Run `npm run build`

Example:
```typescript
import { cli, Strategy } from '../../registry.js';
import { sioList } from './utils.js';

cli({
  site: 'systemeio',
  name: 'my-command',
  description: 'Description here',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [{ name: 'limit', type: 'int', default: 50 }],
  columns: ['id', 'name'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    return sioList(page, '/customer/endpoint/list', { limit: Number(args.limit) });
  },
});
```

## Credits

- Built on [OpenCLI](https://github.com/jackwener/opencli) by [@jackwener](https://github.com/jackwener)
- Systeme.io API discovery and adapter development powered by Claude

## License

Apache-2.0 (same as OpenCLI)
