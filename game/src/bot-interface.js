// bot-interface.js — the bot interface and the built-in deterministic reference bots.
// A bot is a plain object { id, name, version, blurb, bid(state) }.
// bid(state) returns one hidden integer bid, or null to pass. It sees only the visible state:
//   state.order {size, ceiling}, state.cost, state.capacityLeft (its own), state.ordersLeft,
//   state.orderIndex, state.seat (1 or 2), state.leg (1 or 2), state.ownScore, state.seed,
//   state.random() — a seeded pseudo-random in [0,1), identical on every replay of the seed.
// A bid counts only if it is above cost, at most the ceiling, and capacity covers the size.

function clampBid(wanted, state) {
  if (state.capacityLeft < state.order.size) return null;
  const bid = Math.round(wanted);
  if (bid <= state.cost || bid > state.order.ceiling) return null;
  return bid;
}
const headroom = state => state.order.ceiling - state.cost; // points available above cost

export const BOT_SPRINT = {
  id: 'sprint', name: 'Sprint', version: '1.0', color: '#ffb020',
  blurb: 'Bids cost + 1 to win volume. Fills its 24 capacity fast, thin margin on every order.',
  bid(state) { return clampBid(state.cost + 1, state); },
};

export const BOT_MARGE = {
  id: 'marge', name: 'Marge', version: '1.0', color: '#37d99a',
  blurb: 'Bids for margin: asks for about 55% of the headroom above cost, passes when headroom is under 4.',
  bid(state) {
    if (headroom(state) < 4) return null;
    return clampBid(state.cost + Math.ceil(headroom(state) * 0.55), state);
  },
};

export const BOT_TAKTIK_V1 = {
  id: 'taktik-v1', name: 'Taktik', version: 'v1', color: '#4da3ff',
  blurb: 'Adapts to remaining capacity and orders left: bids lower when capacity is plentiful, higher when scarce.',
  bid(state) {
    const scarcity = state.capacityLeft / Math.max(1, state.ordersLeft); // capacity per remaining order
    const share = scarcity > 1.2 ? 0.18 : scarcity > 0.7 ? 0.32 : 0.5;
    return clampBid(state.cost + Math.max(1, Math.ceil(headroom(state) * share)), state);
  },
};

export const BOT_TAKTIK_V2 = {
  id: 'taktik-v2', name: 'Taktik', version: 'v2', color: '#b78bff',
  blurb: 'Taktik v2: prices capacity by the orders still to come, passes low margin-per-unit early, spends freely late.',
  bid(state) {
    const { size } = state.order;
    const late = state.ordersLeft <= 6;
    const marginPerUnit = headroom(state) / size;
    // Early on, keep capacity for richer orders; late, unused capacity is worth nothing.
    if (!late && marginPerUnit < 1.6 && state.capacityLeft <= state.ordersLeft) return null;
    const scarcity = state.capacityLeft / Math.max(1, state.ordersLeft);
    const share = late ? 0.12 : scarcity > 1.4 ? 0.16 : scarcity > 0.8 ? 0.3 : 0.48;
    // Never strand capacity: if this order could use the last units, bid to win it.
    const mustSpend = state.capacityLeft - size < 1 || state.ordersLeft === 1;
    return clampBid(state.cost + Math.max(1, Math.ceil(headroom(state) * (mustSpend ? 0.1 : share))), state);
  },
};

export const BOT_ZUFALL = {
  id: 'zufall-fix', name: 'Zufall-fix', version: '1.0', color: '#ff7a93',
  blurb: 'Seeded pseudo-random: bids a random share of the headroom, fixed by the duel seed, so replays match.',
  bid(state) {
    const r = state.random();
    if (r < 0.12) return null;
    return clampBid(state.cost + 1 + Math.floor(r * Math.max(1, headroom(state) - 1)), state);
  },
};

export const BOT_SPARSAM = {
  id: 'sparsam', name: 'Sparsam', version: '1.0', color: '#ffd166',
  blurb: 'Patient sniper: only bids when at least 2.5 points per unit are on the table, then bids exactly that.',
  bid(state) {
    const wanted = state.cost + Math.ceil(2.5 * state.order.size);
    if (wanted > state.order.ceiling && state.ordersLeft > 5) return null;
    return clampBid(Math.min(wanted, state.order.ceiling), state);
  },
};

export const BUILT_IN_BOTS = [BOT_SPRINT, BOT_MARGE, BOT_TAKTIK_V1, BOT_TAKTIK_V2, BOT_ZUFALL, BOT_SPARSAM];
export function botById(id) { return BUILT_IN_BOTS.find(b => b.id === id) || BUILT_IN_BOTS[0]; }
export function botLabel(bot) { return bot.name + ' ' + bot.version; }

// How to add your own bot (also on the Developer screen): copy this shape into bot-interface.js
// and add it to BUILT_IN_BOTS. Keep it deterministic: use state.random(), never Math.random().
export const EXAMPLE_CUSTOM_BOT = {
  id: 'my-bot', name: 'MyBot', version: 'v1', color: '#ffffff',
  blurb: 'Example: bid cost + 2 on small orders, pass on size 5 unless the ceiling is rich.',
  bid(state) {
    if (state.order.size === 5 && state.order.ceiling < 24) return null;
    return state.cost + 2 <= state.order.ceiling ? state.cost + 2 : null;
  },
};
