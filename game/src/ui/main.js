// Combat screen. Draws whatever the rules engine says and sends the player's actions to it.
// No rules live here: if a number is on screen, it came from src/engine/combat.js.
import * as C from '../engine/combat.js';
import { FILES, applyEdits } from '../engine/content.js';
import * as store from './storage.js';
import * as editor from './editor.js';

const $ = (q) => document.querySelector(q);
const stage = $('#stage');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let data, shipped, canSave = true, s, sel = null, busy = false;
let fightId = null;    // the fight being played; the Workshop's Playtest button sets it
let deckId = null;     // the test deck being played (Workshop, Decks tab); null means the character's starting deck
let shown = null;      // while an enemy acts: the player's health and Guard as currently displayed, stepped hit by hit
let shownEn = null;    // while the player's repeated hits play out: each enemy's health and Guard as currently displayed
let acting = -1;       // index of the enemy whose move is being played out
let actingIntent = null; // that enemy's intent as it was shown, kept on screen until every hit has landed
const params = new URLSearchParams(location.search);

async function boot() {
  const loaded = await Promise.all(FILES.map((n) => fetch(`data/${n}.json`).then((r) => r.json())));
  shipped = Object.fromEntries(FILES.map((n, i) => [n, loaded[i]]));
  // Workshop edits are laid over the shipped content. The shipped files themselves never change here.
  await store.init();
  const { edits, ok } = await store.loadEdits();
  canSave = ok;
  try { data = applyEdits(shipped, edits); } catch { data = applyEdits(shipped, {}); canSave = false; }
  fightId = params.get('encounter');
  deckId = params.get('deck');
  if (!newFight()) { data = applyEdits(shipped, {}); newFight(); } // edits that cannot run: fall back to the originals
  if (params.has('workshop')) openWorkshop();
}

function newFight() {
  const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
  if (!data.encounters.some((f) => f.id === fightId)) fightId = data.encounters[0].id;
  try {
    const deck = data.decks.find((d) => d.id === deckId);
    if (!deck) deckId = null;
    s = C.createCombat(data, { characterId: deck ? deck.character : data.characters[0].id, encounterId: fightId, seed, deck: deck ? deck.cards : null });
    $('#deckname').textContent = deck ? `Test deck: ${deck.name}` : ''; // typed in the Workshop, so never as markup
  } catch (err) { console.error(err); return false; }
  s.events.length = 0;
  sel = null; busy = false;
  $('#bg').style.backgroundImage = `url(${s.encounter.background})`;
  $('#over').className = 'over-screen';
  render();
  return true;
}

function openWorkshop() {
  if (busy || editor.isOpen()) return;
  hidePile(); sel = null; setAim(null);
  editor.open({
    data, shipped, canSave,
    cardPreview: (card) => cardHTML(card, { cls: 'inview', plain: true }), // base numbers, not the current fight's
    close: (fight, deck) => { if (fight) { fightId = fight; deckId = deck || null; } newFight(); }, // content may have changed, so always start a fresh fight
  });
}

// ---------- drawing ----------
const ICON = { attack: 'art/icon-attack.webp', guard: 'art/icon-guard.webp', buff: 'art/icon-buff.webp', debuff: 'art/icon-debuff.webp' };
const enemyX = (i, n) => (n === 1 ? 1040 : n === 2 ? [860, 1140][i] : 760 + i * (560 / (n - 1)));

