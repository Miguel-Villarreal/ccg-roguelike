// Combat rules engine. Pure logic: no DOM, no timers, no Math.random.
// The browser UI and the headless simulator both drive this same file.
// All numbers and content come from the data files in /data; nothing here is card-specific.

// ---------- seeded randomness (state lives in the combat state, so runs are reproducible) ----------
function rand(s) {
  let t = (s.rngState += 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle(s, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const byId = (list, id) => {
  const x = list.find((e) => e.id === id);
  if (!x) throw new Error(`Unknown id "${id}"`);
  return x;
};

// ---------- setup ----------
// deck (optional): a list of Mod ids to fight with instead of the character's starting deck (test decks from the Workshop).
export function createCombat(data, { characterId, encounterId, seed = 1, deck = null }) {
  const ch = byId(data.characters, characterId);
  const enc = byId(data.encounters, encounterId);
  let uid = 0;
  const s = {
    data,
    rngState: seed | 0,
    turn: 0,
    phase: 'player', // 'player' | 'enemy' | 'won' | 'lost'
    encounter: enc,
    player: { name: ch.name, art: ch.art, height: ch.height, hp: ch.health, maxHp: ch.health, guard: 0, vit: 0, statuses: {} },
    enemies: enc.enemies.map((id) => {
      const d = byId(data.enemies, id);
      return { def: d, name: d.name, hp: d.health, maxHp: d.health, guard: 0, statuses: {}, intent: null, history: [], step: 0 };
    }),
    draw: [],
    hand: [],
    discard: [],
    vanish: [], // Mods gone for the rest of this fight (played Patches, and any Mod marked "vanish")
    enemyQueue: [],
    events: [],
    // Hacks the player holds in this fight. For now that is the character's base Hack; Hacks gained during a run join it later.
    hacks: (ch.baseHack ? [ch.baseHack] : []).map((id) => byId(data.hacks || [], id).id),
    triggerDepth: 0,
  };
  s.draw = shuffle(s, (deck || ch.deck).map((id) => ({ uid: uid++, id })));
  for (const e of s.enemies) chooseIntent(s, e);
  startPlayerTurn(s);
  return s;
}

export const cardOf = (s, inst) => byId(s.data.cards, inst.id);
const statusDef = (s, id) => byId(s.data.statuses, id);
const moveOf = (e) => e.def.moves.find((m) => m.id === e.intent);
const alive = (e) => e.hp > 0;
const emit = (s, ev) => s.events.push(ev);
const who = (s, unit) => (unit === s.player ? 'player' : s.enemies.indexOf(unit));

// ---------- damage maths (also used for previews, so what is shown is exactly what happens) ----------
export function attackDamage(s, source, target, base) {
  let add = 0, mult = 1;
  for (const [id, n] of Object.entries(source.statuses)) {
    const d = statusDef(s, id);
    if (d.kind === 'attack_add') add += d.value * n;
    if (d.kind === 'attack_dealt_mult') mult *= d.value;
  }
  if (target) for (const id of Object.keys(target.statuses)) {
    const d = statusDef(s, id);
    if (d.kind === 'attack_taken_mult') mult *= d.value;
  }
  return Math.max(0, Math.floor((base + add) * mult));
}

// Returns the health actually lost.
function dealDamage(s, source, target, base) {
  if (!alive(target)) return 0;
  const amount = attackDamage(s, source, target, base);
  const blocked = Math.min(target.guard, amount);
  target.guard -= blocked;
  const lost = amount - blocked;
  target.hp = Math.max(0, target.hp - lost);
  emit(s, { t: 'damage', who: who(s, target), amount: lost, blocked });
  if (target.hp === 0) emit(s, { t: 'died', who: who(s, target) });
  return lost;
}

// Returns the health actually lost.
function loseHealth(s, unit, amount, reason) {
  if (!alive(unit) || amount <= 0) return 0;
  const lost = Math.min(unit.hp, amount);
  unit.hp -= lost;
  emit(s, { t: 'lose', who: who(s, unit), amount, reason });
  if (unit.hp === 0) emit(s, { t: 'died', who: who(s, unit) });
  return lost;
}

// ---------- Hacks: passive items. Each is a list of triggers, { when, effects }, built from the same effect blocks as Mods ----------
// when: 'self_damage' (each time the player takes health from himself: an Overspend toll, or a "lose health" or
// damage effect of his own Mod or Hack that gets through), 'combat_start', 'turn_start'.
export const HACK_WHEN = {
  self_damage: 'Each time you damage yourself',
  combat_start: 'At the start of each fight',
  turn_start: 'At the start of each of your turns',
};
function fireHacks(s, when) {
  if (s.player.hp === 0) return;
  // Self-damage dealt by a "damages yourself" trigger does not set the same triggers off again, so a Hack can never loop.
  if (when === 'self_damage' && s.triggerDepth > 0) return;
  for (const id of s.hacks) {
    const hack = byId(s.data.hacks, id);
    for (const tr of hack.triggers || []) {
      if (tr.when !== when) continue;
      emit(s, { t: 'hack', hack: id });
      if (when === 'self_damage') s.triggerDepth += 1;
      resolveEffects(s, tr.effects, s.player, null, 'all_enemies');
      if (when === 'self_damage') s.triggerDepth -= 1;
    }
  }
}
// One instance of the player hurting himself, whatever the amount.
const selfDamaged = (s, lost) => { if (lost > 0) fireHacks(s, 'self_damage'); };

function addStatus(s, unit, id, amount) {
  if (!alive(unit)) return;
  statusDef(s, id); // validates the id
  const fromNone = !(unit.statuses[id] > 0);
  unit.statuses[id] = (unit.statuses[id] || 0) + amount;
  emit(s, { t: 'status', who: who(s, unit), status: id, amount });
  // Spent uses of whatever guards this status "until gained anew" come back only once the status has been lost
  // entirely and starts building up again; gaining more while some is still held does not bring them back.
  if (amount > 0 && fromNone) for (const k of Object.keys(unit.kept || {})) { const d = statusDef(s, k); if (d.protects === id && d.per === 'gain') delete unit.kept[k]; }
}

// A status of kind 'keep_status' guards another status (`protects`): the first time that status would be removed,
// it stays. One use per stack. The uses come back once the protected status has been lost entirely and is gained anew (`per: 'gain'`),
// each turn (`per: 'turn'`) or never (`per: 'fight'`).
// Returns the guarding status that would step in right now, or null. Used by the rules and by card text alike.
// regained: work it out as if the protected status had just been gained anew from none (for card text previews).
export function keeperOf(s, unit, statusId, regained = false) {
  for (const [id, n] of Object.entries(unit.statuses)) {
    const d = statusDef(s, id);
    const used = d.per === 'consume' || (regained && d.per === 'gain') ? 0 : (unit.kept || {})[id] || 0;
    if (d.kind === 'keep_status' && d.protects === statusId && n > used) return d;
  }
  return null;
}
// Uses a guarding status has left right now (its stacks minus the uses spent).
export const keepsLeft = (unit, keeperId) => Math.max(0, (unit.statuses[keeperId] || 0) - ((unit.kept || {})[keeperId] || 0));
// `per: 'consume'`: each stack works once and is then used up (Haemophilia); the `kept` tally is not used for it.
function clearStatus(s, unit, id) {
  const had = unit.statuses[id] || 0;
  if (!had) return;
  const keeper = keeperOf(s, unit, id);
  if (keeper) {
    unit.kept = unit.kept || {};
    if (keeper.per === 'consume') { unit.statuses[keeper.id] -= 1; if (unit.statuses[keeper.id] <= 0) delete unit.statuses[keeper.id]; }
    else unit.kept[keeper.id] = (unit.kept[keeper.id] || 0) + 1;
    emit(s, { t: 'kept', who: who(s, unit), status: id, by: keeper.id });
    return;
  }
  delete unit.statuses[id];
  // Stacks removed this way count as "spent" for the rest of the fight (Hurt spent); Mods can read the tally.
  unit.spent = unit.spent || {};
  unit.spent[id] = (unit.spent[id] || 0) + had;
  emit(s, { t: 'status', who: who(s, unit), status: id, amount: -had });
}
// How much of a status a fighter has spent (had removed by a "remove all" effect) so far this fight.
export const spentOf = (unit, id) => (unit.spent || {})[id] || 0;
// Uses of per-turn keepers come back at the start of the owner's turn.
function refreshKeepers(s, unit) {
  for (const id of Object.keys(unit.kept || {})) if (statusDef(s, id).per === 'turn') delete unit.kept[id];
}

// ---------- effects: the building blocks every Mod and enemy move is made of ----------
// Each effect: { do, amount, times?, repeatPer?, status?, target? }.
// repeatPer (damage only): a status id; the hit repeats once more for each stack of it the source has when the effect starts.
// target is optional: 'chosen' | 'self' | 'all_enemies' | 'player'. Sensible defaults apply.
function effectTargets(s, eff, source, chosen, cardTarget) {
  const fromPlayer = source === s.player;
  let t = eff.target;
  if (!t) {
    const helpful = eff.do === 'guard' || eff.do === 'vit' || eff.do === 'draw' || eff.do === 'lose_health' || eff.do === 'clear_status' ||
      (eff.do === 'status' && statusDef(s, eff.status).good);
    if (helpful) t = 'self';
    else if (!fromPlayer) t = 'player';
    else t = cardTarget === 'all_enemies' ? 'all_enemies' : 'chosen';
  }
  if (t === 'self') return [source];
  if (t === 'player') return [s.player];
  if (t === 'all_enemies') return s.enemies.filter(alive);
  return chosen && alive(chosen) ? [chosen] : [];
}

// An effect's amount: its own, plus `perAmount` more for each stack of `perStatus` the source has, or, with
// `perKind: 'spent'`, for each stack of it the source has spent this fight (guard, damage and status effects).
// Reading a status this way never uses it up; only an explicit "remove all" effect removes stacks.
export const effectAmount = (eff, source) => eff.amount + (eff.perStatus ? (eff.perAmount || 0) * (eff.perKind === 'spent' ? spentOf(source, eff.perStatus) : source.statuses[eff.perStatus] || 0) : 0);

// How many times an effect happens: its own hits, plus one more per stack of its repeatPer status on the source.
export const effectTimes = (eff, source) => (eff.times || 1) + (eff.repeatPer ? source.statuses[eff.repeatPer] || 0 : 0);

function resolveEffects(s, effects, source, chosen, cardTarget) {
  for (const eff of effects) {
    if (s.player.hp === 0) break;
    const targets = effectTargets(s, eff, source, chosen, cardTarget);
    const times = effectTimes(eff, source);
    for (let k = 0; k < times; k++) {
      // Marks the start of each separate hit, so the screen can play repeated hits one at a time.
      if (eff.do === 'damage' && targets.length) emit(s, { t: 'hit', by: who(s, source) });
      for (const tg of targets) {
        if (eff.do === 'damage') { const lost = dealDamage(s, source, tg, effectAmount(eff, source)); if (source === s.player && tg === s.player) selfDamaged(s, lost); }
        else if (eff.do === 'guard') { const n = effectAmount(eff, source); tg.guard += n; emit(s, { t: 'guard', who: who(s, tg), amount: n }); }
        else if (eff.do === 'status') { const n = effectAmount(eff, source); if (n > 0) addStatus(s, tg, eff.status, n); }
        else if (eff.do === 'clear_status') clearStatus(s, tg, eff.status);
        else if (eff.do === 'lose_health') { const lost = loseHealth(s, tg, eff.amount, 'effect'); if (source === s.player && tg === s.player) selfDamaged(s, lost); }
        else if (eff.do === 'vit') { if (tg === s.player) s.player.vit += eff.amount; }
        else if (eff.do === 'draw') { if (tg === s.player) draw(s, eff.amount); }
        else throw new Error(`Unknown effect "${eff.do}"`);
      }
    }
  }
}

// ---------- statuses over time ----------
function turnStartStatuses(s, unit) {
  for (const [id, n] of Object.entries(unit.statuses)) {
    const d = statusDef(s, id);
    if (d.kind === 'turn_start_damage' && n > 0) loseHealth(s, unit, d.value * n, id);
    // 'periodic_status': every `every` of its owner's turns after it was gained, it gives `value` stacks of `gives`
    // (only when the owner has none, if `onlyIfNone`).
    if (d.kind === 'periodic_status' && n > 0) {
      unit.timers = unit.timers || {};
      unit.timers[id] = (unit.timers[id] || 0) + 1;
      if (unit.timers[id] >= (d.every || 1)) {
        unit.timers[id] = 0;
        if (!(d.onlyIfNone && unit.statuses[d.gives] > 0)) { emit(s, { t: 'periodic', who: who(s, unit), status: id }); addStatus(s, unit, d.gives, d.value); }
      }
    }
  }
}
// Owner's turns until a periodic status next acts (shown on its icon).
export const turnsUntil = (s, unit, id) => (statusDef(s, id).every || 1) - ((unit.timers || {})[id] || 0);
// A status's explanation. Periodic statuses write their own from their numbers unless one was typed in.
export function statusText(data, st) {
  if (st.description) return st.description;
  if (st.kind === 'periodic_status') {
    const g = data.statuses.find((x) => x.id === st.gives), name = g ? g.name : '?', n = st.value, every = st.every || 1;
    const when = every === 1 ? 'Every turn' : `Every ${every} turns`, stacks = `${n} ${n === 1 ? 'stack' : 'stacks'}`;
    return st.onlyIfNone ? `${when}, if you have no {${name}}, add ${stacks}.` : `${when}, add ${stacks} of {${name}}.`;
  }
  return '';
}
function turnEndStatuses(s, unit) {
  for (const id of Object.keys(unit.statuses)) {
    if (statusDef(s, id).decay === 'per_turn') unit.statuses[id] -= 1;
    if (unit.statuses[id] <= 0) delete unit.statuses[id];
  }
}

// ---------- cards and piles ----------
function draw(s, n) {
  for (let i = 0; i < n; i++) {
    if (s.draw.length === 0) {
      if (s.discard.length === 0) return;
      s.draw = shuffle(s, s.discard);
      s.discard = [];
      emit(s, { t: 'reshuffle' });
    }
    s.hand.push(s.draw.pop());
  }
}

function startPlayerTurn(s) {
  const r = s.data.rules;
  s.turn += 1;
  s.phase = 'player';
  if (r.guardExpires) s.player.guard = 0;
  turnStartStatuses(s, s.player);
  // The player's timed statuses tick down here, after the enemies have acted, so an intent
  // number shown during the player's turn is exactly the damage that lands.
  if (s.turn > 1) turnEndStatuses(s, s.player);
  refreshKeepers(s, s.player);
  if (checkEnd(s)) return;
  s.player.vit = (r.carryOverVit ? s.player.vit : 0) + r.vitPerTurn;
  draw(s, r.handSize);
  if (s.turn === 1) fireHacks(s, 'combat_start');
  fireHacks(s, 'turn_start');
  checkEnd(s);
}

// Health this Mod would cost on top of its Vit price, if played right now.
export function overspendToll(s, card) {
  const over = Math.max(0, card.cost - s.player.vit);
  return over * s.data.rules.overspend.healthPerVit;
}

// All the health playing this Mod right now would take from the Ward: the Overspend toll plus any
// "lose health" effects of its own. The UI previews this on the Ward's health bar.
export function healthCost(s, card) {
  let n = overspendToll(s, card);
  for (const eff of card.effects) {
    if (eff.do === 'lose_health' && (!eff.target || eff.target === 'self' || eff.target === 'player')) n += eff.amount * (eff.times || 1);
  }
  return Math.min(n, s.player.hp);
}

// A played Patch always leaves for the Vanish pile; any other Mod does if it is marked "vanish".
export const vanishes = (card) => card.type === 'patch' || card.vanish === true;

export function canPlay(s, handIndex) {
  if (s.phase !== 'player') return false;
  const inst = s.hand[handIndex];
  if (!inst) return false;
  const card = cardOf(s, inst), o = s.data.rules.overspend;
  if (card.cost > s.player.vit) {
    if (!o.enabled) return false;
    if (!o.canKill && overspendToll(s, card) >= s.player.hp) return false;
  }
  return true;
}

export function validTargets(s, handIndex) {
  const card = cardOf(s, s.hand[handIndex]);
  if (card.target !== 'enemy') return [null];
  return s.enemies.map((e, i) => (alive(e) ? i : -1)).filter((i) => i >= 0);
}

export function playCard(s, handIndex, targetIndex = null) {
  if (!canPlay(s, handIndex)) return false;
  const inst = s.hand[handIndex], card = cardOf(s, inst);
  let chosen = null;
  if (card.target === 'enemy') {
    chosen = s.enemies[targetIndex];
    if (!chosen || !alive(chosen)) return false;
  }
  const toll = overspendToll(s, card);
  s.player.vit = Math.max(0, s.player.vit - card.cost);
  s.hand.splice(handIndex, 1);
  (vanishes(card) ? s.vanish : s.discard).push(inst);
  emit(s, { t: 'play', card: card.id, target: targetIndex });
  if (toll > 0) selfDamaged(s, loseHealth(s, s.player, toll, 'overspend'));
  resolveEffects(s, card.effects, s.player, chosen, card.target);
  checkEnd(s);
  return true;
}

// ---------- enemies ----------
function chooseIntent(s, e) {
  const p = e.def.pattern;
  let id;
  if (p.type === 'sequence') {
    id = p.order[e.step % p.order.length];
  } else {
    const max = p.maxRepeat ?? 99;
    const tail = e.history.slice(-max);
    const banned = tail.length === max && tail.every((m) => m === tail[0]) ? tail[0] : null;
    let pool = Object.entries(p.weights).filter(([m, w]) => w > 0 && m !== banned);
    if (pool.length === 0) pool = Object.entries(p.weights);
    let roll = rand(s) * pool.reduce((a, [, w]) => a + w, 0);
    id = pool[pool.length - 1][0];
    for (const [m, w] of pool) { if ((roll -= w) < 0) { id = m; break; } }
  }
  e.step += 1;
  e.intent = id;
  e.history.push(id);
}

// What the player is shown above an enemy: exact numbers, computed with the same maths as the hit itself.
export function intentView(s, e) {
  const m = moveOf(e);
  const parts = [];
  let value = '';
  for (const eff of m.effects) {
    if (eff.do === 'damage') {
      const n = attackDamage(s, e, s.player, effectAmount(eff, e)), times = effectTimes(eff, e);
      value = times > 1 ? `${n}×${times}` : `${n}`;
      parts.push(times > 1 ? `attack you ${times} times for ${n} damage each` : `attack you for ${n} damage`);
    } else if (eff.do === 'guard') {
      if (!value) value = `${effectAmount(eff, e)}`;
      parts.push(`gain ${effectAmount(eff, e)} Guard`);
    } else if (eff.do === 'status') {
      const d = statusDef(s, eff.status);
      if (!value) value = `${eff.amount}`;
      parts.push(d.good ? `gain ${eff.amount} ${d.name}` : `apply ${eff.amount} ${d.name} to you`);
    }
  }
  return { kind: m.intent, value, name: m.name, text: `${m.name}: will ${parts.join(' and ')}` };
}

export function endTurn(s) {
  if (s.phase !== 'player') return false;
  s.discard.push(...s.hand);
  s.hand = [];
  s.phase = 'enemy';
  s.enemyQueue = s.enemies.map((e, i) => i).filter((i) => alive(s.enemies[i]));
  emit(s, { t: 'end_turn' });
  if (s.enemyQueue.length === 0) startPlayerTurn(s);
  return true;
}

// Runs one enemy's action. The UI calls this with pauses in between; the simulator just loops.
// Returns true while more enemies are still to act.
export function enemyStep(s) {
  if (s.phase !== 'enemy') return false;
  const i = s.enemyQueue.shift();
  const e = s.enemies[i];
  if (e && alive(e)) {
    if (s.data.rules.guardExpires) e.guard = 0;
    refreshKeepers(s, e);
    turnStartStatuses(s, e);
    if (alive(e)) {
      const m = moveOf(e);
      emit(s, { t: 'move', enemy: i, move: m.id, intent: m.intent });
      resolveEffects(s, m.effects, e, s.player, null);
      turnEndStatuses(s, e);
      chooseIntent(s, e);
    }
  }
  if (checkEnd(s)) return false;
  if (s.enemyQueue.length === 0) { startPlayerTurn(s); return false; }
  return true;
}

function checkEnd(s) {
  if (s.player.hp <= 0) { s.phase = 'lost'; return true; }
  if (s.enemies.every((e) => !alive(e))) { s.phase = 'won'; return true; }
  return false;
}

// ---------- card text, generated from the effects so it can never disagree with what the Mod does ----------
// Keywords are wrapped in {braces}; the UI colours them and attaches tooltips.
// With a fight `s`, damage numbers include the Ward's statuses. With a `target` enemy as well, they are
// exactly what that enemy would be hit for (the preview shown while a Mod is held over it). Statuses the
// Mod itself applies earlier in its effect list count for its later hits, as they do when it is played.
// A number that differs from the Mod's base value is marked [n|up] or [n|down] so the UI can colour it.
export function describeCard(data, card, s = null, target = null) {
  if (card.text) return card.text;
  const src = s ? { statuses: { ...s.player.statuses }, spent: { ...(s.player.spent || {}) } } : null;
  let lastSpent = null; // set by "regain all X spent this fight", so a hit that follows can read "the same amount"
  // Statuses the player's Hacks hand out each time he damages himself (Hurt): counted for the Overspend toll this Mod
  // would cost right now and for its own "lose health" effects, so numbers that depend on them are exact.
  const regained = new Set(); // statuses this Mod itself would make the player gain before they are removed
  const selfHit = () => {
    if (!src) return;
    for (const id of s.hacks) for (const tr of byId(data.hacks, id).triggers || []) {
      if (tr.when !== 'self_damage') continue;
      for (const e of tr.effects) if (e.do === 'status' && (!e.target || e.target === 'self')) { if (!(src.statuses[e.status] > 0)) regained.add(e.status); src.statuses[e.status] = (src.statuses[e.status] || 0) + e.amount; }
    }
  };
  if (s && card.cost !== undefined && s.hand.some((inst) => inst.id === card.id) && overspendToll(s, card) > 0) selfHit();
  const foeNow = s && target ? { statuses: { ...target.statuses } } : null;
  const shownDamage = (eff) => {
    if (!src) return `${eff.amount}`;
    const onFoe = eff.target !== 'self' && eff.target !== 'player';
    const n = attackDamage(s, src, onFoe ? foeNow : null, effectAmount(eff, src));
    return n > eff.amount ? `${n}|up` : n < eff.amount ? `${n}|down` : `${n}`;
  };
  const cardAll = card.target === 'all_enemies';
  const foe = [], other = [];
  for (const eff of card.effects) {
    const times = eff.times > 1 ? ` ${eff.times} times` : '';
    const d = eff.do === 'status' ? byId(data.statuses, eff.status) : null;
    if (eff.do === 'clear_status') {
      const onSelf = !eff.target || eff.target === 'self' || eff.target === 'player';
      // In a fight, say so when a Patch will keep the status this time.
      const keeper = s && onSelf && (src.statuses[eff.status] || 0) > 0 ? keeperOf(s, s.player, eff.status, regained.has(eff.status)) : null;
      other.push(`remove all {${byId(data.statuses, eff.status).name}}${keeper ? ' ([kept])' : ''}`);
      if (src && onSelf && !keeper) { src.spent[eff.status] = (src.spent[eff.status] || 0) + (src.statuses[eff.status] || 0); delete src.statuses[eff.status]; }
      continue;
    }
    // A Patch reads as the stacks it adds; what the status does is in its tooltip (Miguel's wording, 2026-12-26).
    if (card.type === 'patch' && d && d.kind === 'periodic_status') { other.push(statusText(data, d).replace(/\.$/, '').replace(/^./, (c) => c.toLowerCase())); continue; }
    if (card.type === 'patch' && d) { other.push(`add [${eff.amount}] ${eff.amount === 1 ? 'stack' : 'stacks'} of {${d.name}}`); if (src) src.statuses[d.id] = (src.statuses[d.id] || 0) + eff.amount; continue; }
    const onFoes = eff.do === 'damage' || (d && !d.good && eff.target !== 'self');
    const all = onFoes && (eff.target ? eff.target === 'all_enemies' : cardAll);
    let text;
    if (eff.do === 'damage') {
      text = `deal [${shownDamage(eff)}] damage${times}`;
      // In a fight the exact number of hits is shown too, so nothing has to be worked out by the player.
      if (eff.repeatPer) text += `. Repeat for each {${byId(data.statuses, eff.repeatPer).name}}${src ? ` ([×${effectTimes(eff, src)}])` : ''}`;
    }
    else if (eff.do === 'guard') text = `gain [${eff.amount}] {Guard}`;
    else if (eff.do === 'vit') text = `gain [${eff.amount}] {Vit}`;
    else if (eff.do === 'lose_health') { text = `lose [${eff.amount}] health`; if (eff.amount > 0 && (!eff.target || eff.target === 'self')) selfHit(); }
    else if (eff.do === 'draw') text = `draw [${eff.amount}]`;
    else if (d) text = d.good ? `gain [${eff.amount}] {${d.name}}` : `apply [${eff.amount}] {${d.name}}`;
    else continue;
    if (eff.perStatus && (eff.do === 'guard' || eff.do === 'damage' || d)) {
      const pname = `{${byId(data.statuses, eff.perStatus).name}}`, spent = eff.perKind === 'spent';
      const total = src ? (eff.do === 'damage' ? shownDamage(eff).split('|')[0] : effectAmount(eff, src)) : null;
      const unit = eff.do === 'guard' ? '{Guard}' : eff.do === 'damage' ? 'damage' : `{${d.name}}`;
      if (spent && eff.amount === 0 && eff.perAmount === 1) {
        // The whole amount is what was spent: reads as "regain all ...", "... equal to ...", or "the same amount".
        if (eff.do === 'damage' && lastSpent === eff.perStatus && other.length && !all) {
          other[other.length - 1] = `${other[other.length - 1].replace(/ \(\[\d+\]\)$/, '')} and deal the same amount of damage${times}${src ? ` ([${total}])` : ''}`;
          continue;
        }
        if (d && eff.status === eff.perStatus) text = `regain all ${pname} spent this fight`;
        else if (eff.do === 'damage') text = `deal damage equal to the ${pname} spent this fight${times}`;
        else text = `gain ${unit} equal to the ${pname} spent this fight`;
        if (src) text += ` ([${total}])`;
        lastSpent = eff.perStatus;
      } else {
        if (eff.do === 'damage') text = `deal [${eff.amount}] damage${times}`; // the base number; the exact total follows
        text += `. ${eff.do === 'damage' ? 'Deal' : 'Gain'} [${eff.perAmount || 0}] additional ${unit} for each ${pname}${spent ? ' spent this fight' : ''}`;
        if (src) text += ` ([${total}] now)`;
      }
    }
    if (d && src) { // carry this status forward to the Mod's later hits
      const unit = d.good || eff.target === 'self' || eff.target === 'player' ? src : foeNow;
      if (unit) unit.statuses[d.id] = (unit.statuses[d.id] || 0) + effectAmount(eff, src) * (eff.times || 1);
    }
    (all ? foe : other).push(text);
  }
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const out = other.map((t) => cap(t) + '.');
  if (card.vanish === true && card.type !== 'patch') out.push('{Vanish}.');
  if (foe.length) out.unshift(`Every enemy: ${foe.join(', ')}.`);
  return out.join(' ');
}

// Hack text, generated from its triggers the same way (a Hack may carry a hand-written `text` to override).
export function describeHack(data, hack) {
  if (hack.text) return hack.text;
  return (hack.triggers || []).map((tr) => {
    const what = describeCard(data, { effects: tr.effects || [], target: 'all_enemies' });
    return `${HACK_WHEN[tr.when] || 'Sometimes'}: ${what.charAt(0).toLowerCase()}${what.slice(1)}`;
  }).join(' ');
}

export function keywordText(data, word) {
  if (data.keywords[word]) return data.keywords[word];
  const st = data.statuses.find((x) => x.name === word);
  return st ? statusText(data, st) : '';
}
