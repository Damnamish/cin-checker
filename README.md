# CIN & LLPIN Checker

A single web page where you paste a list of Indian company CINs and LLP
LLPINs (one per line) and get back, for each number: valid or not — with
exactly what is wrong — plus what every part means (company or LLP, listed
or unlisted, state, incorporation year, company type).

Built as a take-home project for FileSure (filesure.in), designed as if it
were going live there tomorrow for CAs, lawyers and business owners.
Everything runs in the browser: no server, no sign-up, nothing pasted is
uploaded anywhere.

## Run it

Open `index.html` in any browser. That is all — no build step, no
dependencies, no external fonts or scripts.

Run the tests (Node.js):

```bash
node test.js
# 123 passed, 0 failed
```

## Files

| File | What it does |
|---|---|
| `index.html` | The page: layout, styling and UI logic (vanilla JS) |
| `cin-core.js` | All checking logic. Pure functions, no DOM — the same file runs in the browser and in Node tests |
| `test.js` | 123 tests: valid/invalid CINs and LLPINs, normalisation, duplicates, blank lines, very long lists, CSV/text export |

## How the numbers work

**CIN** (companies) — 21 characters, six blocks:

```
L 17110 MH 1973 PLC 019786
│ │     │  │    │   └─ registration number (6 digits)
│ │     │  │    └───── company type: PTC private · PLC public · OPC one-person ·
│ │     │  │           NPL Section 8 · GOI/SGC government · FTC foreign subsidiary …
│ │     │  └────────── year of incorporation
│ │     └───────────── state of registered office (MH, DL, KA, …)
│ └─────────────────── NIC industry code (5 digits)
└───────────────────── L = listed, U = unlisted
```

**LLPIN** (LLPs) — three letters, a hyphen, four digits: `AAA-1234`.
Unlike a CIN it is only a serial number: it encodes no state, year or type.
The checker says "not encoded" for those fields instead of guessing.
An LLPIN pasted without the hyphen (`AAA1234`) is accepted and the missing
hyphen is pointed out.

## Decisions worth noting

- **Every error at once.** Segment checks run independently, so a badly
  broken number reports all of its problems in one pass instead of making
  the user fix one error, resubmit, and discover the next.
- **Normalise, but say so.** Lowercase, stray spaces/hyphens and
  spreadsheet commas are cleaned up, and a note shows the cleaned form —
  silent correction would hide typos in client data.
- **Warnings ≠ invalid.** Suspicious-but-possible things (listed + private
  type, an OPC dated before 2014, placeholder `000000`) are flagged as
  notes, not errors.
- **Duplicates are flagged**, with line numbers kept, because the real use
  case is checking a due-diligence list, not one number.
- **Very long lists** are capped at 1,000 numbers with a clear message
  rather than freezing the page.
- **Old state codes still decode** (TS→Telangana, OR→Odisha, UA→Uttarakhand,
  DN/DD legacy codes), because old CINs carry them.
- **Copy results / Download CSV** so the output can go straight into a
  working paper or email.
- **Accessible**: labelled input, live-region summary, visible focus,
  44px touch targets, works with keyboard only, responsive down to phones.

## ROC codes
Some Registrar of Companies offices issue their own two letters instead of the
state code: PN Pune, TZ Coimbatore, MR Navi Mumbai, ME Nagpur, DC Delhi,
WR Kolkata, UW Noida, UR/UT Uttarakhand. All are accepted and decoded
(e.g. U35105PN2026PTC253927 → Maharashtra (Pune), 2026, private limited).