function ecg(n) { // one heartbeat spike per Vit; flat line at zero
  let d = 'M0 34', x = 8;
  const step = 150 / Math.max(n, 3);
  for (let i = 0; i < n; i++) {
    d += ` H${x + step * 0.3} l4 -5 l4 5 l5 0 l4 9 l6 -36 l6 40 l4 -13 l6 0 l5 -7 l6 7`;
    x += step;
  }
  return d + ' H190';
}

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const markup = (text) => esc(text).replace(/\[([^\]|]+)(?:\|\w+)?\]/g, '<span class="num">$1</span>').replace(/\{(\w+)\}/g, '<span class="kw">$1</span>');
const unbrace = (text) => String(text ?? '').replace(/[{}]/g, ''); // explanations may mark keywords in {braces}
// The picture for a status that comes from a Patch: the Patch card that applies it, or the one whose lasting effect hands it out.
function patchArt(id) {
  const applies = (c, sid) => c.type === 'patch' && c.art && c.effects.some((e) => e.do === 'status' && e.status === sid);
  const giver = data.statuses.find((d) => d.kind === 'periodic_status' && d.gives === id);
  const card = data.cards.find((c) => applies(c, id)) || (giver && data.cards.find((c) => applies(c, giver.id)));
  return card ? card.art : '';
}
const playerHacks = () => s.hacks.map((id) => data.hacks.find((h) => h.id === id)).filter(Boolean);

// The Hacks the player holds, as a row of painted icons under the top bar. A Hack that counts something
// (the Ward's Hurt) shows the number on its icon; name and rules text are in the hover tooltip.
function hackTray(p) {
  return playerHacks().map((h) => {
    const n = h.counter ? p.statuses[h.counter] || 0 : null;
    // Beside a counting Hack: what guards its status from being removed (Haemophilia), with the uses left.
    const guards = !h.counter ? '' : data.statuses.filter((d) => d.kind === 'keep_status' && d.protects === h.counter && p.statuses[d.id]).map((d) => {
      const left = d.per === 'consume' ? p.statuses[d.id] : C.keepsLeft(s.player, d.id), art = patchArt(d.id);
      const what = data.statuses.find((x) => x.id === h.counter).name;
      return `<span class="keep ${left ? '' : 'zero'}" style="${art ? `background-image:url(${esc(art)})` : ''}"><b class="mono">${left}</b>
        <span class="tipbox"><h5>${esc(d.name)}</h5><p>${left ? `${esc(what)} will be kept the next ${left === 1 ? 'time' : `${left} times`} it would be removed.` : `Used up. Comes back ${d.per === 'gain' ? `after you lose all ${esc(what)} and gain it again` : d.per === 'turn' ? 'next turn' : 'next fight'}.`}</p></span></span>`;
    }).join('');
    return `<div class="hackslot">${hackOne(h, n)}${guards}</div>`;
  }).join('');
}
function hackOne(h, n) {
  {
    return `<div class="hack ${n === 0 ? 'zero' : ''}" data-id="${esc(h.id)}">${h.art ? `<img src="${esc(h.art)}" alt="" draggable="false">` : `<i>${esc(h.name.slice(0, 1))}</i>`}
      ${n === null ? '' : `<b class="mono">${n}</b>`}
      <div class="tipbox"><h5>${esc(h.name)}</h5><p>${markup(C.describeHack(data, h))}</p>${h.counter ? `<p class="sub">Spent this fight: <b class="mono">${C.spentOf(s.player, h.counter)}</b></p>` : ''}</div></div>`;
  }
}

function statusBadges(unit, isPlayer = false) {
  // A status already counted on one of the player's Hack icons is not repeated as a badge.
  const counted = isPlayer ? playerHacks().map((h) => h.counter).filter(Boolean) : [];
  const onHack = [...counted, ...data.statuses.filter((d) => d.kind === 'keep_status' && counted.includes(d.protects)).map((d) => d.id)];
  const items = Object.entries(unit.statuses).filter(([id]) => !onHack.includes(id)).map(([id, n]) => {
    const d = data.statuses.find((x) => x.id === id);
    // A status left by a Patch shows as a small round icon with the Patch's picture and its stacks.
    // One that acts every few turns shows the turns left until it next acts instead of its stacks.
    const art = patchArt(id), text = C.statusText(data, d);
    if (art) {
      const wait = d.kind === 'periodic_status' && isPlayer ? C.turnsUntil(s, s.player, id) : null;
      return `<span class="pt ${wait === null ? '' : 'clock'}" style="background-image:url(${esc(art)})"><b class="mono">${wait === null ? n : wait}</b><span class="tipbox"><h5>${esc(d.name)}</h5><p>${markup(text)}${wait === null ? '' : ` Next in ${wait} ${wait === 1 ? 'turn' : 'turns'}.`}</p></span></span>`;
    }
    return `<span class="st ${d.good ? 'good' : ''}" title="${esc(d.name)}: ${esc(unbrace(text))}">${esc(d.name)} ${n}</span>`;
  });
  return items.length ? `<div class="sts">${items.join('')}</div>` : '';
}

