---
name: systemeio-assistant
description: "AI assistant for Systeme.io operations. Use when the user asks about their funnels, contacts, sales, email campaigns, automation rules, or any Systeme.io data. Translates natural language queries into opencli commands and interprets the results."
---

# Systeme.io Assistant

> Natural language interface for Systeme.io via opencli. Query contacts, funnels, sales, campaigns, and more without touching the UI.

## When to Use

- User asks about their Systeme.io data ("how many contacts do I have?", "show me my funnels")
- User wants funnel analytics ("what's the conversion rate on my astro funnel?")
- User needs sales reports ("show recent transactions", "who are my subscribers?")
- User asks about email campaigns or automation rules
- User wants to cross-reference data ("which funnels have the best revenue per pageview?")

## Prerequisites

- OpenCLI installed and built (`npm run build` in the opencli-sio project)
- Chrome running with the OpenCLI Browser Bridge extension loaded
- User logged into systeme.io in Chrome
- Run `opencli doctor` to verify connectivity

## Available Commands

All commands support `--format json` for structured output and `--format table` (default) for human-readable output.

### Account
```bash
opencli systemeio me                          # Account info (name, plan, timezone, subdomain)
opencli systemeio domains                     # List domains
opencli systemeio notifications               # System notifications
```

### Contacts (CRM)
```bash
opencli systemeio contacts --limit 50         # List contacts (email, name, tags, status)
opencli systemeio contacts-count              # Total contact count
opencli systemeio contact-fields              # Custom field definitions (slugs for filtering)
```

### Funnels (Sales Funnels)
```bash
opencli systemeio funnels                     # List all funnels (name, status, URL)
opencli systemeio funnels --active true       # Only active funnels
opencli systemeio funnel-detail <funnel-id>   # Single funnel details (domain, payment methods)
opencli systemeio funnel-steps <funnel-id>    # List all steps in a funnel (squeeze, sales, order pages)
opencli systemeio funnel-stats <funnel-id>    # Per-step statistics:
                                              #   - Page views (unique)
                                              #   - Opt-ins (count + rate)
                                              #   - Sales (count + rate)
                                              #   - Revenue
                                              #   - Earnings per pageview
                                              #   - Total revenue + average cart value
```

### Sales & Payments
```bash
opencli systemeio transactions --limit 50     # Sales transactions (customer, offer, amount, date)
opencli systemeio transactions --limit 250    # Fetch ALL transactions (multi-page, ~11s)
opencli systemeio subscriptions               # Subscriptions (name, email, plan, amount, interval, status)
```

### Email Marketing
```bash
opencli systemeio campaigns                   # Email campaigns (name, step count, sender)
opencli systemeio newsletters                 # Sent newsletters (subject, tags, sent status)
```

### Automation
```bash
opencli systemeio rules --limit 50            # Automation rules (trigger → action, active status)
opencli systemeio workflows                   # Workflows (name, active status)
```

## Query Translation Guide

When the user asks a question in natural language, translate it to one or more opencli commands:

| User says | Command(s) to run |
|-----------|-------------------|
| "How many contacts do I have?" | `opencli systemeio contacts-count` |
| "Show me my funnels" | `opencli systemeio funnels` |
| "What are the stats for funnel X?" | First `opencli systemeio funnels -f json` to find the ID, then `opencli systemeio funnel-stats <id>` |
| "Show me recent sales" | `opencli systemeio transactions` |
| "Which funnels are performing best?" | `opencli systemeio funnels -f json`, then `opencli systemeio funnel-stats <id> -f json` for each, compare revenue/pageview |
| "Who are my subscribers?" | `opencli systemeio subscriptions` |
| "List my email campaigns" | `opencli systemeio campaigns` |
| "What automation rules do I have?" | `opencli systemeio rules` |
| "Show me my account info" | `opencli systemeio me` |
| "What's my conversion rate on [funnel name]?" | Find funnel ID from `funnels`, then run `funnel-stats <id>` |

## Multi-Step Analysis Patterns

### Funnel Performance Report
```bash
# 1. Get all funnels
opencli systemeio funnels -f json > /tmp/funnels.json

# 2. For each funnel, get stats
opencli systemeio funnel-stats <id1> -f json
opencli systemeio funnel-stats <id2> -f json

# 3. Compare and rank by revenue, conversion rate, earnings/pageview
```

### Contact Analysis
```bash
# 1. Get total count
opencli systemeio contacts-count

# 2. Get recent contacts with details
opencli systemeio contacts --limit 50 -f json

# 3. Cross-reference with transactions
opencli systemeio transactions -f json
```

### Revenue Report
```bash
# 1. Get all transactions
opencli systemeio transactions --limit 50 -f json

# 2. Get subscriptions
opencli systemeio subscriptions -f json

# 3. Summarize: total revenue, recurring revenue, average order value
```

## Important Notes

- **Authentication**: Commands use the browser's logged-in session. If commands fail, the user may need to log in again in Chrome.
- **Pagination**: Min 10, max 50 per page, default 50. For `--limit > 50`, `sioList()` auto-paginates using cursor-based `pagination[startFrom]=<lastId>`. Use large limits freely (e.g. `--limit 500` to get all contacts).
- **Speed**: Each command takes ~5-7 seconds (browser round-trip). Multi-page fetches add ~2s per extra page.
- **JSON output**: Always use `-f json` when you need to parse or cross-reference data programmatically.
- **Funnel IDs**: Users rarely know their funnel IDs. Always look up by name first using `opencli systemeio funnels`.
- **Offer names**: Transactions show the offer/plan name from `pricePlan.name`. Subscriptions show plan, amount, and billing interval.
