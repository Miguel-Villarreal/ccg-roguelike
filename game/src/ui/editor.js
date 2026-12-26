// The Workshop: the no-code editor for all game content.
// It edits the same content object the game runs on, and saves each changed item through storage.js.
// Forms are generated from the content itself, so a new field or effect type added to the engine
// only needs one line in the option lists below to become editable here.
import { validate, hackOwner } from '../engine/content.js';
import { describeHack, HACK_WHEN } from '../engine/combat.js';
import * as store from './storage.js';

// ---------- option lists (the dropdowns) ----------
const EFFECTS = [['damage', 'Deal damage'], ['guard', 'Gain Guard'], ['status', 'Apply a status'], ['vit', 'Gain Vit'], ['lose_health', 'Lose health'], ['draw', 'Draw Mods'], ['clear_status', 'Remove all of a status']];
const PER_EFFECTS = ['damage', 'guard', 'status']; // effects that can take "extra for each stack"
const CARD_TYPES = [['attack', 'Attack'], ['guard', 'Guard'], ['utility', 'Utility'], ['patch', 'Patch (stays active all fight, card vanishes)']];
const KEEP_PER = [['consume', 'Each stack works once, then is used up'], ['gain', 'Once; again after that status is all lost and gained anew'], ['turn', 'Once each turn'], ['fight', 'Once each fight']];
const CARD_TARGETS = [['enemy', 'One enemy (player picks)'], ['all_enemies', 'Every enemy'], ['self', 'The Ward himself']];
const CARD_EFF_TARGETS = [['', 'Automatic'], ['chosen', 'The picked enemy'], ['all_enemies', 'Every enemy'], ['self', 'The Ward himself']];
const HACK_EFF_TARGETS = [['', 'Automatic'], ['all_enemies', 'Every enemy'], ['self', 'The owner himself']];
const HACK_WHENS = Object.entries(HACK_WHEN);
const ENEMY_EFF_TARGETS = [['', 'Automatic'], ['player', 'The Ward'], ['self', 'Itself']];
const INTENTS = [['attack', 'Attack icon'], ['guard', 'Guard icon'], ['buff', 'Buff icon (strengthens itself or an ally)'], ['debuff', 'Debuff icon (weakens the Ward)']];
const STATUS_KINDS = [['attack_add', 'Adds damage to its attacks (per stack)'], ['attack_dealt_mult', 'Multiplies damage it deals'], ['attack_taken_mult', 'Multiplies damage it takes'], ['turn_start_damage', 'Loses health at the start of its turn (per stack)'], ['counter', 'Nothing by itself: a counter that Hacks and Mods use'], ['keep_status', 'Keeps another status from being removed'], ['periodic_status', 'Every few turns, gives stacks of another status']];
const DECAYS = [['per_turn', 'Drops by 1 each turn'], ['none', 'Never wears off']];
const PATTERNS = [['sequence', 'Fixed order, repeating'], ['weighted', 'Random, by chance']];

const TABS = [['cards', 'Mods'], ['enemies', 'Enemies'], ['encounters', 'Fights'], ['statuses', 'Statuses'], ['characters', 'Character'], ['hacks', 'Hacks'], ['decks', 'Decks'], ['keywords', 'Keywords'], ['rules', 'Rules']];
const LIST_TABS = ['cards', 'enemies', 'encounters', 'statuses', 'characters', 'decks', 'hacks'];

let ctx = null;          // { data, shipped, canSave, cardPreview(card), close(encounterId|null) }
let root = null;
let tab = 'cards';
let cur = {};            // selected item id per tab
let kwRows = [];         // keywords edited as rows
let saveTimers = new Map();
let pending = 0, saveError = '';
let playFight = '';
let playDeck = '';       // test deck used by Playtest; '' means the starting deck
let deckSel = '';        // Decks tab: the Mod whose − and + buttons are showing

// ---------- small helpers ----------
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clone = (x) => JSON.parse(JSON.stringify(x));
const getPath = (o, path) => path.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
function setPath(o, path, value) {
  const keys = path.split('.'), last = keys.pop();
  const target = keys.reduce((x, k) => (x[k] ??= {}), o);
  if (value === undefined) delete target[last]; else target[last] = value;
}
const slug = (name) => (name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'item');
function freshId(list, name) {
  const base = slug(name);
  let id = base, n = 2;
  while (list.some((x) => x.id === id)) id = `${base}_${n++}`;
  return id;
}
const item = () => (LIST_TABS.includes(tab) ? ctx.data[tab].find((x) => x.id === cur[tab]) : tab === 'rules' ? ctx.data.rules : null);
const shippedItem = (t, id) => ctx.shipped[t].find((x) => x.id === id);
const isEdited = (t, it) => { const sh = shippedItem(t, it.id); return !sh || !same(sh, it); };
const artList = () => [...new Set(['cards', 'enemies', 'characters', 'encounters', 'hacks'].flatMap((t) => ctx.data[t].map((x) => x.art || x.background)).filter(Boolean))].sort();