function figure(art, height) {
  return `<div class="fig" style="height:${height}px"><div class="refl"><img src="${art}" alt=""></div><img src="${art}" alt="" draggable="false"></div><div class="shadow"></div>`;
}
const hpBar = (u) => `<div class="hp ${u.guard ? 'guarded' : ''}"><i style="width:${(100 * u.hp) / u.maxHp}%"></i><span>${u.hp} / ${u.maxHp}</span></div>`;
const guardBadge = (u, cls = '') => (u.guard ? `<span class="gd ${cls}"><img src="art/icon-guard.webp" alt="Guard">${u.guard}</span>` : '');

function cardText(card, plain = false, target = null) {
  const used = [];
  const html = C.describeCard(data, card, plain ? null : s, target)
    .replace(/\[([^\]|]+)(?:\|(\w+))?\]/g, (_, n, dir) => `<span class="num ${dir || ''}">${n}</span>`)
    .replace(/\{(\w+)\}/g, (_, k) => { if (!used.includes(k)) used.push(k); return `<span class="kw">${k}</span>`; });
  if (card.type === 'patch') used.unshift('Patch'); // every Patch explains what a Patch is
  const tips = used.length
    ? `<div class="tips">${used.map((k) => `<div class="tipbox"><h5>${k}</h5><p>${esc(unbrace(C.keywordText(data, k)))}</p></div>`).join('')}</div>` : '';
  return { html, tips };
}

function cardHTML(c, { i = '', toll = false, cls = '', style = '', plain = false } = {}) {
  const cost = toll ? C.overspendToll(s, c) : 0, t = cardText(c, plain);
  return `<div class="card ${c.type} ${cost ? 'over' : ''} ${cls}" data-i="${i}" style="${style}">
      <div class="art" style="background-image:url(${c.art})"></div>
      <div class="cost">${c.cost}</div><div class="toll"><img src="art/icon-health.webp" alt="health">−${cost}</div>
      <div class="body"><div class="type">${c.type === 'patch' ? 'Patch' : `Mod · ${c.type}`}</div><h3>${c.name}</h3><p class="${t.html.replace(/<[^>]+>/g, '').length > 52 ? 'long' : ''}">${t.html}</p></div>${t.tips}</div>`;
}

// Pile viewer. The draw pile is shown sorted by name, never in draw order, so it gives nothing away.
function showPile(which) {
  const list = which === 'draw' ? s.draw : which === 'vanish' ? s.vanish : s.discard;
  const cards = list.map((inst) => C.cardOf(s, inst));
  if (which === 'draw') cards.sort((a, b) => a.name.localeCompare(b.name));
  else cards.reverse(); // most recently discarded first
  $('#viewer').className = `viewer show ${which}`;
  $('#viewtitle').textContent = `${which === 'draw' ? 'Draw pile' : which === 'vanish' ? 'Vanish pile' : 'Discard pile'} · ${cards.length}`;
  $('#viewgrid').innerHTML = cards.length ? cards.map((c) => cardHTML(c, { cls: 'inview' })).join('') : '<p class="empty">Empty</p>';
}
function hidePile() { $('#viewer').className = 'viewer'; }
const viewerOpen = () => $('#viewer').classList.contains('show');

function pile(el, n, discard) {
  const layers = Math.min(6, Math.max(n ? 1 : 0, Math.ceil(n / 2)));
  const tilt = [-4, 3, -2, 5, -3, 2];
  let h = '';
  for (let k = 0; k < layers; k++) h += `<i style="transform:translate(${(discard ? 1 : -1) * k * 1.5}px,${-k * 2.5}px)${discard ? ` rotate(${tilt[k]}deg)` : ''}"></i>`;
  el.innerHTML = h + `<span class="n">${n}</span>`;
  el.title = `${el.id === 'vanishpile' ? 'Vanish pile (gone until the next fight)' : discard ? 'Discard pile' : 'Draw pile'}: ${n}`;
}

