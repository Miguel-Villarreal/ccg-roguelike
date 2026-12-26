// Content helpers shared by the game, the Workshop editor, the tests and the repo sync tool.
// Pure functions: no DOM, no files.

export const FILES = ['rules', 'keywords', 'statuses', 'cards', 'enemies', 'encounters', 'characters', 'decks', 'hacks'];
export const LISTS = ['cards', 'enemies', 'encounters', 'statuses', 'characters', 'decks', 'hacks']; // files that are lists of items with ids

const clone = (x) => JSON.parse(JSON.stringify(x));

// Lays a set of edits over the shipped content and returns the content the game should use.
// edits = { cards: { <id>: item | { _deleted: true } }, ..., config: { rules: {...}, keywords: { words: {...} } } }
export function applyEdits(shipped, edits = {}) {
  const out = clone(shipped);
  for (const name of LISTS) {
    const e = edits[name] || {};
    const list = [];
    for (const item of out[name]) {
      const o = e[item.id];
      if (!o) list.push(item);
      else if (!o._deleted) list.push({ ...clone(o), id: item.id });
    }
    for (const [id, o] of Object.entries(e)) {
      if (!o._deleted && !out[name].some((x) => x.id === id)) list.push({ ...clone(o), id });
    }
    out[name] = list;
  }
  const cfg = edits.config || {};
  if (cfg.rules) out.rules = clone(cfg.rules);
  if (cfg.keywords && cfg.keywords.words) out.keywords = clone(cfg.keywords.words);
  return out;
}

// Base Hacks. Each character starts with one Hack of their own (their "base mechanic"), and no other character
// can ever gain it. hackOwner gives the character a Hack belongs to, or null when anyone may gain it.
export const hackOwner = (data, hackId) => data.characters.find((c) => c.baseHack === hackId) || null;
// The Hacks a character may be offered during a run (rewards, shops): every available Hack that is nobody's base Hack.
export const gainableHacks = (data) => (data.hacks || []).filter((h) => h.enabled !== false && !hackOwner(data, h.id));

