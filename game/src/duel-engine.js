// duel-engine.js — the real BotArena engine: seeded orders, sealed bids, two legs with seats swapped.
// Rules (exact): 30 orders, size 1-5, ceiling 8-28, cost 3/unit, 24 capacity per bot per leg.
// A bid is valid only if integer, above cost, at most the ceiling, and capacity covers the size.
// Lowest valid bid wins; on equal bids Seat 1 has fixed priority. Winner spends capacity, earns bid - cost.
// An order with no valid bid goes to nobody. The same 30 orders are played twice, seats swapped,
// capacity reset to 24 for the second leg. Higher total over both legs wins; equal totals draw.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = 1; // fixed: Seat 1 wins equal bids, shown on every screen

// Deterministic string seed -> 32-bit state (FNV-1a), then mulberry32. No clock, no Math.random.
export function seedToState(seed) {
  let h = 0x811c9dc5;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
export function makeSeededRandom(seed) {
  let a = seedToState(seed) || 1;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The 30 delivery orders for a seed: identical for both legs and for every replay of that seed.
export function generateOrders(seed) {
  const rnd = makeSeededRandom('orders:' + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({ index: i, size: 1 + Math.floor(rnd() * 5), ceiling: 8 + Math.floor(rnd() * 21) });
  }
  return orders;
}

export function bidValidity(bid, order, capacityLeft) {
  const cost = COST_PER_UNIT * order.size;
  if (bid === null || bid === undefined) return { valid: false, reason: 'pass' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'not an integer bid' };
  if (capacityLeft < order.size) return { valid: false, reason: 'not enough capacity (' + capacityLeft + ' < ' + order.size + ')' };
  if (bid <= cost) return { valid: false, reason: 'bid ' + bid + ' is not above cost ' + cost };
  if (bid > order.ceiling) return { valid: false, reason: 'bid ' + bid + ' is above ceiling ' + order.ceiling };
  return { valid: true, reason: 'valid' };
}

// Play one leg. seat1Bot/seat2Bot are bot objects {id, name, bid(state)}.
// Each bot sees only: order size, ceiling, cost, its own capacity, orders left, seat, leg,
// its own score so far, and a seeded random() that is identical on every replay.
export function playLeg(seed, orders, leg, seat1Bot, seat2Bot) {
  const bots = [seat1Bot, seat2Bot];
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const won = [0, 0];
  const events = [];
  for (const order of orders) {
    const cost = COST_PER_UNIT * order.size;
    const bids = bots.map((bot, seat) => {
      const state = {
        seed: String(seed), leg, seat: seat + 1, orderIndex: order.index,
        ordersLeft: ORDERS_PER_DUEL - order.index,
        order: { size: order.size, ceiling: order.ceiling }, cost,
        capacityLeft: capacity[seat], ownScore: score[seat],
        random: makeSeededRandom(seed + ':' + bot.id + ':leg' + leg + ':order' + order.index),
      };
      const raw = bot.bid(state);
      return raw === null || raw === undefined ? null : raw;
    });
    const checks = bids.map((bid, seat) => bidValidity(bid, order, capacity[seat]));
    let winnerSeat = null; // 0 = Seat 1, 1 = Seat 2, null = nobody
    if (checks[0].valid && checks[1].valid) winnerSeat = bids[0] <= bids[1] ? 0 : 1; // equal -> Seat 1 priority
    else if (checks[0].valid) winnerSeat = 0;
    else if (checks[1].valid) winnerSeat = 1;
    let profit = 0;
    if (winnerSeat !== null) {
      profit = bids[winnerSeat] - cost;
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
      won[winnerSeat] += 1;
    }
    events.push({
      leg, index: order.index, size: order.size, ceiling: order.ceiling, cost,
      bids, valid: checks.map(c => c.valid), reasons: checks.map(c => c.reason),
      winnerSeat: winnerSeat === null ? null : winnerSeat + 1,
      winnerBotId: winnerSeat === null ? null : bots[winnerSeat].id,
      profit,
      capacityAfter: [...capacity], scoreAfter: [...score],
      explain: explainOrder(order, cost, bots, bids, checks, winnerSeat),
    });
  }
  return { leg, seatBotIds: bots.map(b => b.id), events, score, capacityLeft: capacity, ordersWon: won };
}

export function explainOrder(order, cost, bots, bids, checks, winnerSeat) {
  const label = i => bots[i].name + ' (Seat ' + (i + 1) + ')';
  const bidText = i => bids[i] === null ? 'passed' : 'bid ' + bids[i] + (checks[i].valid ? '' : ' — invalid: ' + checks[i].reason);
  if (winnerSeat === null) {
    return 'Nobody wins order #' + (order.index + 1) + ': ' + label(0) + ' ' + bidText(0) + '; ' +
      label(1) + ' ' + bidText(1) + '. No valid bid, so the order goes to nobody and no capacity is spent.';
  }
  const w = winnerSeat, l = 1 - w;
  let why;
  if (!checks[l].valid) why = 'the only valid bid (' + label(l) + ' ' + bidText(l) + ')';
  else if (bids[0] === bids[1]) why = 'equal bids of ' + bids[0] + ', and Seat 1 has fixed tie priority';
  else why = 'the lowest valid bid (' + bids[w] + ' < ' + bids[l] + ')';
  return label(w) + ' wins order #' + (order.index + 1) + ' with ' + why + ': spends ' + order.size +
    ' capacity, earns bid ' + bids[w] + ' − cost ' + cost + ' = +' + (bids[w] - cost) + ' points.';
}

// A full duel: leg 1 botA in Seat 1, leg 2 seats swapped, same orders, capacity reset to 24.
export function runDuel(seed, botA, botB) {
  const orders = generateOrders(seed);
  const leg1 = playLeg(seed, orders, 1, botA, botB);
  const leg2 = playLeg(seed, orders, 2, botB, botA);
  const totals = {
    [botA.id]: leg1.score[0] + leg2.score[1],
    [botB.id]: leg1.score[1] + leg2.score[0],
  };
  const winnerBotId = totals[botA.id] === totals[botB.id] ? null
    : (totals[botA.id] > totals[botB.id] ? botA.id : botB.id);
  const log = {
    format: 'botarena-duel-log/v1', seed: String(seed),
    botA: botA.id, botB: botB.id, tiePrioritySeat: TIE_PRIORITY_SEAT,
    rules: { orders: ORDERS_PER_DUEL, startCapacity: START_CAPACITY, costPerUnit: COST_PER_UNIT },
    orders, legs: [leg1, leg2], totals, winnerBotId,
  };
  log.hash = hashDuelLog(log);
  return log;
}

// Short stable hash of the canonical log (FNV-1a 64-bit via two 32-bit lanes), shown on replay.
export function hashDuelLog(log) {
  const canonical = JSON.stringify([log.seed, log.botA, log.botB, log.orders,
    log.legs.map(l => l.events.map(e => [e.bids, e.winnerSeat, e.profit, e.capacityAfter, e.scoreAfter])),
    log.totals, log.winnerBotId]);
  let h1 = 0x811c9dc5, h2 = 0x1000193 ^ 0xdeadbeef;
  for (let i = 0; i < canonical.length; i++) {
    const c = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i % 251), 0x85ebca6b);
  }
  const hex = n => (n >>> 0).toString(16).padStart(8, '0');
  return hex(h1) + '-' + hex(h2);
}

// Flat 60-step view (leg 1 orders 1-30, then leg 2 orders 1-30) for stepping and replay.
export function flattenEvents(log) {
  const flat = [];
  for (const leg of log.legs) for (const e of leg.events) flat.push(e);
  return flat;
}