function render() {
  previewed = null; // the hand is redrawn below, so any preview text goes with it
  const p = shown ? { ...s.player, ...shown } : s.player, rate = data.rules.overspend.healthPerVit;
  $('#vit').innerHTML = `${p.vit}<small>/${data.rules.vitPerTurn}</small>`;
  $('#mon').className = 'mon' + (p.vit <= 0 ? ' over' : p.vit === 1 ? ' v1' : p.vit === 2 ? ' v2' : '');
  const d = ecg(p.vit); $('#trace').setAttribute('d', d); $('#ghost').setAttribute('d', d);
  $('#tollnum').textContent = `−${rate}`;
  $('#tollrate').title = `Overspending: each Vit you spend beyond your balance costs ${rate} health`;
  $('#tollrate').style.display = data.rules.overspend.enabled ? '' : 'none';
  $('#tophp').textContent = `${p.hp}/${p.maxHp}`;
  $('#hacks').innerHTML = hackTray(p);

  const ward = $('#ward');
  ward.title = p.name;
  ward.innerHTML = `${figure(p.art, p.height)}<div class="plate">${hpBar(p)}${guardBadge(p)}${statusBadges(p, true)}</div>`;

  const n = s.enemies.length;
  $('#enemies').innerHTML = s.enemies.map((en, i) => {
    const e = shownEn ? { ...en, ...shownEn[i] } : en;
    const iv = i === acting ? actingIntent : e.hp > 0 ? C.intentView(s, e) : null;
    const intent = iv ? `<div class="intent k-${iv.kind} ${iv.kind === 'attack' ? '' : 'buff'}"><img src="${ICON[iv.kind] || ICON.attack}" alt="${iv.kind}"><b>${iv.value}</b><span class="tip">${iv.text}</span></div>` : '';
    return `<div class="fighter enemy ${e.hp <= 0 ? 'dead' : ''}" data-i="${i}" style="left:${enemyX(i, n)}px">
      ${intent}${figure(e.def.art, e.def.height)}
      <div class="plate">${hpBar(e)}${guardBadge(e)}${statusBadges(e)}</div><div class="ename"></div></div>`;
  }).join('');
  document.querySelectorAll('#enemies .ename').forEach((el, i) => { el.textContent = s.enemies[i].name; }); // names can be typed in the Workshop, so never as markup

  const h = s.hand.length, mid = (h - 1) / 2;
  $('#hand').innerHTML = s.hand.map((inst, i) => {
    const off = i - mid;
    return cardHTML(C.cardOf(s, inst), { i, toll: true, cls: `${sel === i ? 'sel' : ''} ${off > 0 ? 'flip' : ''} ${C.canPlay(s, i) ? '' : 'locked'}`, style: `--r:${off * 4}deg;--y:${off * off * 5}px` });
  }).join('');

  pile($('#drawpile'), s.draw.length, false);
  pile($('#discardpile'), s.discard.length, true);
  pile($('#vanishpile'), s.vanish.length, true);
  $('#vanishpile').style.display = s.vanish.length ? '' : 'none'; // only there once something has vanished
  $('#end').disabled = busy || s.phase !== 'player';

  costFor = sel; showCost(); // the hand was redrawn: keep the health preview only for a picked Mod

  if (!shown && !shownEn && (s.phase === 'won' || s.phase === 'lost')) {
    $('#overtitle').textContent = s.phase === 'won' ? 'Fight won' : 'You died';
    $('#over').className = `over-screen show ${s.phase}`;
  }
}

