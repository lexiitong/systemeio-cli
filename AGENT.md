# OpenCLI — Systeme.io Agent Instructions

You have access to the `opencli` CLI tool which provides programmatic access to Systeme.io.

## Quick Start

When the user asks about their Systeme.io data, run commands via bash:

```bash
opencli systemeio <command> [args] [-f json|table]
```

## Command Reference

| Command | Description | Key Args |
|---------|-------------|----------|
| `systemeio me` | Account info | — |
| `systemeio contacts` | List contacts | `--limit N` |
| `systemeio contacts-count` | Total contacts | — |
| `systemeio funnels` | List funnels | `--limit N`, `--active true` |
| `systemeio funnel-stats <id>` | Funnel analytics (views, sales, revenue) | funnel ID (positional) |
| `systemeio funnel-steps <id>` | Funnel step list | funnel ID (positional) |
| `systemeio funnel-detail <id>` | Funnel details | funnel ID (positional) |
| `systemeio transactions` | Sales transactions | `--limit N` (min 10) |
| `systemeio subscriptions` | Active subscriptions | `--limit N` |
| `systemeio campaigns` | Email campaigns | `--limit N` |
| `systemeio campaign-steps <id>` | Campaign steps (subject, delay, contacts, mailingId) | campaign ID (positional) |
| `systemeio newsletters` | Newsletters with stats (sent, opened, clicks) | `--limit N` |
| `systemeio mailing-stats <id>` | Detailed email stats (open rate, click rate, bounces, spam) | mailing ID (positional) |
| `systemeio rules` | Automation rules | `--limit N` |
| `systemeio workflows` | Workflows | `--limit N` |
| `systemeio domains` | User domains | — |
| `systemeio notifications` | Notifications | — |
| `systemeio contact-fields` | Contact field definitions | — |

## Connection & Setup

```bash
opencli systemeio setup                          # Step-by-step setup guide
opencli systemeio browsers                       # List available browsers & Chrome profiles
opencli systemeio launch chrome                  # Launch Chrome with CDP debugging
opencli systemeio launch chrome --profile "Work" # Launch with specific profile
opencli systemeio launch brave                   # Launch Brave with CDP debugging
```

**Two connection methods:**
- **Method A (Extension):** Install extension in Chrome, auto-connects. Best for personal use.
- **Method B (CDP):** Launch any Chromium browser with `--remote-debugging-port=9222`, set `OPENCLI_CDP_ENDPOINT`. Best for sharing — no extension needed.

## Tips

- Use `-f json` for structured output you can parse
- Users don't know funnel IDs — look up by name with `funnels` first
- For email stats: `newsletters` shows mailingId → use `mailing-stats <mailingId>` for details
- For campaign email stats: `campaign-steps <id>` shows mailingId → use `mailing-stats <mailingId>`
- Minimum `--limit` is 10; default is 50
- Each command takes ~5-7s (browser round-trip)
- If a command fails, check `opencli doctor` for connectivity

## Discovery

Run `opencli list` to see all available commands (not just systemeio).