// ---------- field builders ----------
function field(label, path, type, { options, rebuild = false, hint = '', min = 0, step = 1, width = '' } = {}) {
  const it = item(), v = getPath(it, path);
  const attrs = `data-path="${path}" data-t="${type}" ${rebuild ? 'data-rebuild="1"' : ''}`;
  let input;
  if (type === 'bool') input = `<span class="sw"><input type="checkbox" ${attrs} ${v ? 'checked' : ''}><i></i></span>`;
  else if (type === 'select' || type === 'opt') input = `<select ${attrs}>${options.map(([val, text]) => `<option value="${esc(val)}" ${String(v ?? '') === String(val) ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select>`;
  else if (type === 'int' || type === 'num') input = `<input type="number" ${attrs} value="${esc(v ?? '')}" min="${min}" step="${type === 'int' ? 1 : step}">`;
  else if (type === 'art') input = `<input type="text" ${attrs} value="${esc(v)}" list="ws-art">`;
  else if (type === 'area') input = `<textarea ${attrs} rows="2">${esc(v)}</textarea>`;
  else input = `<input type="text" ${attrs} value="${esc(v)}">`;
  return `<label class="f ${type} ${width}"><span>${esc(label)}</span>${input}${hint ? `<em>${esc(hint)}</em>` : ''}</label>`;
}

function effectRows(path, targets) {
  const list = getPath(item(), path) || [];
  const statuses = ctx.data.statuses.map((s) => [s.id, s.name]);
  const rows = list.map((eff, i) => {
    const p = `${path}.${i}`;
    return `<div class="row eff">
      ${field('Does', `${p}.do`, 'select', { options: EFFECTS, rebuild: true })}
      ${eff.do === 'status' || eff.do === 'clear_status' ? field('Status', `${p}.status`, 'select', { options: statuses }) : ''}
      ${eff.do === 'clear_status' ? '' : field('Amount', `${p}.amount`, 'int', { width: 'narrow' })}
      ${eff.do === 'damage' ? field('Hits', `${p}.times`, 'int', { width: 'narrow', min: 1 }) : ''}
      ${eff.do === 'damage' ? field('Repeat for each', `${p}.repeatPer`, 'opt', { options: [['', 'No repeat'], ...statuses.map(([id, name]) => [id, `Stack of ${name}`])] }) : ''}
      ${PER_EFFECTS.includes(eff.do) ? field('Extra', `${p}.perAmount`, 'int', { width: 'narrow' }) : ''}
      ${PER_EFFECTS.includes(eff.do) ? field('for each', `${p}.perStatus`, 'opt', { rebuild: true, options: [['', 'Nothing'], ...statuses.map(([id, name]) => [id, `Stack of ${name}`])] }) : ''}
      ${PER_EFFECTS.includes(eff.do) && eff.perStatus ? field('counting', `${p}.perKind`, 'opt', { options: [['', 'Stacks held now'], ['spent', 'Stacks spent this fight']] }) : ''}
      ${field('On whom', `${p}.target`, 'opt', { options: targets })}
      <span class="rowbtns"><button data-act="up" data-path="${path}" data-idx="${i}" title="Move up" ${i === 0 ? 'disabled' : ''}>↑</button><button data-act="rm" data-path="${path}" data-idx="${i}" title="Remove">✕</button></span>
    </div>`;
  }).join('');
  return `<div class="rows">${rows}</div><button class="add" data-act="push" data-path="${path}" data-val='{"do":"damage","amount":5}'>+ Add effect</button>`;
}

// ---------- forms, one per tab ----------
function formCards() {
  return `<div class="grid">
      ${field('Name', 'name', 'text', { width: 'wide' })}
      ${field('Type', 'type', 'select', { options: CARD_TYPES, rebuild: true })}
      ${field('Vit cost', 'cost', 'int', { width: 'narrow' })}
      ${field('Aimed at', 'target', 'select', { options: CARD_TARGETS })}
      ${field('Picture', 'art', 'art', { width: 'wide' })}
      ${field('Available', 'enabled', 'bool', { hint: 'Off keeps it out of rewards once runs exist.' })}
      ${item().type === 'patch' ? '' : field('Vanishes when played', 'vanish', 'bool', { hint: 'Goes to the Vanish pile: gone until the next fight.' })}
    </div>
    ${item().type === 'patch' ? '<p class="note">A Patch stays active for the rest of the fight and its card goes to the Vanish pile when played. Give it an "Apply a status" effect: that status is what stays on the Ward, shown as a small icon under him with this Mod\'s picture. The card reads "Add 1 stack of ...", or the status\'s own explanation if it is an "every few turns" status.</p>' : ''}
    <h4>What it does, in order</h4>${effectRows('effects', CARD_EFF_TARGETS)}
    <h4>Card text</h4>
    <div class="grid">${field('Custom text (leave empty to write it automatically)', 'text', 'area', { width: 'full' })}</div>`;
}

function formEnemies() {
  const e = item(), moveOpts = e.moves.map((m) => [m.id, m.name]);
  const moves = e.moves.map((m, i) => `<div class="block">
      <div class="grid">
        ${field('Move name', `moves.${i}.name`, 'text')}
        ${field('Shown to the player as', `moves.${i}.intent`, 'select', { options: INTENTS })}
        <span class="rowbtns"><button data-act="rmmove" data-idx="${i}" ${e.moves.length === 1 ? 'disabled' : ''}>Remove move</button></span>
      </div>${effectRows(`moves.${i}.effects`, ENEMY_EFF_TARGETS)}</div>`).join('');
  let pattern;
  if (e.pattern.type === 'sequence') {
    pattern = `<div class="rows">${(e.pattern.order || []).map((id, i) => `<div class="row">
        ${field(`Turn ${i + 1}`, `pattern.order.${i}`, 'select', { options: moveOpts })}
        <span class="rowbtns"><button data-act="up" data-path="pattern.order" data-idx="${i}" ${i === 0 ? 'disabled' : ''}>↑</button><button data-act="rm" data-path="pattern.order" data-idx="${i}">✕</button></span></div>`).join('')}</div>
      <button class="add" data-act="push" data-path="pattern.order" data-val='${JSON.stringify(e.moves[0].id)}'>+ Add a turn</button>`;
  } else {
    pattern = `<div class="grid">${e.moves.map((m) => field(`Chance: ${m.name}`, `pattern.weights.${m.id}`, 'int', { width: 'narrow' })).join('')}
      ${field('Most times in a row', 'pattern.maxRepeat', 'int', { width: 'narrow', min: 1 })}</div>
      <p class="note">Chances are relative: a move with 3 is picked three times as often as a move with 1.</p>`;
  }
  return `<div class="grid">
      ${field('Name', 'name', 'text', { width: 'wide' })}
      ${field('Health', 'health', 'int', { width: 'narrow', min: 1 })}
      ${field('Size on screen', 'height', 'int', { width: 'narrow', min: 40 })}
      ${field('Picture', 'art', 'art', { width: 'wide' })}
    </div>
    <h4>Moves</h4>${moves}<button class="add" data-act="addmove">+ Add move</button>
    <h4>How it picks its next move</h4>
    <div class="grid">${field('Pattern', 'pattern.type', 'select', { options: PATTERNS, rebuild: true })}</div>${pattern}`;
}

function formEncounters() {
  const f = item(), opts = ctx.data.enemies.map((e) => [e.id, e.name]);
  return `<div class="grid">${field('Name', 'name', 'text', { width: 'wide' })}${field('Background', 'background', 'art', { width: 'wide' })}</div>
    <h4>Enemies, left to right (one to three)</h4>
    <div class="rows">${f.enemies.map((id, i) => `<div class="row">${field(`Enemy ${i + 1}`, `enemies.${i}`, 'select', { options: opts })}
      <span class="rowbtns"><button data-act="rm" data-path="enemies" data-idx="${i}" ${f.enemies.length === 1 ? 'disabled' : ''}>✕</button></span></div>`).join('')}</div>
    <button class="add" data-act="push" data-path="enemies" data-val='${JSON.stringify(opts[0] ? opts[0][0] : '')}' ${f.enemies.length >= 3 ? 'disabled' : ''}>+ Add enemy</button>`;
}

function formStatuses() {
  return `<div class="grid">
      ${field('Name (also the keyword on cards)', 'name', 'text', { width: 'wide' })}
      ${field('What it does', 'kind', 'select', { options: STATUS_KINDS, width: 'wide', rebuild: true })}
      ${item().kind === 'keep_status' ? field('Status it keeps', 'protects', 'select', { options: ctx.data.statuses.filter((s) => s.id !== item().id).map((s) => [s.id, s.name]) }) : ''}
      ${item().kind === 'keep_status' ? field('How often', 'per', 'select', { options: KEEP_PER, hint: 'One use per stack.' }) : ''}
      ${item().kind === 'periodic_status' ? field('Status it gives', 'gives', 'select', { options: ctx.data.statuses.filter((s) => s.id !== item().id).map((s) => [s.id, s.name]) }) : ''}
      ${item().kind === 'periodic_status' ? field('Every how many turns', 'every', 'int', { width: 'narrow', min: 1 }) : ''}
      ${item().kind === 'periodic_status' ? field('Only if the owner has none', 'onlyIfNone', 'bool') : ''}
      ${field('Strength', 'value', 'num', { width: 'narrow', step: 0.05 })}
      ${field('Over time', 'decay', 'select', { options: DECAYS })}
      ${field('Good for whoever has it', 'good', 'bool')}
      ${field('Explanation shown in tooltips', 'description', 'area', { width: 'full', hint: 'Put a keyword in {braces} to colour it and give it a tooltip on cards. An "every few turns" status writes its own if this is left empty.' })}
    </div>
    <p class="note">Strength is the stacks given each time for the "every few turns" kind. Strength is the amount per stack for the "adds" and "loses health" kinds, and the multiplier for the "multiplies" kinds (1.5 means 50% more, 0.75 means 25% less).</p>`;
}

// One row per Mod with − and + buttons; used for the starting deck and for test decks.
const deckList = (it) => (tab === 'decks' ? it.cards : it.deck);
function deckRows(list) {
  return ctx.data.cards.map((c) => {
    const n = list.filter((id) => id === c.id).length;
    return `<div class="row deck ${n ? '' : 'zero'}"><b>${esc(c.name)}</b><span class="tag">${c.cost} Vit · ${esc(c.type)}${c.target === 'all_enemies' ? ' · every enemy' : ''}</span>
      <span class="rowbtns"><button data-act="deck-" data-id="${c.id}" ${n ? '' : 'disabled'}>−</button><strong>${n}</strong><button data-act="deck+" data-id="${c.id}">+</button></span></div>`;
  }).join('');
}

// Decks tab: the Mods as real cards. Click one to show its − and + buttons; a badge shows how many copies are in the deck.
function deckCards(list) {
  return ctx.data.cards.map((c) => {
    const n = list.filter((id) => id === c.id).length, on = deckSel === c.id;
    let card; try { card = ctx.cardPreview(c); } catch { card = `<div class="nocard">${esc(c.name)}</div>`; }
    return `<div class="pick ${n ? 'in' : ''} ${on ? 'on' : ''}" data-act="pick" data-id="${c.id}">${card}
      ${n ? `<span class="count">×${n}</span>` : ''}
      ${on ? `<span class="step"><button data-act="deck-" data-id="${c.id}" title="Remove one copy" ${n ? '' : 'disabled'}>−</button><strong>${n}</strong><button data-act="deck+" data-id="${c.id}" title="Add one copy">+</button></span>` : ''}</div>`;
  }).join('');
}

function formDecks() {
  const d = item(), problems = validate(ctx.data).length > 0;
  const counts = CARD_TYPES.map(([type, label]) => [label, d.cards.filter((id) => ctx.data.cards.find((c) => c.id === id)?.type === type).length]).filter(([, n]) => n);
  const fights = ctx.data.encounters.map((f) => `<div class="row deck"><b>${esc(f.name)}</b><span class="tag">${esc(f.enemies.map((id) => ctx.data.enemies.find((e) => e.id === id)?.name || '?').join(', '))}</span>
      <span class="rowbtns"><button class="primary" data-act="fightdeck" data-id="${f.id}" ${problems ? 'disabled' : ''}>Fight</button></span></div>`).join('');
  return `<div class="grid">
      ${field('Deck name', 'name', 'text', { width: 'wide' })}
      ${field('Character', 'character', 'select', { options: ctx.data.characters.map((c) => [c.id, c.name]) })}
      <button data-act="deckstart" title="Replace this deck with the character's starting deck">Copy the starting deck</button>
      <button data-act="deckclear" ${d.cards.length ? '' : 'disabled'}>Empty the deck</button>
    </div>
    <p class="note">A test deck is only for trying things out in a single fight. It does not change the character's starting deck.</p>
    <h4>Mods in this deck · ${d.cards.length}${counts.length ? ` (${counts.map(([l, n]) => `${n} ${l.toLowerCase()}`).join(', ')})` : ''}</h4>
    <p class="note">Click a Mod to show its − and + buttons, then choose how many copies go in the deck.</p>
    <div class="picks">${deckCards(d.cards)}</div>
    <h4>Fight with this deck</h4><div class="rows">${fights}</div>`;
}

function formCharacters() {
  const ch = item();
  const rows = deckRows(ch.deck);
  return `<div class="grid">
      ${field('Name', 'name', 'text', { width: 'wide' })}
      ${field('Starting health', 'health', 'int', { width: 'narrow', min: 1 })}
      ${field('Size on screen', 'height', 'int', { width: 'narrow', min: 40 })}
      ${field('Picture', 'art', 'art', { width: 'wide' })}
      ${field('Base Hack', 'baseHack', 'opt', { rebuild: true, width: 'wide', hint: 'His own mechanic: he starts with this Hack and no other character can gain it.',
        options: [['', 'None'], ...ctx.data.hacks.filter((h) => { const o = hackOwner(ctx.data, h.id); return !o || o.id === ch.id; }).map((h) => [h.id, h.name])] })}
    </div>
    <h4>Starting deck · ${ch.deck.length} Mods</h4><div class="rows">${rows}</div>`;
}

// Hacks: passive items. Each is a list of "when this happens, do these effects".
const hackText = (h) => { try { return describeHack(ctx.data, h).replace(/\[([^\]|]+)(?:\|\w+)?\]/g, '$1').replace(/\{(\w+)\}/g, '$1'); } catch { return ''; } };
function formHacks() {
  const h = item(), owner = hackOwner(ctx.data, h.id);
  const triggers = (h.triggers || []).map((tr, i) => `<div class="block">
      <div class="grid">
        ${field('When', `triggers.${i}.when`, 'select', { options: HACK_WHENS, width: 'wide' })}
        <span class="rowbtns"><button data-act="rm" data-path="triggers" data-idx="${i}">Remove trigger</button></span>
      </div>${effectRows(`triggers.${i}.effects`, HACK_EFF_TARGETS)}</div>`).join('');
  return `<div class="grid">
      ${field('Name', 'name', 'text', { width: 'wide' })}
      ${field('Picture', 'art', 'art', { width: 'wide' })}
      ${field('Number shown on its icon', 'counter', 'opt', { options: [['', 'None'], ...ctx.data.statuses.map((s) => [s.id, `Amount of ${s.name}`])] })}
      ${field('Available', 'enabled', 'bool', { hint: 'Off keeps it out of rewards and shops once runs exist.' })}
    </div>
    <p class="note">${owner ? `This is the base Hack of <b>${esc(owner.name)}</b>: he starts every run with it and no other character can ever gain it. Change that on the Character tab.`
      : 'Nobody\'s base Hack: any character will be able to gain it once runs exist. To make it one character\'s own, pick it as their base Hack on the Character tab.'}</p>
    <h4>What it does</h4>${triggers}
    <button class="add" data-act="push" data-path="triggers" data-val='{"when":"turn_start","effects":[{"do":"guard","amount":1}]}'>+ Add trigger</button>
    <p class="note">"Damages himself" means health the owner takes from himself: an Overspend toll, or a "lose health" or damage effect of his own Mod. Each one counts once, whatever its size. Damage from enemies and statuses does not count.</p>
    <h4>Text shown to the player</h4>
    <p class="note">Reads as: <b id="ws-hacktext">${esc(hackText(h))}</b></p>
    <div class="grid">${field('Custom text (leave empty to write it automatically)', 'text', 'area', { width: 'full' })}</div>`;
}

function formKeywords() {
  return `<p class="note">Words explained in a tooltip when they appear on a Mod. Statuses explain themselves and do not need an entry here.</p>
    <div class="rows">${kwRows.map((r, i) => `<div class="row kw">
      <label class="f text"><span>Word</span><input type="text" data-kw="${i}" data-k="w" value="${esc(r.w)}"></label>
      <label class="f area full"><span>Explanation</span><textarea rows="2" data-kw="${i}" data-k="t">${esc(r.t)}</textarea></label>
      <span class="rowbtns"><button data-act="kwrm" data-idx="${i}">✕</button></span></div>`).join('')}</div>
    <button class="add" data-act="kwadd">+ Add keyword</button>`;
}

function formRules() {
  return `<h4>Each turn</h4><div class="grid">
      ${field('Vit per turn', 'vitPerTurn', 'int', { width: 'narrow' })}
      ${field('Mods drawn per turn', 'handSize', 'int', { width: 'narrow', min: 1 })}
      ${field('Unspent Vit carries over', 'carryOverVit', 'bool')}
      ${field('Guard expires at the start of the owner\'s next turn', 'guardExpires', 'bool')}
    </div>
    <h4>Overspending</h4><div class="grid">
      ${field('Overspending allowed', 'overspend.enabled', 'bool')}
      ${field('Health lost per Vit over', 'overspend.healthPerVit', 'int', { width: 'narrow' })}
      ${field('Overspending can kill you', 'overspend.canKill', 'bool')}
    </div>`;
}

const FORMS = { cards: formCards, enemies: formEnemies, encounters: formEncounters, statuses: formStatuses, characters: formCharacters, decks: formDecks, hacks: formHacks, keywords: formKeywords, rules: formRules };
const BLANK = {
  cards: () => ({ name: 'New Mod', type: 'attack', cost: 1, target: 'enemy', art: ctx.data.cards[0]?.art || '', enabled: true, effects: [{ do: 'damage', amount: 5 }] }),
  enemies: () => ({ name: 'New enemy', art: ctx.data.enemies[0]?.art || '', height: 200, health: 20, moves: [{ id: 'hit', name: 'Hit', intent: 'attack', effects: [{ do: 'damage', amount: 5 }] }], pattern: { type: 'sequence', order: ['hit'] } }),
  encounters: () => ({ name: 'New fight', background: ctx.data.encounters[0]?.background || '', enemies: [ctx.data.enemies[0]?.id].filter(Boolean) }),
  statuses: () => ({ name: 'New status', kind: 'attack_add', value: 1, decay: 'none', good: true, description: '' }),
  hacks: () => ({ name: 'New Hack', art: '', enabled: true, triggers: [{ when: 'turn_start', effects: [{ do: 'guard', amount: 1 }] }] }),
  decks: () => ({ name: 'New deck', character: ctx.data.characters[0].id, cards: [...ctx.data.characters[0].deck] }), // starts as a copy of the starting deck
};

// ---------- drawing ----------
function listHTML() {
  if (!LIST_TABS.includes(tab)) return '';
  const rows = ctx.data[tab].map((it) => {
    const tag = tab === 'cards' ? `${it.cost} · ${it.type}` : tab === 'enemies' ? `${it.health} hp` : tab === 'encounters' ? `${it.enemies.length} enemies` : tab === 'decks' ? `${it.cards.length} Mods` : tab === 'hacks' ? (hackOwner(ctx.data, it.id) ? `base · ${hackOwner(ctx.data, it.id).name}` : '') : '';
    return `<button class="li ${it.id === cur[tab] ? 'on' : ''} ${it.enabled === false ? 'off' : ''}" data-act="select" data-id="${it.id}">
      <b>${esc(it.name)}</b><span class="tag">${esc(tag)}</span>${isEdited(tab, it) ? '<i class="dot" title="Changed from the original"></i>' : ''}</button>`;
  }).join('');
  return `<aside class="list">${BLANK[tab] ? '<button class="add" data-act="new">+ New</button>' : ''}${rows}${tab === 'decks' && !rows ? '<p class="note">No test decks yet. Press New to build one.</p>' : ''}</aside>`;
}

function headerHTML() {
  const it = item();
  if (!LIST_TABS.includes(tab) || !it) return '';
  const sh = shippedItem(tab, it.id);
  const canDelete = tab !== 'characters';
  return `<div class="itemhead"><h3>${esc(it.name)}</h3><code>${esc(it.id)}</code><span class="sp"></span>
    ${sh && isEdited(tab, it) ? '<button data-act="restore">Restore original</button>' : ''}
    ${BLANK[tab] ? '<button data-act="dup">Duplicate</button>' : ''}
    ${canDelete ? '<button class="danger" data-act="del">Delete</button>' : ''}</div>`;
}

function statusText() {
  if (!ctx.canSave) return '<span class="st bad">Saving is off: your earlier edits could not be loaded. Reload the page.</span>';
  if (saveError) return `<span class="st bad">Could not save: ${esc(saveError)}</span>`;
  if (pending || saveTimers.size) return '<span class="st">Saving…</span>';
  return `<span class="st ok">${store.getMode() === 'cloud' ? 'All changes saved' : 'Saved in this browser only'}</span>`;
}

function draw() {
  const problems = validate(ctx.data);
  if (!ctx.data.encounters.some((f) => f.id === playFight)) playFight = ctx.data.encounters[0]?.id || '';
  if (!ctx.data.decks.some((d) => d.id === playDeck)) playDeck = '';
  const scroll = root.querySelector('.form')?.scrollTop || 0; // keep the place while clicking + and −
  root.innerHTML = `
    <header>
      <h2>Workshop</h2>
      <nav>${TABS.map(([id, label]) => `<button class="${id === tab ? 'on' : ''}" data-act="tab" data-id="${id}">${label}</button>`).join('')}</nav>
      <span class="sp"></span><span id="ws-status">${statusText()}</span>
      <select id="ws-deck" title="Deck to playtest with"><option value="">Starting deck</option>${ctx.data.decks.map((d) => `<option value="${d.id}" ${d.id === playDeck ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>
      <select id="ws-fight" title="Fight to playtest">${ctx.data.encounters.map((f) => `<option value="${f.id}" ${f.id === playFight ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select>
      <button class="primary" data-act="playtest" ${problems.length ? 'disabled' : ''}>Playtest</button>
      <button data-act="close" title="Back to the game">Close</button>
    </header>
    <div id="ws-problems" class="problems ${problems.length ? 'show' : ''}">${problemsHTML(problems)}</div>
    <main>${listHTML()}
      <section class="form">${headerHTML()}<div id="ws-form">${item() || tab === 'keywords' ? FORMS[tab]() : '<p class="note">Nothing here yet.</p>'}</div></section>
      ${tab === 'cards' && item() ? '<aside class="preview"><h4>Preview</h4><div id="ws-preview"></div></aside>' : ''}
    </main>
    <datalist id="ws-art">${artList().map((a) => `<option value="${esc(a)}">`).join('')}</datalist>`;
  root.querySelector('.form').scrollTop = scroll;
  refreshPreview();
}
const problemsHTML = (p) => (p.length ? `<b>Fix these before playtesting:</b><ul>${p.slice(0, 6).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');

function refreshPreview() {
  const box = root.querySelector('#ws-preview');
  const ht = root.querySelector('#ws-hacktext'); if (ht && item()) ht.textContent = hackText(item());
  if (box && item()) { try { box.innerHTML = ctx.cardPreview(item()); } catch { box.innerHTML = '<p class="note">Preview unavailable until the problems above are fixed.</p>'; } }
}
// Light refresh after typing: everything except the form the cursor is in.
function refreshAround() {
  const problems = validate(ctx.data);
  const pb = root.querySelector('#ws-problems');
  pb.className = `problems ${problems.length ? 'show' : ''}`; pb.innerHTML = problemsHTML(problems);
  root.querySelectorAll('[data-act="playtest"],[data-act="fightdeck"]').forEach((b) => { b.disabled = problems.length > 0; });
  root.querySelector('#ws-status').innerHTML = statusText();
  const it = item();
  if (it && LIST_TABS.includes(tab)) {
    const row = root.querySelector(`.li[data-id="${it.id}"]`);
    if (row) {
      row.querySelector('b').textContent = it.name;
      const dot = row.querySelector('.dot'), edited = isEdited(tab, it);
      if (edited && !dot) row.insertAdjacentHTML('beforeend', '<i class="dot" title="Changed from the original"></i>');
      else if (!edited && dot) dot.remove();
    }
    const h = root.querySelector('.itemhead h3'); if (h) h.textContent = it.name;
  }
  refreshPreview();
}

// ---------- saving ----------
function scheduleSave(t = tab, id = cur[tab]) {
  if (!ctx.canSave) return;
  const key = `${t}/${id || ''}`;
  clearTimeout(saveTimers.get(key));
  saveTimers.set(key, setTimeout(() => { saveTimers.delete(key); saveNow(t, id); }, 500));
  const st = root.querySelector('#ws-status'); if (st) st.innerHTML = statusText();
}
function saveNow(t, id) {
  let job;
  if (t === 'rules') job = store.save('config', 'rules', same(ctx.data.rules, ctx.shipped.rules) ? null : ctx.data.rules);
  else if (t === 'keywords') job = store.save('config', 'keywords', same(ctx.data.keywords, ctx.shipped.keywords) ? null : { words: ctx.data.keywords });
  else {
    const it = ctx.data[t].find((x) => x.id === id), sh = shippedItem(t, id);
    if (!it) job = store.save(t, id, sh ? { _deleted: true } : null);
    else job = store.save(t, id, sh && same(sh, it) ? null : it);
  }
  pending++;
  job.then(() => { saveError = ''; }, (e) => { saveError = (e && e.message) || 'the page storage refused the change'; })
    .finally(() => { pending--; const st = root && root.querySelector('#ws-status'); if (st) st.innerHTML = statusText(); });
}
function flushSaves() {
  for (const [key, timer] of saveTimers) { clearTimeout(timer); const [t, id] = key.split('/'); saveNow(t, id); }
  saveTimers.clear();
}

// ---------- reacting to edits ----------
function normaliseEffect(eff) {
  if (eff.do !== 'status' && eff.do !== 'clear_status') delete eff.status; else if (!eff.status) eff.status = ctx.data.statuses[0]?.id;
  if (eff.do !== 'damage') { delete eff.times; delete eff.repeatPer; }
  if (eff.do === 'clear_status') eff.amount = 0;
  if (!PER_EFFECTS.includes(eff.do)) { delete eff.perAmount; delete eff.perStatus; delete eff.perKind; }
}
function onField(el) {
  if (el.id === 'ws-fight') { playFight = el.value; return; }
  if (el.id === 'ws-deck') { playDeck = el.value; return; }
  if (el.dataset.kw !== undefined) {
    kwRows[+el.dataset.kw][el.dataset.k] = el.value;
    ctx.data.keywords = Object.fromEntries(kwRows.filter((r) => r.w.trim()).map((r) => [r.w.trim(), r.t]));
    scheduleSave('keywords', ''); refreshAround(); return;
  }
  const path = el.dataset.path; if (!path) return;
  const it = item(), t = el.dataset.t;
  let v;
  if (t === 'bool') v = el.checked;
  else if (t === 'int') v = el.value === '' ? 0 : Math.round(Number(el.value));
  else if (t === 'num') v = el.value === '' ? 0 : Number(el.value);
  else if (t === 'opt') v = el.value === '' ? undefined : el.value;
  else v = el.value;
  if (path === 'text' && v === '') v = undefined;
  if (path.endsWith('.times') && v <= 1) v = undefined;
  setPath(it, path, v);
  if (path.endsWith('.do')) normaliseEffect(getPath(it, path.slice(0, -3)));
  if (path === 'kind' && tab === 'statuses') {
    if (v === 'keep_status') { it.protects ??= ctx.data.statuses.find((s) => s.id !== it.id)?.id; it.per ??= 'consume'; }
    else { delete it.protects; delete it.per; }
    if (v === 'periodic_status') { it.gives ??= ctx.data.statuses.find((s) => s.id !== it.id)?.id; it.every ??= 2; it.onlyIfNone ??= true; }
    else { delete it.gives; delete it.every; delete it.onlyIfNone; }
  }
  if (path === 'pattern.type') {
    if (v === 'sequence') it.pattern = { type: 'sequence', order: it.moves.map((m) => m.id) };
    else it.pattern = { type: 'weighted', weights: Object.fromEntries(it.moves.map((m) => [m.id, 1])), maxRepeat: 2 };
  }
  scheduleSave();
  if (el.dataset.rebuild) draw(); else refreshAround();
}

function onAction(el) {
  const act = el.dataset.act, it = item();
  if (act === 'tab') { tab = el.dataset.id; if (LIST_TABS.includes(tab) && !ctx.data[tab].some((x) => x.id === cur[tab])) cur[tab] = ctx.data[tab][0]?.id; }
  else if (act === 'select') { cur[tab] = el.dataset.id; deckSel = ''; }
  else if (act === 'pick') deckSel = deckSel === el.dataset.id ? '' : el.dataset.id;
  else if (act === 'new' || act === 'dup') {
    const body = act === 'new' ? BLANK[tab]() : { ...clone(it), name: `${it.name} copy` };
    body.id = freshId(ctx.data[tab], body.name);
    ctx.data[tab].push(body); cur[tab] = body.id; scheduleSave();
  } else if (act === 'del') {
    const users = tab === 'cards' ? [...ctx.data.characters.filter((c) => c.deck.includes(it.id)).map((c) => `${c.name}'s starting deck`), ...ctx.data.decks.filter((d) => d.cards.includes(it.id)).map((d) => `the test deck "${d.name}"`)]
      : tab === 'enemies' ? ctx.data.encounters.filter((f) => f.enemies.includes(it.id)).map((f) => `the fight "${f.name}"`)
      : tab === 'statuses' ? [...ctx.data.statuses.filter((s) => s.protects === it.id || s.gives === it.id).map((s) => `the status "${s.name}"`), ...[...ctx.data.cards, ...ctx.data.enemies.flatMap((e) => e.moves)].filter((x) => x.effects.some((e) => (e.status === it.id || e.repeatPer === it.id || e.perStatus === it.id))).map((x) => `"${x.name}"`),
          ...ctx.data.hacks.filter((h) => h.counter === it.id || (h.triggers || []).some((tr) => tr.effects.some((e) => (e.status === it.id || e.repeatPer === it.id || e.perStatus === it.id)))).map((h) => `the Hack "${h.name}"`)]
      : tab === 'hacks' ? ctx.data.characters.filter((c) => c.baseHack === it.id).map((c) => `${c.name} (as his base Hack)`) : [];
    if (users.length) { root.querySelector('#ws-form').insertAdjacentHTML('afterbegin', `<p class="warn">Cannot delete "${esc(it.name)}" yet: it is used by ${esc(users.slice(0, 3).join(', '))}. Remove it there first.</p>`); return; }
    if (el.dataset.sure !== '1') { el.dataset.sure = '1'; el.textContent = 'Click again to delete'; return; }
    const id = it.id;
    ctx.data[tab] = ctx.data[tab].filter((x) => x.id !== id);
    cur[tab] = ctx.data[tab][0]?.id; scheduleSave(tab, id);
  } else if (act === 'restore') {
    const sh = clone(shippedItem(tab, it.id));
    ctx.data[tab][ctx.data[tab].indexOf(it)] = sh; scheduleSave();
  } else if (act === 'push') { const list = getPath(it, el.dataset.path) || []; setPath(it, el.dataset.path, list); list.push(JSON.parse(el.dataset.val)); scheduleSave(); }
  else if (act === 'rm') { getPath(it, el.dataset.path).splice(+el.dataset.idx, 1); scheduleSave(); }
  else if (act === 'up') { const l = getPath(it, el.dataset.path), i = +el.dataset.idx; [l[i - 1], l[i]] = [l[i], l[i - 1]]; scheduleSave(); }
  else if (act === 'addmove') {
    const id = freshId(it.moves, 'move');
    it.moves.push({ id, name: 'New move', intent: 'attack', effects: [{ do: 'damage', amount: 5 }] });
    if (it.pattern.type === 'weighted') it.pattern.weights[id] = 1; else it.pattern.order.push(id);
    scheduleSave();
  } else if (act === 'rmmove') {
    const [gone] = it.moves.splice(+el.dataset.idx, 1);
    if (it.pattern.type === 'weighted') delete it.pattern.weights[gone.id]; else it.pattern.order = it.pattern.order.filter((id) => id !== gone.id);
    scheduleSave();
  } else if (act === 'deck+') { deckList(it).push(el.dataset.id); scheduleSave(); }
  else if (act === 'deck-') { const l = deckList(it); l.splice(l.lastIndexOf(el.dataset.id), 1); scheduleSave(); }
  else if (act === 'deckstart') { it.cards = [...(ctx.data.characters.find((c) => c.id === it.character) || ctx.data.characters[0]).deck]; scheduleSave(); }
  else if (act === 'deckclear') { it.cards = []; scheduleSave(); }
  else if (act === 'fightdeck') { flushSaves(); playDeck = it.id; playFight = el.dataset.id; root.classList.remove('show'); ctx.close(playFight, playDeck); return; }
  else if (act === 'kwadd') kwRows.push({ w: '', t: '' });
  else if (act === 'kwrm') { kwRows.splice(+el.dataset.idx, 1); ctx.data.keywords = Object.fromEntries(kwRows.filter((r) => r.w.trim()).map((r) => [r.w.trim(), r.t])); scheduleSave('keywords', ''); }
  else if (act === 'playtest' || act === 'close') { flushSaves(); const fight = act === 'playtest' ? playFight : null; root.classList.remove('show'); ctx.close(fight, playDeck); return; }
  draw();
}

// ---------- entry points ----------
export function open(context) {
  ctx = context;
  root = document.getElementById('workshop');
  if (!root.dataset.wired) {
    root.dataset.wired = '1';
    root.addEventListener('input', (ev) => { if (ev.target.matches('input[type=text],input[type=number],textarea')) onField(ev.target); });
    root.addEventListener('change', (ev) => { if (ev.target.matches('select,input[type=checkbox]')) onField(ev.target); });
    root.addEventListener('click', (ev) => { const b = ev.target.closest('[data-act]'); if (b && !b.disabled) onAction(b); });
  }
  for (const t of LIST_TABS) if (!ctx.data[t].some((x) => x.id === cur[t])) cur[t] = ctx.data[t][0]?.id;
  kwRows = Object.entries(ctx.data.keywords).map(([w, t]) => ({ w, t }));
  root.classList.add('show');
  draw();
}
export const isOpen = () => !!root && root.classList.contains('show');
