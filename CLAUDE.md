# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this folder is

Not a software project: there is no build, lint, or test tooling, no package manifest, and no git repository. The folder holds one generated artifact:

- `تقرير المبيعات الشهري – نوفمبر 2026.html` — "Monthly Sales Report – November 2026", a self-contained 6-slide HTML presentation in Arabic (Egyptian colloquial, RTL, Cairo font from Google Fonts). It is an export from a deck tool, not hand-written source.

To view it, open the file in a browser (or the built-in browser pane). Navigation: arrow keys, PageUp/PageDown, Space, Home/End; Escape exits.

## Structure of the HTML file (~1.1 MB, ~5,400 lines)

- `<head>`: a strict Content-Security-Policy (no network except Google Fonts; no external scripts or images — keep any edits self-contained), then a huge compiled Tailwind-style `<style>` block (roughly lines 15–5390). Do not hand-edit the CSS.
- Slides are `<section class="deck-slide" id="N">` elements, each with `data-label` (slide title) and `data-speaker-notes`. All text and figures live inside these sections — edit numbers there.
- `<script type="application/json" id="deck-motion">`: per-slide background colour and animation steps. Its `slides` array must have one entry per `.deck-slide`; update it when adding or removing slides.
- A minified inline `<script>` handles 1920×1080 canvas scaling, keyboard/pager navigation and motion. Treat it as vendor code.

The file is mostly CSS, so Grep for a slide's `data-label` or a specific figure instead of reading the whole file. When extracting text with Python on this Windows machine, write output to a UTF-8 file — printing Arabic to the console fails under the default cp1256 encoding.

## Report logic (what the numbers mean)

Two companies: IPI ("الدولية") and Cosmopolitan ("كوزموبوليتان"). All amounts in EGP, tax-inclusive.

- **Net Odoo sales = posted customer invoices (INV) − returns (RRec) only.** Credit notes (RINV) are *not* deducted; they appear on a separate line for information.
- **ETA / e-invoicing totals ("المنظومة")** are entered manually each month from the "Tax 8% 2026" workbooks (tax-inclusive, after returns). Ratio = ETA total ÷ Odoo net sales.
- The live source report is in Odoo under Documents › Sales (summary, by customer, by salesperson, salesperson × customer, with a period filter).

Slide order: 1 title · 2 calculation method · 3 November net sales per company · 4 ETA vs Odoo ratio per company (with notes on why it differs) · 5 monthly net-sales trend chart (Jan–Nov) · 6 year-to-date totals table.

When producing a new month's version, every figure on slides 3–6 changes, and so do the speaker notes and the dates on slides 1–2.

## Odoo

Figures come from Odoo (Odoo MCP tools; related skills: `eta-monthly-sales-tax-report`, `sales-deductions-quarterly-report`). Organization policy: never delete any Odoo record, and any Odoo record Claude creates must have "Created by Claude" in its chatter.
