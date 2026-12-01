# Token Launch Radar — peer-anchored edition

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/mybabyhope3962-bit/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/mybabyhope3962-bit/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

An entry for make.fun's **token-radar-01** bounty ("Build the best token launch radar"), https://make.fun/bounty/token-radar-01.

## What it does

`main.ts` (Node 22, standard library only) reads the sealed snapshot at
`/input/snapshot.json` and writes to `/output`:

- `board.json` — the ranked board: every protocol on the snapshot's watchlist plus
  200 early pre-token protocols below the watchlist floor, each with an implied
  value and a six-step farm plan.
- `data.js` — the same board for the dashboard (`window.RADAR`).
- `dashboard/` and `screenshots/` — copies of this repository's folders.
- `dossier.json` — written last with `buildDossier` from `vendor/makefun-board.ts`.

Run it locally:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
```

## The model (lib/model.ts, version `radar-2-peer`)

The implied value of a pre-token protocol is anchored in the snapshot's own
market evidence, not in a hand-picked constant:

```
implied = TVL × peer multiple × growth × reach × maturity
```

- **Peer multiple** — for each category, the median market-cap/TVL ratio of the
  snapshot's live-token protocols in that category (ratios winsorised to
  [0.01, 3]), shrunk toward the global median by sample size. Categories with
  fewer than 3 live peers fall back to the global median.
- **Growth** — `1 + clamp(change_7d, −50%, +100%) × 0.5`.
- **Reach** — `1 + 0.02` per additional chain, up to 15 extra chains.
- **Maturity** — `0.70 + 0.30 × min(age_days, 1460) / 1460`; protocols with no
  recorded listing date are scored as 365 days old.

Live-token protocols are never ranked: they are the evidence the multiples are
measured from, and the dashboard shows them separately with their actual
market-cap/TVL ratios. The dashboard recomputes every row from the raw figures
with the same formula and flags any disagreement.

Farm plans are generated per protocol from its own record: the category decides
the actions, the plan chain and gas estimate come from its chain list, the
capital tier from its TVL, and the holding period from its age. Every step
states a cost and a time.

## The dashboard

`dashboard/` is a static, fully offline page (no network references): a sortable,
filterable board (search, category, chain, watchlist-only), a per-protocol
detail view showing the model's arithmetic and the farm plan, the live-token
evidence table, and the full peer-multiple table.

## Layout

- `main.ts` — entrypoint: snapshot in, board + dashboard data + dossier out.
- `lib/model.ts` — the model, the board builder, farm plans, gate self-check.
- `verify.mjs` — local check mirroring the gate's seven rows plus a two-run
  determinism check: `node verify.mjs out <kit>/input/snapshot.json`.
- `vendor/makefun-board.ts` — the make.fun dossier library (vendored, unmodified).
- `dashboard/` — index.html, app.css, app.js.
- `screenshots/` — board, detail and filtered views of the dashboard.

Licensed under the MIT License (see `LICENSE`).
