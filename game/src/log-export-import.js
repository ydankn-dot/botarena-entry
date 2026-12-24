// log-export-import.js — JSON export and import of a full duel log, with hash verification.
import { hashDuelLog, runDuel } from './duel-engine.js';
import { botById } from './bot-interface.js';

// Export: the complete duel log as pretty JSON (seed, orders, both legs, every bid, totals, hash).
export function exportDuelLogJSON(log) {
  return JSON.stringify(log, null, 2);
}

// Import: parse an exported log, check its shape, and verify it two ways —
// (1) the stored hash matches the log's own contents, (2) re-running the seed with the
// named built-in bots reproduces the identical hash. Returns {log, hashOk, replayOk}.
export function importDuelLogJSON(text) {
  const log = JSON.parse(text);
  if (!log || log.format !== 'botarena-duel-log/v1') throw new Error('Not a botarena-duel-log/v1 file.');
  if (!Array.isArray(log.orders) || log.orders.length !== 30) throw new Error('Log must hold exactly 30 orders.');
  if (!Array.isArray(log.legs) || log.legs.length !== 2) throw new Error('Log must hold both legs (seats swapped).');
  const hashOk = hashDuelLog(log) === log.hash;
  let replayOk = false;
  try {
    const rerun = runDuel(log.seed, botById(log.botA), botById(log.botB));
    replayOk = rerun.hash === log.hash;
  } catch { replayOk = false; }
  return { log, hashOk, replayOk };
}

// Download the exported log as a .json file (browser only; no network involved).
export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJSON(log)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'botarena-duel-seed-' + log.seed + '.json';
  a.click();
  URL.revokeObjectURL(url);
}
