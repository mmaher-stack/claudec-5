# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A monthly sales dashboard (Arabic, RTL) for two companies, IPI ("الدولية") and Cosmopolitan ("كوزموبوليتان"). It compares each company's net sales in Odoo with the totals filed on Egypt's ETA e-invoicing system ("المنظومة"). It replaces a static HTML slide deck (`تقرير المبيعات الشهري – نوفمبر 2026.html`). The deck stays local only: `.gitignore` excludes root `*.html` except `index.html`, because the GitHub repo `mmaher-stack/claudec-5` is public.

## Commands

```
npm install
npm run dev       # Vite dev server, http://localhost:5173 (also .claude/launch.json "sales-dashboard")
npm run build     # production build to dist/
npm run deploy    # build + force-push dist/ to the gh-pages branch (scripts/deploy.sh)
```

Live site: https://mmaher-stack.github.io/claudec-5/ (GitHub Pages, served from the `gh-pages` branch root). `vite.config.js` uses `base: './'` so assets resolve under the `/claudec-5/` path. Deploys use a plain branch push, not a GitHub Actions workflow, because the `gh` token has no `workflow` scope. The publishable key is baked into the public bundle, which is fine: RLS allows reads only.

There are no tests or linter. `.env` (gitignored; see `.env.example`) holds `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Architecture

- Vanilla JS + Vite, no framework. `index.html` is the shell, `src/main.js` does everything (loads data, renders the cards, draws the SVG chart, handles the month picker), and `src/style.css` holds light and dark theme variables.
- Data lives in Supabase project `xhvtydzqunndxzmrlyth`. The schema is in `supabase/migrations/`:
  - `companies`: id 1 = IPI, 2 = Cosmopolitan (matches Odoo `res.company` ids). The site shows `name_ar`, which is currently the placeholder names شهيق (IPI) and زفير (Cosmo). `code` (IPI/COSMO) still keys the chart colours.
  - `monthly_sales`: one row per company per month. `invoices`, `returns` and `credit_notes` are positive tax-inclusive EGP. `net_sales` is a generated column (`invoices − returns`).
  - `eta_totals`: ETA totals per period. A row may cover a single month or a range (Jan–Oct 2026 is stored as one combined row). The app shows a monthly ETA ratio only when a single-month row exists. It shows a YTD ETA only when the stored periods start on Jan 1 and end exactly at the selected month.
  - RLS: public `SELECT` only. There are no write policies, so data is loaded with the Supabase MCP / SQL, not from the app.
- The selected month is kept in the URL hash (`#2026-11`).

## Report logic

- **Net sales = posted customer invoices − returns (RRec) only.** Credit notes (RINV) are shown for information and never deducted.
- Odoo source (read-only): `account.move`, `state = posted`, grouped by `invoice_date` month and `amount_total_signed`.
  - Invoices: `move_type = out_invoice` in the "Customer Invoices" journal (IPI 499, Cosmo 693).
  - Returns: `out_refund` in the "Return" journal (IPI 500, Cosmo 694).
  - RINV: `out_refund` in the Customer Invoices journal.
- ETA totals are typed in by hand from the "Tax 8% 2026" workbooks (tax-inclusive, after returns).
- Adding a month: insert two `monthly_sales` rows from Odoo and two single-month `eta_totals` rows.

## Chart colours

The company colours were validated as a 2-slot categorical palette with the dataviz validator. Light mode is IPI `#2868B7` and Cosmo `#D97A1E`; dark mode is `#5B9BE6` and `#D9822B`. The old deck's blue/purple pair failed the colour-blindness checks, so don't go back to it.

## Odoo

Organization policy: never delete any Odoo record. Any Odoo record Claude creates must have "Created by Claude" in its chatter.
