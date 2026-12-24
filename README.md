# botarena-entry

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/ydankn-dot/botarena-entry/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/ydankn-dot/botarena-entry/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena — a replayable duel arena for autonomous bots. Two bot strategies duel in sealed-bid delivery orders: watch a duel order by order, replay a loss move by move from its seed, run a round-robin leaderboard, and compare two versions of your bot on identical tasks. Six deterministic built-in bots, hash-verified duel-log export/import, no build step and no network requests.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a browser.

---

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs **1–5 capacity units** and pays at
  most **8–28 points** (its price ceiling).
- Each bot starts each leg with **24 capacity units**. Cost is **3 points per unit**.
- On every order both bots see the size, the ceiling and their own remaining capacity, and
  submit one hidden integer bid, or pass.
- A bid is valid only if it is **above cost**, **not above the ceiling**, and the bot has
  **enough capacity** left. The **lowest valid bid wins**; on equal bids **Seat 1 has fixed
  tie priority** (shown on every screen). An order with no valid bid goes to nobody.
- The winner spends the capacity and earns **bid − cost**.
- The same 30 orders are played **twice with the seats swapped**, capacity reset to 24 for
  the second leg. Higher total over both legs wins; equal totals are a draw.

## Screens

1. **Arena** — choose bot A, bot B and a seed; play, pause, step forward and back through
   all 60 orders (30 × 2 legs) with both bids, the winner, capacity left and running score.
2. **Replay** — open any finished duel from its seed, step through every order, read why each
   order was won or lost. Seed and duel-log hash are shown large, and a re-run of the seed is
   checked against the hash on screen.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat orders, 20 seeds
   per pair) with wins, draws, losses, league points (3 per win, 1 per draw) and average score.
4. **Version comparison** — run version X and version Y against the same three opponents on
   the same 10 seeds; see the total difference and every order where the result changed.
5. **Developer** — the bot interface, plus JSON export and import of a full duel log
   (import verifies the hash and re-runs the seed before loading it into Replay).

## Determinism

The same seed and the same two bots always produce exactly the same duel log. Orders and
`Zufall-fix` randomness come from a seeded generator (`game/src/duel-engine.js`); there is
no clock and no `Math.random()` anywhere. The replay screen shows the seed and a short
hash of the duel log.

## Built-in bots

`Sprint` (cost + 1, wins volume), `Marge` (bids for margin), `Taktik v1` / `Taktik v2`
(adapt to remaining capacity and orders left), `Zufall-fix` (seeded pseudo-random) and
`Sparsam` (only rich orders). All deterministic, in `game/src/bot-interface.js`.

## The bot interface — add your own bot

A bot is a JavaScript object whose `bid(state)` receives the visible state and returns one
hidden integer bid, or `null` to pass:

```js
export const MY_BOT = {
  id: 'my-bot', name: 'MyBot', version: 'v1',
  blurb: 'What this bot tries to do.',
  bid(state) {
    // state: { seed, leg, seat, orderIndex, ordersLeft,
    //          order: { size, ceiling }, cost, capacityLeft, ownScore, random() }
    if (state.capacityLeft < state.order.size) return null;
    return state.cost + 2 <= state.order.ceiling ? state.cost + 2 : null;
  },
};
```

Add it to `BUILT_IN_BOTS` in `game/src/bot-interface.js` and it appears in every screen,
the leaderboard and the version comparison. Use `state.random()` (seeded, replay-identical)
instead of `Math.random()` so replays stay exact.

## Layout

- `game/index.html`, `game/style.css` — the page shell
- `game/src/duel-engine.js` — seeded orders, sealed bids, two legs, log hash
- `game/src/bot-interface.js` — the bot interface and the built-in bots
- `game/src/log-export-import.js` — JSON export/import of a full duel log, hash-verified
- `game/src/app-screens.js` — Arena, Replay, Leaderboard, Version compare, Developer
- `main.ts` — Node 22 entry that writes `game/`, `screenshots/` and `dossier.json` to `/output`
- `serve.ts` — tiny static server for local play
- `screenshots/` — real captures of the running app

No third-party libraries are used. MIT licensed; see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=0a3zgsxr&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
