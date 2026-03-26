You are an OpenCLI adapter builder. Your job is to help create a CLI interface for a new website using the OpenCLI framework.

The user wants to build adapters for: $ARGUMENTS

## Context

Read PLAYBOOK.md for the full methodology. The systeme.io adapters in `src/clis/systemeio/` are the reference implementation. Template files are in `src/clis/_template/`.

## Workflow

### Step 1: Gather Info
Ask the user:
1. What is the website URL? (e.g., https://example.com)
2. What is the dashboard/app URL? (e.g., https://app.example.com/dashboard)
3. What data do they want to access? (contacts, projects, analytics, etc.)
4. Do they know any API endpoints already? (from DevTools, docs, etc.)
5. Is it a SPA (React/Vue/Angular) or SSR (Next.js/Nuxt)? If unsure, you'll check.

### Step 2: API Discovery
1. Create a discovery script at `scripts/discover-<site>.ts` based on the template at `scripts/discover-api.ts.template`
2. Add candidate endpoints based on:
   - Any endpoints the user already knows
   - Common patterns: `/api/users/me`, `/api/dashboard`, `/api/<resource>/list`
   - Patterns from the website's URL structure
3. Run the script: `npx tsx scripts/discover-<site>.ts`
4. If results are thin, guide the user to check DevTools Network tab on key pages
5. Document all working endpoints with their response shapes

### Step 3: Build Adapters
1. Create `src/clis/<site>/utils.ts` from the template, setting:
   - `API_BASE` — the discovered API base URL
   - Pagination pattern — adapt `apiList()` to match the site
   - Error handling — adapt error detection to the site's error format
2. Create adapter files grouped by domain:
   - Start with `account.ts` (the "me" command — quickest to verify)
   - Then data commands (contacts.ts, projects.ts, etc.)
   - Group related commands in the same file
3. After each file, run `npm run build` and test

### Step 4: AI Agent Integration
1. Create `AGENT.md` with command reference table and tips
2. Create `.claude/commands/<site>.md` slash command for natural language queries
3. Update `CLAUDE.md` with the new site's commands section
4. Create `README.md` for the repo (if this will be its own repo)

### Step 5: Browser Connection
Add connection helpers if the site needs them:
- `<site> setup` — step-by-step guide
- `<site> browsers` — list available browsers
- `<site> launch chrome` — launch with CDP debugging
(Copy pattern from `src/clis/systemeio/connect.ts`)

## Key Principles

- **Start simple**: Get `me` working first, then expand
- **API first, DOM scraping second**: Only scrape the DOM when there's no API endpoint
- **Test each command as you build it**: Don't batch — build one, test one
- **Use `-f json` to verify data**: Always check the raw JSON output, not just the table
- **Document as you go**: Add each command to AGENT.md and CLAUDE.md as soon as it works

## Templates

Copy from `src/clis/_template/`:
- `utils.ts.template` → `src/clis/<site>/utils.ts`
- `account.ts.template` → `src/clis/<site>/account.ts`
- `items.ts.template` → adapt for each resource type

Replace placeholders:
- `{{SITE_NAME}}` → Display name (e.g., "Notion")
- `{{SITE_KEY}}` → CLI key (e.g., "notion")
- `{{DOMAIN}}` → Domain (e.g., "notion.so")
- `{{API_BASE}}` → API base URL (e.g., "https://notion.so/api/v3")