// ---------- feedback: floating numbers and hit shakes, driven by the engine's event list ----------
function unitEl(w) { return w === 'player' ? $('#ward') : document.querySelector(`.enemy[data-i="${w}"]`); }
function float(w, txt, cls = '') {
  const el = unitEl(w); if (!el) return;
  const k = stage.getBoundingClientRect().width / 1600, r = el.getBoundingClientRect(), sr = stage.getBoundingClientRect();
  const f = document.createElement('div');
  f.className = `float ${cls}`; f.textContent = txt;
  f.style.left = `${(r.left - sr.left + r.width / 2) / k - 20 + (Math.random() * 30 - 15)}px`;
  f.style.top = `${(r.top - sr.top) / k + 40}px`;
  if (w !== 'player' && !cls) f.style.color = '#fff';
  stage.appendChild(f); setTimeout(() => f.remove(), 900);
}
function showEvents() {
  for (const ev of s.events.splice(0)) {
    if (ev.t === 'damage') {
      if (ev.amount > 0) { float(ev.who, `−${ev.amount}`); const el = unitEl(ev.who); if (el) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); } }
      else if (ev.blocked > 0) float(ev.who, 'blocked', 'block');
    } else if (ev.t === 'lose') float(ev.who, `−${ev.amount}`);
    else if (ev.t === 'kept') float(ev.who, 'kept', 'block');
    else if (ev.t === 'hack') { const el = document.querySelector(`.hack[data-id="${ev.hack}"]`); if (el) { el.classList.remove('fire'); void el.offsetWidth; el.classList.add('fire'); } }
  }
}
function after() { render(); showEvents(); }

// ---------- actions ----------
async function play(i, target) {
  if (busy) return;
  const before = s.enemies.map((e) => ({ hp: e.hp, guard: e.guard }));
  const ok = C.playCard(s, i, target);
  sel = null; setAim(null);
  if (!ok) { render(); return; }
  // A Mod that hits more than once (several hits, or a repeat such as Clots) is played out hit by hit:
  // the engine has already resolved it, and its events are replayed one hit at a time.
  const events = s.events.splice(0), parts = [[]];
  for (const ev of events) { if (ev.t === 'hit' && ev.by === 'player') parts.push([]); else parts[parts.length - 1].push(ev); }
  if (parts.length <= 2) { s.events.push(...events); after(); return; }
  busy = true; shownEn = before;
  const ward = $('#ward');
  s.events.push(...parts[0]); after(); // what happens before the first hit, such as an Overspend toll
  for (const part of parts.slice(1)) {
    ward.classList.add('lunge-r'); await sleep(150);
    for (const ev of part) if (ev.t === 'damage' && ev.who !== 'player') { shownEn[ev.who].hp -= ev.amount; shownEn[ev.who].guard -= ev.blocked; }
    s.events.push(...part); after();
    ward.classList.remove('lunge-r'); await sleep(230);
  }
  shownEn = null; busy = false; render();
}

async function endTurn() {
  if (busy || s.phase !== 'player') return;
  busy = true; sel = null; setAim(null);
  C.endTurn(s); after();
  while (s.phase === 'enemy') {
    await sleep(400);
    const i = s.enemyQueue[0];
    // The engine resolves the whole move at once; we replay its events one hit at a time.
    shown = { hp: s.player.hp, guard: s.player.guard };
    acting = i;
    actingIntent = s.enemies[i] && s.enemies[i].hp > 0 ? C.intentView(s, s.enemies[i]) : null;
    C.enemyStep(s);
    const events = s.events.splice(0);
    const hits = events.filter((ev) => ev.who === 'player' && (ev.t === 'damage' || ev.t === 'lose'));
    if (hits.length === 0) { render(); await sleep(250); }
    for (const ev of hits) {
      const el = unitEl(i);
      if (el && ev.t === 'damage') { el.classList.add('lunge-l'); await sleep(170); }
      shown.hp -= ev.amount;
      if (ev.t === 'damage') shown.guard -= ev.blocked;
      render();
      s.events.push(ev); showEvents();
      await sleep(hits.length > 1 ? 380 : 120);
    }
    shown = null; acting = -1; actingIntent = null;
    render();
  }
  await sleep(250);
  busy = false; render();
}

