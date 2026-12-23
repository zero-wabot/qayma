# قايمة (Qayma) — from a WhatsApp price list to a catalog a bot can use

A small tool for the way shops in Egypt actually write their prices: a message on WhatsApp, half
Arabic-Indic digits, half Latin, "ج.م" on one line and nothing on the next, section headings, aliases
in brackets, and a range where the owner was not sure.

Paste that list and Qayma gives back a clean table — **product, aliases, price, unit, section** — that
you can edit, copy as JSON, or download as CSV and drop straight into a shop bot's product list.

Live: **https://zero-wabot.github.io/qayma/**

---

## The problem

Setting up a WhatsApp shop bot starts with the owner's price list. The list is never data. It is a
WhatsApp message: `كشري كبير ٤٥`, `بيبسي (ببسي، كولا) ازازة ١٥`, `رز بلبن - ٢٠`, `المشروبات:` as a
heading. Someone has to retype all of it by hand into a form, one product at a time, before the bot
can answer a single question. That hour of typing is where most small shops stop.

Qayma does the typing. It reads the list the way it was written and produces the rows.

## What it reads

- **Digits**: `٤٥`, `45`, `۲۵` (Arabic-Indic and Persian digits both become numbers).
- **Currency**: `ج.م`, `جنيه`, `EGP`, `ريال`, `$`, `LE` — with or without a space.
- **Separators**: spaces, `-`, `:`, `=`, tabs, `بـ`.
- **Units**: كيلو، كجم، علبة، ازازة، كوباية، طبق، قطعة، كيس، لتر، ساندوتش، كرتونة، دستة and more.
- **Aliases** in brackets: `بيبسي (ببسي، كولا، بيبسي كانز)` → three alternate keywords on one product.
- **Sections**: a line that is only a heading ending in `:` (`المشروبات:`) is applied to the rows
  under it, not turned into a fake product.
- **Ranges**: `20-25` keeps 20 as the price and flags the row so the owner checks it.
- **Lines with no price** are not silently dropped. They are listed under "محتاج مراجعة" and kept out
  of the exported catalog, because a bot that invents a price is worse than a bot that has no row.

## How it is built

No framework, no build step, no backend, no account. Three files:

```
index.html    the page
styles.css    the look
parser.js     the whole engine: normalisation, line parsing, catalog + CSV export
app.js        the table, editing, copy/export
tests/parser.test.mjs   the checks below
```

The engine folds what Arabic writers swap freely (أ إ آ → ا، ى → ي، ة → ه، diacritics and tatweel
removed, bidi marks stripped) so that matching survives it, and keeps the original spelling for the
table the owner reads.

## Tests

```bash
node tests/parser.test.mjs
```

27 checks: Arabic-Indic and Persian digits, aliases, units, currency words, dash separators, ranges,
section headings, missing prices, the catalog shape, the CSV header, and `نص فرخة` (half a chicken at
full price, not quantity 0.5).

## What is next

- Remember the unit and section per shop, so the second list needs no fixing.
- Read a photo of a printed menu.
- Emit the exact JSON shape a WaBot Pro product list expects, one click.

## AI use

The parser is plain JavaScript: no model, no network, nothing leaves the browser. The code was
written with AI coding assistance, and every rule in it is covered by the test file.