// Returns a list of plain-language problems that would break a fight. Empty list means the content is playable.
export function validate(data) {
  const problems = [];
  const has = (list, id) => list.some((x) => x.id === id);
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const checkEffects = (effects, where) => {
    if (!Array.isArray(effects) || effects.length === 0) { problems.push(`${where} has no effects.`); return; }
    effects.forEach((eff, i) => {
      if (!num(eff.amount) || eff.amount < 0) problems.push(`${where}, effect ${i + 1}: the amount must be a number, 0 or more.`);
      if (eff.times !== undefined && (!Number.isInteger(eff.times) || eff.times < 1)) problems.push(`${where}, effect ${i + 1}: hits must be 1 or more.`);
      if (eff.perStatus && !has(data.statuses, eff.perStatus)) problems.push(`${where}, effect ${i + 1}: "extra for each" names a status that no longer exists.`);
      if (eff.repeatPer && !has(data.statuses, eff.repeatPer)) problems.push(`${where}, effect ${i + 1}: "repeat for each" names a status that no longer exists.`);
      if ((eff.do === 'status' || eff.do === 'clear_status') && !has(data.statuses, eff.status)) problems.push(`${where}, effect ${i + 1}: pick a status that exists.`);
    });
  };
  for (const c of data.cards) {
    if (!num(c.cost) || c.cost < 0) problems.push(`Mod "${c.name}": cost must be 0 or more.`);
    checkEffects(c.effects, `Mod "${c.name}"`);
  }
  for (const e of data.enemies) {
    if (!num(e.health) || e.health < 1) problems.push(`Enemy "${e.name}": health must be at least 1.`);
    if (!e.moves || e.moves.length === 0) { problems.push(`Enemy "${e.name}" has no moves.`); continue; }
    e.moves.forEach((m) => checkEffects(m.effects, `Enemy "${e.name}", move "${m.name}"`));
    const ids = e.moves.map((m) => m.id), p = e.pattern || {};
    if (p.type === 'sequence') {
      if (!p.order || p.order.length === 0) problems.push(`Enemy "${e.name}": the move order is empty.`);
      else if (p.order.some((id) => !ids.includes(id))) problems.push(`Enemy "${e.name}": the move order names a move that no longer exists.`);
    } else if (p.type === 'weighted') {
      const w = Object.entries(p.weights || {}).filter(([id, n]) => ids.includes(id) && n > 0);
      if (w.length === 0) problems.push(`Enemy "${e.name}": give at least one move a chance above 0.`);
    } else problems.push(`Enemy "${e.name}": choose how it picks moves.`);
  }
  for (const st of data.statuses) {
    if (st.kind === 'periodic_status' && !has(data.statuses, st.gives)) problems.push(`Status "${st.name}": pick the status it gives.`);
    if (st.kind === 'periodic_status' && !(Number.isInteger(st.every) && st.every >= 1)) problems.push(`Status "${st.name}": "every how many turns" must be 1 or more.`);
    if (st.kind === 'keep_status' && !has(data.statuses, st.protects)) problems.push(`Status "${st.name}": pick the status it keeps from being removed.`);
  }
  for (const f of data.encounters) {
    if (!f.enemies || f.enemies.length < 1 || f.enemies.length > 3) problems.push(`Fight "${f.name}": needs one to three enemies.`);
    else if (f.enemies.some((id) => !has(data.enemies, id))) problems.push(`Fight "${f.name}": includes an enemy that no longer exists.`);
  }
  for (const ch of data.characters) {
    if (!num(ch.health) || ch.health < 1) problems.push(`${ch.name}: health must be at least 1.`);
    if (!ch.deck || ch.deck.length === 0) problems.push(`${ch.name}: the starting deck is empty.`);
    else if (ch.deck.some((id) => !has(data.cards, id))) problems.push(`${ch.name}: the starting deck includes a Mod that no longer exists.`);
    if (ch.baseHack && !has(data.hacks || [], ch.baseHack)) problems.push(`${ch.name}: the base Hack no longer exists.`);
    if (ch.baseHack && data.characters.some((o) => o !== ch && o.baseHack === ch.baseHack)) problems.push(`${ch.name}: the base Hack is also another character's. Each character needs their own.`);
  }
  const WHENS = ['self_damage', 'combat_start', 'turn_start'];
  for (const h of data.hacks || []) {
    if (h.counter && !has(data.statuses, h.counter)) problems.push(`Hack "${h.name}": the number shown on it is a status that no longer exists.`);
    (h.triggers || []).forEach((tr, i) => {
      if (!WHENS.includes(tr.when)) problems.push(`Hack "${h.name}", trigger ${i + 1}: choose when it happens.`);
      checkEffects(tr.effects, `Hack "${h.name}", trigger ${i + 1}`);
    });
  }
  for (const d of data.decks || []) {
    if (!has(data.characters, d.character)) problems.push(`Deck "${d.name}": pick a character that exists.`);
    if (!d.cards || d.cards.length === 0) problems.push(`Deck "${d.name}" is empty.`);
    else if (d.cards.some((id) => !has(data.cards, id))) problems.push(`Deck "${d.name}" includes a Mod that no longer exists.`);
  }
  const r = data.rules;
  if (!num(r.vitPerTurn) || r.vitPerTurn < 0) problems.push('Rules: Vit per turn must be 0 or more.');
  if (!num(r.handSize) || r.handSize < 1) problems.push('Rules: Mods drawn per turn must be at least 1.');
  if (!num(r.overspend.healthPerVit) || r.overspend.healthPerVit < 0) problems.push('Rules: the overspend toll must be 0 or more.');
  if (data.encounters.length === 0) problems.push('There are no fights.');
  return problems;
}