// ---------- damage preview: while a Mod is held over an enemy, its text shows what that enemy would really take ----------
let previewed = null; // { el, i, target } of the card whose text currently shows a preview
function preview(el, i, target) {
  if (previewed && (previewed.el !== el || previewed.target !== target)) {
    const old = previewed; previewed = null;
    if (old.el.isConnected && s.hand[old.i]) old.el.querySelector('.body p').innerHTML = cardText(C.cardOf(s, s.hand[old.i])).html;
  }
  if (!el || target === null || previewed) return;
  el.querySelector('.body p').innerHTML = cardText(C.cardOf(s, s.hand[i]), false, s.enemies[target]).html;
  previewed = { el, i, target };
}
// The enemy a held Mod's numbers should be worked out against, or null for none.
function previewTarget(c, x, y) {
  const el = document.elementFromPoint(x, y), en = el && el.closest('.enemy');
  const i = en ? +en.dataset.i : -1;
  if (i >= 0 && s.enemies[i].hp > 0 && aimOf(c) !== 'self') return i;
  return null;
}

// ---------- health preview: the Ward's health bar shows what the Mod in hand would cost (Overspend toll and the like) ----------
let costFor = null; // hand index of the Mod being considered: dragged, picked, or under the pointer
function showCost() {
  document.querySelectorAll('#ward .loss, #ward .hpcost').forEach((e) => e.remove());
  if (costFor === null || !s.hand[costFor] || s.phase !== 'player' || busy) return;
  const n = C.healthCost(s, C.cardOf(s, s.hand[costFor])), p = s.player;
  if (n <= 0) return;
  const bar = document.querySelector('#ward .hp');
  bar.insertAdjacentHTML('beforeend', `<u class="loss" style="left:${(100 * (p.hp - n)) / p.maxHp}%;width:${(100 * n) / p.maxHp}%"></u>`);
  bar.insertAdjacentHTML('beforebegin', `<div class="hpcost ${n >= p.hp ? 'fatal' : ''}" title="Playing this Mod will cost you ${n} health"><img src="art/icon-health.webp" alt="health">−${n}</div>`);
}
function setCost(i) { if (i !== costFor) { costFor = i; showCost(); } }

