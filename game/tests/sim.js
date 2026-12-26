// Headless check of the rules engine: rule tests plus many automated fights.
// Run with:  node tests/sim.js      (from the game folder; no install needed)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as C from '../src/engine/combat.js';
import { FILES, applyEdits, validate, hackOwner, gainableHacks } from '../src/engine/content.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const load = (n) => JSON.parse(readFileSync(join(dir, n + '.json'), 'utf8'));
const data = Object.fromEntries(FILES.map((n) => [n, load(n)]));

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) { failed++; console.log(`FAIL  ${name} ${extra}`); } else console.log(`ok    ${name}`); };
const fresh = (seed = 1, enc = 'ick_street_pair') => C.createCombat(data, { characterId: 'ward', encounterId: enc, seed });
const give = (s, ...ids) => { s.hand = ids.map((id, i) => ({ uid: 900 + i, id })); };

// ---- rule tests ----
{
  const problems = validate(data);
  check('shipped content has no problems', problems.length === 0, problems.join(' | '));
  const edited = applyEdits(data, {
    cards: { knuckle_bloom: { ...data.cards[0], effects: [{ do: 'damage', amount: 99 }] }, unhinge: { _deleted: true }, brand_new: { name: 'Brand New', type: 'attack', cost: 0, target: 'enemy', effects: [{ do: 'damage', amount: 1 }] } },
    config: { rules: { ...data.rules, vitPerTurn: 5 } },
  });
  check('Workshop edits change, remove and add items without touching the originals',
    edited.cards.find((c) => c.id === 'knuckle_bloom').effects[0].amount === 99 && !edited.cards.some((c) => c.id === 'unhinge')
    && edited.cards.some((c) => c.id === 'brand_new') && edited.rules.vitPerTurn === 5 && data.cards[0].effects[0].amount === 6 && data.rules.vitPerTurn === 3);
  check('a deck naming a removed Mod is reported as a problem', validate(edited).some((p) => p.includes('starting deck')));
  const custom = ['bone_shutter', 'bone_shutter', 'bone_shutter', 'bone_shutter', 'knuckle_bloom', 'knuckle_bloom', 'unhinge'];
  const s = C.createCombat(data, { characterId: 'ward', encounterId: 'ick_hound_pack', seed: 5, deck: custom });
  check('a test deck replaces the starting deck for that fight only',
    [...s.draw, ...s.hand].map((c) => c.id).sort().join() === [...custom].sort().join() && data.characters[0].deck.length === 16);
  const withDecks = applyEdits(data, { decks: { blocky: { name: 'Blocky', character: 'ward', cards: custom }, bad: { name: 'Bad', character: 'ward', cards: ['nope'] }, empty: { name: 'Empty', character: 'ward', cards: [] } } });
  const dp = validate(withDecks);
  check('saved test decks load, and broken ones are reported', withDecks.decks.length === 3 && dp.length === 2 && dp.some((p) => p.includes('"Bad"')) && dp.some((p) => p.includes('"Empty"')));
}
{
  // The number a Mod shows while held over an enemy must be the damage that enemy then takes.
  const withCard = { ...data, cards: [...data.cards, { id: 't_open', name: 'T', type: 'attack', cost: 0, target: 'enemy', effects: [{ do: 'status', status: 'exposed', amount: 1 }, { do: 'damage', amount: 6 }] }] };
  const shownNum = (s, i, e) => Number(/deal \[(\d+)/i.exec(C.describeCard(s.data, C.cardOf(s, s.hand[i]), s, e))[1]);
  let ok = true;
  for (const [st, who, card] of [['exposed', 'enemy', 'knuckle_bloom'], ['feeble', 'player', 'marrow_spike'], ['brawn', 'player', 'knuckle_bloom'], [null, null, 't_open']]) {
    const s = C.createCombat(withCard, { characterId: 'ward', encounterId: 'ick_street_pair', seed: 3 }); give(s, card);
    const e = s.enemies[0]; e.guard = 0; e.hp = e.maxHp = 99;
    if (st) (who === 'enemy' ? e : s.player).statuses[st] = 2;
    const n = shownNum(s, 0, e); C.playCard(s, 0, 0);
    if (99 - e.hp !== n) { ok = false; console.log(`      ${card}/${st}: shown ${n}, dealt ${99 - e.hp}`); }
  }
  check('damage previewed on a Mod over an enemy equals the damage dealt', ok);
  const s = fresh(); give(s, 'knuckle_bloom'); s.enemies[0].statuses.exposed = 1;
  check('a previewed number above the base value is marked as raised', C.describeCard(data, C.cardOf(s, s.hand[0]), s, s.enemies[0]).includes('[9|up]')
    && C.describeCard(data, C.cardOf(s, s.hand[0]), s).includes('[6]'));
}
{
  // The health cost previewed for a Mod must be the health the Ward then loses by playing it.
  let ok = true;
  for (const [card, vit] of [['marrow_spike', 0], ['unhinge', 1], ['gland_surge', 3], ['knuckle_bloom', 3], ['gland_surge', 0]]) {
    const s = fresh(); give(s, card); s.player.vit = vit;
    const n = C.healthCost(s, C.cardOf(s, s.hand[0])), hp = s.player.hp; C.playCard(s, 0, 0);
    if (hp - s.player.hp !== n) { ok = false; console.log(`      ${card} at ${vit} Vit: shown ${n}, lost ${hp - s.player.hp}`); }
  }
  check('health cost previewed for a Mod equals the health lost by playing it', ok);
}
{
  const s = fresh();
  check('starts with full Vit and a full hand', s.player.vit === data.rules.vitPerTurn && s.hand.length === data.rules.handSize);
  check('every enemy shows an intent from turn one', s.enemies.every((e) => C.intentView(s, e).value !== ''));
}
{
  const s = fresh(); give(s, 'knuckle_bloom');
  const hp = s.enemies[1].hp; C.playCard(s, 0, 1);
  check('attack deals its damage and costs Vit', s.enemies[1].hp === hp - 6 && s.player.vit === 2);
}
{
  const s = fresh(); give(s, 'marrow_spike', 'marrow_spike'); s.player.vit = 1;
  const hp = s.player.hp, toll = C.overspendToll(s, C.cardOf(s, s.hand[0]));
  C.playCard(s, 0, 1);
  check('overspending costs health per missing Vit', toll === 3 && s.player.hp === hp - 3 && s.player.vit === 0);
  s.player.hp = 6;
  check('overspend that would kill is not allowed', C.canPlay(s, 0) === false);
}
{
  const s = fresh(); give(s, 'bone_shutter'); C.playCard(s, 0);
  check('Guard is gained', s.player.guard === 5);
  s.enemies[0].hp = 0; s.enemies[1].intent = 'swing';
  const hp = s.player.hp; C.endTurn(s); while (C.enemyStep(s));
  check('Guard blocks damage, then expires next turn', s.player.hp === hp - (10 - 5) && s.player.guard === 0);
}
{
  const s = fresh(); give(s, 'unhinge', 'knuckle_bloom'); s.player.vit = 4;
  C.playCard(s, 0);
  check('hits every enemy and applies Exposed', s.enemies.every((e) => e.hp === e.maxHp - 9 && e.statuses.exposed === 1));
  const hp = s.enemies[0].hp; C.playCard(s, 0, 0);
  check('Exposed raises attack damage by half', s.enemies[0].hp === hp - 9);
}
{
  const s = fresh(); s.enemies[0].hp = 0; s.enemies[1].intent = 'swing'; s.player.statuses.exposed = 1;
  const shown = C.intentView(s, s.enemies[1]).value; const hp = s.player.hp;
  C.endTurn(s); while (C.enemyStep(s));
  check('shown intent number equals the damage actually taken', Number(shown) === hp - s.player.hp, `(shown ${shown}, took ${hp - s.player.hp})`);
}
{
  const a = fresh(42), b = fresh(42);
  check('same seed gives the same fight', JSON.stringify(a.hand) === JSON.stringify(b.hand) && a.enemies[0].intent === b.enemies[0].intent);
}
{
  const text = data.cards.map((c) => C.describeCard(data, c)).join(' ');
  const words = [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  check('every keyword used on a Mod has an explanation', words.every((w) => C.keywordText(data, w)), words.join(','));
}

{
  // Base Hacks and Hurt.
  const s = fresh();
  check('the Ward starts each fight with his base Hack and no Hurt', s.hacks.join() === 'ward_hurt' && !s.player.statuses.hurt);
  give(s, 'knuckle_bloom', 'bone_shutter'); C.playCard(s, 0, 0); C.playCard(s, 0);
  check('Mods that do not hurt the Ward give no Hurt', !s.player.statuses.hurt);
  give(s, 'gland_surge'); C.playCard(s, 0);
  check('a "lose health" Mod gives 1 Hurt', s.player.statuses.hurt === 1);
  give(s, 'unhinge'); s.player.vit = 0; C.playCard(s, 0);
  check('an Overspend gives 1 Hurt, whatever its size', s.player.statuses.hurt === 2);
  give(s, 'gland_surge', 'marrow_spike'); s.player.vit = 0; C.playCard(s, 0); s.player.vit = 0; C.playCard(s, 0, 0);
  check('Hurt adds up one per instance', s.player.statuses.hurt === 4);
  s.enemies.forEach((e) => { e.hp = e.maxHp = 500; });
  s.player.hp = s.player.maxHp = 500; s.player.statuses.bleed = 2;
  C.endTurn(s); while (C.enemyStep(s));
  check('damage from enemies and from Bleed gives no Hurt, and Hurt stays between turns', s.player.statuses.hurt === 4 && s.player.hp < 500);

  const more = { ...data,
    cards: [...data.cards, { id: 't_self', name: 'T', type: 'attack', cost: 0, target: 'self', effects: [{ do: 'damage', amount: 4, target: 'self' }] }],
    hacks: [...data.hacks,
      { id: 'loop', name: 'Loop', triggers: [{ when: 'self_damage', effects: [{ do: 'lose_health', amount: 1 }] }] },
      { id: 'free', name: 'Free', triggers: [{ when: 'turn_start', effects: [{ do: 'guard', amount: 2 }] }, { when: 'combat_start', effects: [{ do: 'damage', amount: 3 }] }] }],
    characters: [{ ...data.characters[0] }, { ...data.characters[0], id: 'other', name: 'Other', baseHack: 'loop' }] };
  const o = C.createCombat(more, { characterId: 'other', encounterId: 'ick_street_pair', seed: 2 });
  give(o, 'gland_surge'); const hp = o.player.hp; C.playCard(o, 0);
  check('another character has their own base Hack, gains no Hurt, and a self-damage Hack cannot loop', o.hacks.join() === 'loop' && !o.player.statuses.hurt && hp - o.player.hp === 3);
  const w = C.createCombat(more, { characterId: 'ward', encounterId: 'ick_street_pair', seed: 2 });
  give(w, 't_self', 't_self'); w.player.guard = 4; C.playCard(w, 0); const blocked = w.player.statuses.hurt; C.playCard(w, 0);
  check('self-damage fully stopped by Guard gives no Hurt; once it gets through it does', !blocked && w.player.statuses.hurt === 1);
  check('base Hacks belong to one character and are kept out of what others can gain',
    hackOwner(more, 'ward_hurt').id === 'ward' && hackOwner(more, 'free') === null && gainableHacks(more).map((h) => h.id).join() === 'free');
  more.characters[1].baseHack = 'ward_hurt';
  check('two characters sharing a base Hack is reported as a problem', validate(more).some((p) => p.includes('base Hack')));
  more.characters[1].baseHack = 'free';
  const f = C.createCombat(more, { characterId: 'other', encounterId: 'ick_street_pair', seed: 2 });
  check('start-of-fight and start-of-turn Hacks fire', f.player.guard === 2 && f.enemies.every((e) => e.hp === e.maxHp - 3));
  check('Hack text is generated from its triggers', C.describeHack(data, data.hacks[0]) === 'Each time you damage yourself: gain [1] {Hurt}.' && !!C.keywordText(data, 'Hurt'));
}

{
  // Clots: 4 damage, once more per Hurt, then Hurt goes to 0.
  const s = fresh(); const e = s.enemies[0]; e.hp = e.maxHp = 99; e.guard = 0;
  give(s, 'clots'); C.playCard(s, 0, 0);
  check('Clots with no Hurt hits once', e.hp === 95 && !s.player.statuses.hurt);
  give(s, 'gland_surge', 'clots'); C.playCard(s, 0);
  check('Clots text shows the number of hits in a fight', C.describeCard(data, C.cardOf(s, s.hand[0]), s).includes('([×2])')
    && C.describeCard(data, C.cardOf(s, s.hand[0])) === 'Deal [4] damage. Repeat for each {Hurt}. Remove all {Hurt}.');
  C.playCard(s, 0, 0);
  check('Clots with 1 Hurt hits twice and removes all Hurt', e.hp === 87 && !s.player.statuses.hurt);
  give(s, 'clots'); s.player.statuses.hurt = 2; s.player.vit = 0; C.playCard(s, 0, 0);
  check('each separate hit is marked for the screen (4 hits, 4 marks)', s.events.slice(s.events.map((ev) => ev.t).lastIndexOf('play')).filter((ev) => ev.t === 'hit' && ev.by === 'player').length === 4);
  check('Overspending on Clots counts its own Hurt (2 Hurt + 1 = 4 hits)', e.hp === 71 && !s.player.statuses.hurt);
}

{
  // Patches, the Vanish pile and Haemophilia.
  const s = fresh(); s.enemies.forEach((x) => { x.hp = x.maxHp = 9999; x.guard = 0; }); s.player.hp = s.player.maxHp = 9999;
  const e = s.enemies[0], P = s.player.statuses, next = () => { C.endTurn(s); while (C.enemyStep(s)); s.player.vit = 99; };
  s.draw = []; s.discard = []; give(s, 'haemophilia', 'clots'); s.player.vit = 99; P.hurt = 4;
  check('the Patch reads as Miguel worded it', C.describeCard(data, C.cardOf(s, s.hand[0])) === 'Add [1] stack of {Haemophilia}. Every 2 turns, if you have no {Haemophilia}, add 1 stack.');
  C.playCard(s, 0);
  check('a played Patch goes to the Vanish pile, not the discard pile, and stays active', s.vanish.map((c) => c.id).join() === 'haemophilia' && s.discard.length === 0 && P.haemophilia_patch === 1);
  check('playing the Patch gives 1 Haemophilia right away, and shows 2 turns to go', P.haemophilia === 1 && C.turnsUntil(s, s.player, 'haemophilia_patch') === 2);
  give(s, 'clots'); C.playCard(s, 0, 0);
  check('that first stack keeps Hurt and is used up', P.hurt === 4 && !P.haemophilia);
  next();
  check('after 1 turn: none, 1 turn to go', !P.haemophilia && C.turnsUntil(s, s.player, 'haemophilia_patch') === 1);
  next();
  check('after 2 turns: 1 stack of Haemophilia again', P.haemophilia === 1);
  check('the Patch card does not come back this fight', ![...s.draw, ...s.hand, ...s.discard].some((c) => c.id === 'haemophilia') && s.vanish.length === 1);
  next(); next();
  check('2 turns later, already holding a stack: no second stack', P.haemophilia === 1);
  give(s, 'clots', 'clots', 'gland_surge');
  check('Clots says when its Hurt will be kept', C.describeCard(data, C.cardOf(s, s.hand[0]), s).includes('[kept]'));
  let hp = e.hp; C.playCard(s, 0, 0);
  check('a stack of Haemophilia keeps Hurt once and is used up', hp - e.hp === 20 && P.hurt === 4 && !P.haemophilia);
  check('Clots stops saying so', !C.describeCard(data, C.cardOf(s, s.hand[0]), s).includes('[kept]'));
  C.playCard(s, 1);
  check('gaining Hurt does not bring Haemophilia back', P.hurt === 5 && !P.haemophilia);
  C.playCard(s, 0, 0);
  check('with no Haemophilia, Clots removes all Hurt', !P.hurt);
  next(); next();
  check('2 turns on, with none held, the Patch adds a stack again', P.haemophilia === 1);
  give(s, 'haemophilia'); C.playCard(s, 0);
  check('a second copy played adds its own stack right away', P.haemophilia === 2 && P.haemophilia_patch === 2);
  next(); next();
  check('but its every-2-turns part adds nothing while a stack is held', P.haemophilia === 2);
  P.haemophilia = 2; P.hurt = 1; give(s, 'clots', 'clots', 'clots'); C.playCard(s, 0, 0); C.playCard(s, 0, 0); C.playCard(s, 0, 0);
  check('stacks from other sources work one at a time (2 stacks keep Hurt twice)', !P.hurt && !P.haemophilia);
  const again = fresh();
  check('a new fight starts with the Patch back in the deck and an empty Vanish pile', [...again.draw, ...again.hand].some((c) => c.id === 'haemophilia') && again.vanish.length === 0 && !again.player.statuses.haemophilia_patch);
  for (const per of ['gain', 'turn', 'fight']) {
    const alt = { ...data, statuses: data.statuses.map((x) => (x.id === 'haemophilia' ? { ...x, per } : x)) };
    const f = C.createCombat(alt, { characterId: 'ward', encounterId: 'ick_street_pair', seed: 1 }); f.enemies.forEach((x) => { x.hp = x.maxHp = 9999; }); f.player.hp = f.player.maxHp = 9999;
    const F = f.player.statuses; F.haemophilia = 1; F.hurt = 1; f.player.vit = 99; give(f, 'clots', 'clots'); C.playCard(f, 0, 0);
    const first = F.hurt === 1 && F.haemophilia === 1; C.playCard(f, 0, 0); const second = !F.hurt;
    C.endTurn(f); while (C.enemyStep(f)); f.player.vit = 99; F.hurt = 1; give(f, 'clots'); C.playCard(f, 0, 0);
    check(`the other "how often" setting (${per}) still works`, first && second && (per === 'turn' ? F.hurt === 1 : !F.hurt));
  }
  const o = fresh(); give(o, 'clots'); o.player.vit = 0; const oe = o.enemies[0]; oe.hp = oe.maxHp = 99; oe.guard = 0;
  const said = /\[×(\d+)\]/.exec(C.describeCard(data, C.cardOf(o, o.hand[0]), o))[1]; C.playCard(o, 0, 0);
  check('the hit count shown on Clots includes the Hurt from its own Overspend', Number(said) === 2 && oe.hp === 99 - 8);
  check('a status that keeps a missing status is reported', validate({ ...data, statuses: data.statuses.map((x) => (x.id === 'haemophilia' ? { ...x, protects: 'nope' } : x)) }).length === 1);
  check('a status that gives a missing status is reported', validate({ ...data, statuses: data.statuses.map((x) => (x.id === 'haemophilia_patch' ? { ...x, gives: 'nope' } : x)) }).length === 1);
}

{
  // Callus: 4 Guard, plus 2 for each Hurt, and it does not use Hurt up.
  const s = fresh(); give(s, 'callus', 'callus', 'callus'); s.player.vit = 9;
  check('Callus reads as Miguel worded it', C.describeCard(data, C.cardOf(s, s.hand[0])) === 'Gain [4] {Guard}. Gain [2] additional {Guard} for each {Hurt}.');
  C.playCard(s, 0);
  check('Callus with no Hurt gives 4 Guard', s.player.guard === 4);
  s.player.guard = 0; s.player.statuses.hurt = 3;
  check('in a fight Callus shows its exact total', C.describeCard(data, C.cardOf(s, s.hand[0]), s).includes('([10] now)'));
  C.playCard(s, 0);
  check('Callus with 3 Hurt gives 10 Guard and keeps the Hurt', s.player.guard === 10 && s.player.statuses.hurt === 3);
  s.player.guard = 0; s.player.vit = 0;
  const said = Number(/\(\[(\d+)\] now\)/.exec(C.describeCard(data, C.cardOf(s, s.hand[0]), s))[1]); C.playCard(s, 0);
  check('paid by Overspend, the shown total counts the Hurt from the toll', said === 12 && s.player.guard === 12 && s.player.statuses.hurt === 4);
}

{
  // Relapse: regain all Hurt spent this fight, deal that much damage, then vanish.
  const s = fresh(); const e = s.enemies[0]; s.enemies.forEach((x) => { x.hp = x.maxHp = 999; x.guard = 0; }); s.player.hp = s.player.maxHp = 999;
  const P = s.player.statuses; s.draw = []; s.discard = []; s.player.vit = 99;
  check('Relapse reads as Miguel worded it', C.describeCard(data, data.cards.find((c) => c.id === 'relapse')) === 'Regain all {Hurt} spent this fight and deal the same amount of damage. {Vanish}.');
  give(s, 'relapse'); let hp = e.hp; C.playCard(s, 0, 0);
  check('with nothing spent, Relapse does nothing and still vanishes', hp === e.hp && !P.hurt && s.vanish.length === 1 && s.discard.length === 0);
  P.hurt = 3; give(s, 'clots'); C.playCard(s, 0, 0);
  P.hurt = 2; give(s, 'callus', 'clots'); C.playCard(s, 0); C.playCard(s, 0, 0);
  check('Hurt removed by Clots counts as spent; Callus spends none', C.spentOf(s.player, 'hurt') === 5 && !P.hurt);
  P.haemophilia = 1; P.hurt = 4; give(s, 'clots'); C.playCard(s, 0, 0);
  check('Hurt kept by Haemophilia is not spent', C.spentOf(s.player, 'hurt') === 5 && P.hurt === 4);
  give(s, 'relapse'); e.statuses.exposed = 1;
  const text = C.describeCard(data, C.cardOf(s, s.hand[0]), s, e), shown = Number(/damage \(\[(\d+)\]\)/.exec(text)[1]);
  hp = e.hp; C.playCard(s, 0, 0);
  check('Relapse gives back the 5 spent Hurt on top of what is held', P.hurt === 9);
  check('and deals that much damage, as previewed on the enemy (5, raised by Exposed)', hp - e.hp === 7 && shown === 7);
  check('regaining Hurt does not erase the spent tally', C.spentOf(s.player, 'hurt') === 5);
  check('a new fight starts with nothing spent', C.spentOf(fresh().player, 'hurt') === 0);
}

{
  const s = fresh(); give(s, 'pin_prick'); const hp = s.player.hp; C.playCard(s, 0);
  check('Pin Prick gives 1 Hurt for 1 Vit and costs no health', s.player.statuses.hurt === 1 && s.player.hp === hp && s.player.vit === data.rules.vitPerTurn - 1
    && C.describeCard(data, data.cards.find((c) => c.id === 'pin_prick')) === 'Gain [1] {Hurt}.');
}

// ---- automated fights: a simple player that never overspends vs one that overspends freely ----
function playFight(seed, enc, overspends) {
  const s = fresh(seed, enc);
  let guard = 0;
  while (s.phase === 'player' || s.phase === 'enemy') {
    if (++guard > 5000) throw new Error('fight did not end');
    if (s.phase === 'enemy') { C.enemyStep(s); continue; }
    const incoming = s.enemies.filter((e) => e.hp > 0).reduce((n, e) => {
      const v = C.intentView(s, e); return n + (v.kind === 'attack' ? v.value.split('×').reduce((a, b) => a * b, 1) : 0); }, 0);
    let best = -1, bestScore = 0;
    s.hand.forEach((inst, i) => {
      if (!C.canPlay(s, i)) return;
      const c = C.cardOf(s, inst), toll = C.overspendToll(s, c);
      if (toll > 0 && (!overspends || s.player.hp - toll < 20)) return;
      let score = c.type === 'guard' ? (incoming > s.player.guard ? 8 : 1) : c.type === 'attack' ? 5 + c.cost : 6;
      score -= toll;
      if (score > bestScore) { bestScore = score; best = i; }
    });
    if (best < 0) { C.endTurn(s); continue; }
    const targets = C.validTargets(s, best);
    const t = targets[0] === null ? null : targets.reduce((a, b) => (s.enemies[a].hp <= s.enemies[b].hp ? a : b));
    C.playCard(s, best, t);
  }
  return { won: s.phase === 'won', hp: s.player.hp, turns: s.turn };
}
console.log('\nAutomated fights (200 seeds each):');
for (const enc of data.encounters) for (const over of [false, true]) {
  const runs = Array.from({ length: 200 }, (_, i) => playFight(i + 1, enc.id, over));
  const wins = runs.filter((r) => r.won);
  const avg = (xs, f) => (xs.reduce((a, x) => a + f(x), 0) / Math.max(1, xs.length)).toFixed(1);
  console.log(`  ${enc.name.padEnd(20)} ${over ? 'overspends   ' : 'never over   '} win ${(100 * wins.length / runs.length).toFixed(0).padStart(3)}%   health left ${avg(wins, (r) => r.hp).padStart(5)}   turns ${avg(runs, (r) => r.turns)}`);
}
console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