// ---------- input: click a Mod then a target, or drag a Mod onto a target ----------
const aimOf = (c) => (!c ? '' : c.target === 'enemy' ? 'enemy' : c.target === 'all_enemies' ? 'all' : 'self');
function setAim(c) { stage.dataset.aim = aimOf(c); stage.classList.remove('hot'); if (!c) preview(null, 0, null); }
// The playable area: the scene between the top bar and the hand (stage coordinates).
function inPlayArea(x, y) {
  const r = stage.getBoundingClientRect(), k = r.width / 1600, sx = (x - r.left) / k, sy = (y - r.top) / k;
  return sx >= 0 && sx <= 1600 && sy >= 54 && sy <= 620;
}
function hitTest(c, x, y, dragging = false) {
  const el = document.elementFromPoint(x, y); if (!el) return { ok: false };
  const en = el.closest('.enemy'), me = el.closest('#ward'), aim = aimOf(c);
  if (aim === 'enemy') return en && s.enemies[+en.dataset.i].hp > 0 ? { ok: true, target: +en.dataset.i, el: en } : { ok: false };
  // Mods with no single target (self Mods and hit-everyone Mods) can be dropped anywhere in the playable area,
  // or clicked onto any fighter.
  return en || me || (dragging && inPlayArea(x, y)) ? { ok: true } : { ok: false };
}
let drag = null;
document.addEventListener('pointerdown', (ev) => {
  const card = ev.target.closest('.card');
  if (!card || busy || s.phase !== 'player' || viewerOpen() || editor.isOpen()) return;
  drag = { el: card, i: +card.dataset.i, x: ev.clientX, y: ev.clientY, moved: false };
});
document.addEventListener('pointermove', (ev) => {
  if (!drag) { // a Mod picked by click: preview against whichever enemy the pointer is over
    const over = ev.target.closest && ev.target.closest('#hand .card');
    setCost(sel !== null ? sel : over && !viewerOpen() && !editor.isOpen() ? +over.dataset.i : null);
    if (sel !== null && !busy && s.phase === 'player' && s.hand[sel]) {
      preview(document.querySelector(`#hand .card[data-i="${sel}"]`), sel, previewTarget(C.cardOf(s, s.hand[sel]), ev.clientX, ev.clientY));
    }
    return;
  }
  const k = stage.getBoundingClientRect().width / 1600, dx = (ev.clientX - drag.x) / k, dy = (ev.clientY - drag.y) / k;
  if (!drag.moved && Math.hypot(dx, dy) < 8) return;
  const c = C.cardOf(s, s.hand[drag.i]);
  if (!drag.moved) {
    if (!C.canPlay(s, drag.i)) { drag = null; return; }
    drag.moved = true; sel = null; drag.el.classList.remove('sel'); drag.el.classList.add('drag'); setAim(c); setCost(drag.i);
  }
  drag.el.style.transform = `translate(${dx}px,${dy - 30}px) scale(.82)`;
  const h = hitTest(c, ev.clientX, ev.clientY, true);
  document.querySelectorAll('.enemy.hot').forEach((e) => e.classList.remove('hot'));
  stage.classList.toggle('hot', h.ok && aimOf(c) !== 'enemy');
  if (h.ok && h.el) h.el.classList.add('hot');
  preview(drag.el, drag.i, previewTarget(c, ev.clientX, ev.clientY));
});
document.addEventListener('pointerup', (ev) => {
  if (drag && drag.moved) {
    const c = C.cardOf(s, s.hand[drag.i]), h = hitTest(c, ev.clientX, ev.clientY, true), i = drag.i; drag = null;
    setAim(null);
    if (h.ok) play(i, h.target ?? null); else render();
    return;
  }
  const wasCard = drag; drag = null;
  if (editor.isOpen()) return;
  if (ev.target.closest('#openworkshop')) { openWorkshop(); return; }
  if (viewerOpen()) { if (!ev.target.closest('.card')) hidePile(); return; }
  const pileEl = ev.target.closest('.pile');
  if (pileEl) { sel = null; setAim(null); render(); showPile(pileEl.id === 'drawpile' ? 'draw' : pileEl.id === 'vanishpile' ? 'vanish' : 'discard'); return; }
  if (ev.target.id === 'again') { newFight(); return; }
  if (ev.target.id === 'end') { endTurn(); return; }
  if (busy || s.phase !== 'player') return;
  const card = ev.target.closest('.card'), en = ev.target.closest('.enemy'), me = ev.target.closest('#ward');
  const c = sel !== null ? C.cardOf(s, s.hand[sel]) : null;
  if (card && wasCard) {
    const i = +card.dataset.i;
    if (!C.canPlay(s, i)) return;
    if (sel === i) { if (aimOf(c) !== 'enemy') play(i, null); else { sel = null; setAim(null); render(); } }
    else { sel = i; setAim(C.cardOf(s, s.hand[i])); render(); }
  } else if (c && (en || me)) {
    const h = hitTest(c, ev.clientX, ev.clientY); if (h.ok) play(sel, h.target ?? null);
  } else if (c) { sel = null; setAim(null); render(); }
});
document.addEventListener('pointercancel', () => { if (drag) { drag = null; setAim(null); render(); } });
document.addEventListener('keydown', (ev) => {
  if (editor.isOpen() || ev.target.closest('input,textarea,select')) return;
  if (ev.key === 'Escape') hidePile();
  else if (ev.key === 'w' || ev.key === 'W') openWorkshop();
  else if ((ev.key === 'e' || ev.key === 'E') && !viewerOpen()) endTurn();
});

function fit() { const k = Math.min(innerWidth / 1600, innerHeight / 900); stage.style.transform = `translate(-50%,-50%) scale(${k})`; }
addEventListener('resize', fit); fit();

// test hook so automated browser checks can drive the game
window.__game = { get state() { return s; }, get data() { return data; }, C, play, endTurn, render, showPile, hidePile, openWorkshop };
boot();
