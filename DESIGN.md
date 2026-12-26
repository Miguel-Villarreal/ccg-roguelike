# DESIGN.md — Deckbuilding Roguelike (working title: none yet)

> Living design doc. Every thread reads this first and updates it whenever its work lands.
> Home: the root of the GitHub repo `Miguel-Villarreal/ccg-roguelike`. This file is the source of truth.

Last updated: 2026-12-26

## 1. What this is

An original single-player deckbuilding roguelike in the tradition of Slay the Spire, Monster Train, Roguebook and Wildfrost. The genre is the inspiration; no names, art, cards, enemies or content are copied from any existing game.

Owner: Miguel. He is technical but not a coder, so he changes content through the tweaking toolset, never through code.

## 2. Design

Status key: **Decided** (Miguel confirmed), **Proposed** (awaiting Miguel), **Open** (not yet discussed).

### 2.1 Core combat — Decided
- One hero against one to three enemies, turn based.
- **Energy** pays for cards. Card cost is the main balance lever, and passive items can raise energy or apply energy debuffs.
- **Overspend (working name):** the player may spend more energy than they have in a turn, paying health for the excess. The size and traits of the health penalty are data, editable in the tweaking toolset (not hard-coded).
- **Full determinism at the moment of decision.** No hit chances and no hidden or ranged damage numbers. The player can always see exactly what their next card will do and exactly what each enemy's next action will do (enemy intent is always shown with exact values).
- Randomness is allowed only in *which* action an enemy picks for upcoming turns (seeded pattern, e.g. small attack, then debuff, then heal). Once an action is set and shown, it is fixed.

### 2.2 Run structure — Decided
- Branching map with fights, elites, rest stops, events, a shop and a boss.
- Card rewards after fights, plus passive items, called **Hacks** (the "relic" equivalent; name set by Miguel, 2026-12-26). See 2.8.
- First playable version: one act, roughly 20 to 30 minutes per run.

### 2.3 Starting content — Decided (quantities)
- 1 playable character (a straightforward archetype that teaches the core systems)
- About 25 cards
- 6 regular enemies, 2 elites, 1 boss
- 8 passive items (Hacks)
- 6 status effects

### 2.4 Setting and world — Decided (Miguel, 2026-12-17)
A dystopian future city-state.
- **The file.** Every person's profile (name, age, gender, preferences, actions and above all wealth) sits in a government file that the ruling monarch and his cadre can open at any time.
- **The implant.** There is no cash and there are no cards. All spending happens through a phone-sized screen implanted in the left inner arm, just below the wrist. Government ID and account status update in real time.
- **Vit.** The world's currency, and the game's energy. The government refills every citizen's account with a universal basic income, tiered by social class (higher classes receive more).
- **Overspending.** Citizens may spend past their balance at the cost of life force (health). That life force flows into a government "pool" which the ruling group distributes at will. This is the fiction for the Overspend mechanic.
- **Three zones, one per act:**
  1. **The Ick** — informal name for the dilapidated slums at the bottom of the city. Rats, gangs, prostitution, Dickensian orphans prowling the streets. Dingy light; the skyscrapers above devour the sun. Mood reference only: the undercity feel of a stacked city.
  2. **Functionary's Haunt** — middle class, many in menial bureaucratic government jobs, living in cramped identical apartments. Some merchants and service arbitragers cater to their limited wants. A robust, corrupt police force patrols and hunts escapees from the Ick.
  3. **The Manifest's Court** — squeaky-clean wide streets, lush parks, marbled high-rises. Home of the Manifests, oligarchs and their many descendants (dozens of children equals status), who believe in their god-given right to rule. They are ruled by **The Lux**, a gilded, masked, enigmatic figure who oversees all government through technology and AI.
- **Protagonist (first playable character).** He has lived in the Ick all his life. One day he wakes with an unusually large amount of Vit in his profile and a note from a mysterious benefactor: "Ascend". The benefactor refills his Vit every turn (the fiction for per-turn energy). This lets him climb above his station: out of the Ick, then up through the other zones. Normally an Icker could never receive enough Vit to leave.
- **Cards are Mods.** The implant controls every citizen's actual movement and physical prowess; acting costs Vit. This is lore as well as mechanics: an Icker with little Vit cannot climb a long stair or open a heavy door, which physically binds people to their zone. Shady **Modders** hack implants and add super-human abilities, some unknown to and uncontrollable by the government, in exchange for Vit. At the start a lowly Modder gives The Ward basic Mods (cards); he wires Vit to the Modder each time he uses one (the fiction for card costs).
- **Gal.** A black-market currency that lubricates a parallel economy. Citizens buy menial things with it and can convert Vit to Gal and back, at a commission. In the game Gal is the run currency, kept separate from Vit so that energy and money never mix: enemies drop Gal after each fight; the post-fight reward is to buy one card with Gal or keep the Gal; shops for passive items take Gal.
- **The pool (lore).** The government keeps citizens weak and dependent: they are punished in health for overspending while being seduced by offers and products constantly. The pool is a discretionary fund the rulers use mostly to strengthen themselves by hurting the lower classes. Mechanical use of the pool (for example overspending strengthening a boss) is parked; revisit once the core game shows whether it fits.
- **Tone.** Bleak, with dark satire: a ruling class, people stuck in their station through debt and stunted mobility, an all-powerful government corrupt all the way down, a parallel economy.
- **Protagonist name.** No formal name. He is **The Ward**, chosen and subsidised by a mysterious individual to ascend.
- First playable version covers act 1, The Ick.

### 2.5 Art direction — Decided (direction), details open
Reference images are in `docs/references/`. They are mood and style references only; nothing in them is copied.
- **Card art** (`card-art-style.png`): painterly figures on near-black, lit by saturated neon rim light (magenta, violet, hot orange, acid green), with a slight colour-fringe glow. Subjects are deformed bodies and abominations. Mods must look **visceral, with bodily implications**: using Vit visibly does something to flesh. The lower part of each card stays clear for name and rules text.
- **Combat screen:** side view, hero on the left and enemies on the right, the genre-standard layout. Characters must visibly stand on the ground inside the scene, never float over an abstract backdrop (Miguel, 2026-12-17). So combat backgrounds are generated as side-on "stage" views with a wide flat empty ground across the bottom third, and characters get contact shadows and a faint reflection.
- **The Ick** (`ick-environment-mood.png`): dark and dingy undercity. Sickly green haze, towering silhouettes, pipes and ironwork, small lit windows, almost no sky.
- **UI style:** Decided baseline = the combat mockup (Miguel likes the UI and card design; grounded scene approved 2026-12-17). Bottom row, left to right: Vit readout, draw pile, hand, discard pile, End turn (layout under trial). Piles are drawn as physical stacks of cards with a count. Enemy intents are icons with the exact number beside them, floating above the enemy, with the full wording on hover; no text boxes. Icons must be painted in the same style as the rest of the art (generated, then cut out), never flat vector shapes, which Miguel found cartoony. Motion (float, glow pulse, shake, flashes) is added in code on top of painted images. **As little text as possible outside the cards** (Miguel, 2026-12-17): Vit is shown as a hospital-style pulse monitor: a small dark screen with a sweeping heartbeat line, one beat per Vit you have, and the number in the corner; its colour signals risk: normal teal at 3 or more, yellow at 2, orange at 1, red and flatlined at 0 (Miguel rejected an earlier painted orb); the draw pile sits centred between the monitor and the hand; the Overspend toll is shown as icons (a red pulse blip, arrow, heart, −3) under the monitor and as a heart with the cost on each card that would overspend; health and Gal in the top bar are icon plus number; names of fighters and all explanations live in hover tooltips. Fighters are kept modest in size (hero about a third of screen height) so the scene has room.
- **Playing a Mod (input):** two ways, both required. Click the Mod then click its target, or drag the Mod onto its target. Single-target attacks must go on an enemy. Mods with no single target (self Mods such as Guard, and hit-every-enemy Mods) work when dragged and let go anywhere in the playable area, the scene between the top bar and the hand (Miguel, 2026-12-26), or when clicked onto any fighter, friend or foe. Valid targets glow while a Mod is selected or dragged, and a drop anywhere else (back on the hand, or off an enemy for a single-target attack) returns the Mod to the hand.
- **Damage preview on Mods:** while a Mod is held over an enemy (dragged over it, or picked by click with the pointer over it), the damage number in the Mod's text changes to what that enemy would really be hit for, counting its statuses (for example Exposed). A number above the Mod's base value is green, below it red (this also colours numbers in the hand when the Ward has Brawn or Feeble). A hit-every-enemy Mod shows the number for the enemy it is over. Moving away restores the normal text. Guard is not subtracted: the number is the size of the hit, as on enemy intents.
- **Health cost preview on the Ward:** while a Mod that would cost health is under the pointer, picked or dragged, the Ward's health bar blinks the slice that would be lost and a heart badge with the amount (for example −6) sits above the bar. The amount is the Overspend toll plus any "lose health" effect of the Mod itself (`healthCost` in `combat.js`; a test checks it equals the health actually lost). The badge turns solid red if the cost would kill.
- **Multi-hit attacks play out hit by hit:** an enemy that attacks several times lunges once per hit, and health and Guard drop after each hit, not all at once. (The engine resolves the move in one go and the UI replays its events in order.) The enemy's intent icon stays on screen until its last hit has landed.
- **The Ward's repeated hits play out the same way (Miguel, 2026-12-26):** a Mod that hits more than once (several hits, or a repeat such as Clots) shows the Ward lunging once per hit, with the enemy's health dropping after each one. With 3 Hurt, Clots lunges 4 times. The engine marks each hit with a `{ t: 'hit', by }` event and `play()` in `main.js` replays them; single-hit Mods are unchanged.
- **Enemy names:** hidden by default; shown under the enemy's health bar on hover or while a Mod is dragged over it, never covered by the hand.
- **Guard display:** a fighter with Guard has a steel-blue health bar instead of red, and the Guard amount sits beside the bar with the painted shield icon: to the right of the bar for The Ward, to the left of the bar for enemies (so both face the middle of the screen).
- **Pile viewer:** clicking the draw pile or the discard pile opens an overlay showing the Mods in it. The draw pile is always shown sorted by name, never in draw order, so the player cannot learn what comes next. The discard pile shows most recent first. The viewer carries no explanatory notes, only the pile name and count.
- **Keywords on cards:** special terms (first one: Guard) are written in a distinct amber colour in card text. Hovering or selecting a card pops a small tooltip beside it that explains each keyword on that card. Every new keyword must get a tooltip entry; this will be a field in the tweaking toolset.
- **How art gets made:** Decided: AI-generated art from one fixed style recipe so everything matches, aiming to look attractive from the start (Miguel approved the first tests as good enough to start); all art gets a heavy polish pass at the end (Miguel may get Midjourney then).
- **Art pipeline (works as of 2026-12-17), via the Canva connector:** (1) `generate-image` with the style recipe; it returns only a small preview and a media id. (2) `create-design` with that media id as the only reference and a brief asking for the image alone, full bleed. (3) `export-design` as PNG, then download the URL (host `export-download.canva.com` is allowed in the environment). (4) Resize for the game: backgrounds 1920 wide JPG, card art about 1000 px JPG, characters cut out of the black background by brightness into WebP with transparency (script logic: alpha from the brightest channel, close holes, soften edge). Full-size originals of the first batch are in project files under `art-tests/full/`.
- **Prompt notes:** ask for "thick visible oil-paint brush strokes, no sparkles, no particles" or the result drifts to glowing confetti. Gore-heavy wording (torn skin, erupting bone) can trip Canva's safety filter; describe the shape instead ("a spur of pale bone growing along the wrist", "no blood").
- **Combat mockup:** `mockups/combat/index.html` (open the file in a browser; also shared with Miguel as a private page). Shows the side-view layout, enemy intents with exact numbers, the implant-style Vit readout, the hand, and the Overspend warning (red cost, health toll on the card). Names and numbers in it are placeholders, not decided content.
- **Style recipe (draft, used for the tests):** "Painterly digital illustration for a dark card game. [SUBJECT]. Near-black background. Lit only by saturated neon rim light in magenta, violet and hot orange with acid green accents. Loose expressive brush strokes, strong silhouette, slight chromatic aberration glow at the edges. Body horror, visceral, grim. No text, no border, no frame."

### 2.6 Still to decide
- **Complexity level** — Decided: approachable for the first version (attack, guard, four to six plainly worded status effects; Overspend is the one deep per-turn decision). Miguel wants more complexity eventually, after a simple version is running and played.
- Other combat details (block or defence model, hand size and draw, card upgrades, card removal, deck exhaust rules) — Open.
- Final name for Overspend, game title — Open.

### 2.7 How it differs from Slay the Spire (so far)
- Overspend: energy is a soft limit; health is a second resource you can burn for tempo.
- Strict perfect-information rule for all damage and effects.
- Energy and currency are the same thing in the fiction (Vit), and the setting is an original surveillance-state dystopia rather than fantasy.
- Every character has a base mechanic of their own, delivered as a starting Hack no one else can gain (the Ward's is Hurt, which rewards hurting yourself and ties into Overspend).
- (More to come from aesthetic and further system decisions.)

### 2.8 Hacks and character base mechanics — Decided (Miguel, 2026-12-26)
- **Hacks** are the game's passive items. A Hack is a list of triggers: "when this happens, do these effects", using the same effect blocks as Mods.
- **Base mechanic.** Each character has their own base mechanic, different from every other character's. It acts as that character's starting Hack (the **base Hack**). A base Hack can never be gained by any other character: it is kept out of every reward and shop pool (`gainableHacks()` in `content.js` is the one place future run code must take Hacks from).
- **The Ward's base mechanic is Hurt.** Each time the Ward damages himself, he gains 1 Hurt. Hurt does nothing by itself; it is there to trigger Mods and Mod effects, which Miguel will add later.
- **How "damages himself" is read (a thread's reading, to be confirmed by Miguel):** 1 Hurt per instance, whatever the amount. An instance is any health the Ward takes from himself: an Overspend toll, or a "lose health" or damage effect of his own Mod or Hack that actually costs health (self-damage fully stopped by Guard does not count). Damage from enemies and from statuses such as Bleed does not count. A Mod played with Overspend that also has "lose health" gives 2 Hurt (two instances).
- **First Hurt Mod, Clots (Miguel, 2026-12-26):** "Deal 4 damage. Repeat for each Hurt. Remove all Hurt." With 1 Hurt it hits twice, then Hurt is 0. Vit cost 1 is a thread's placeholder (Miguel gave none). One copy is in the Ward's starting deck (Miguel expected to find it there, 2026-12-26). Overspending on Clots gives its Hurt before the hits, so that Hurt counts.
- **Only Mods that say so remove Hurt (Miguel, 2026-12-26).** Reading Hurt (repeating per Hurt, extra Guard per Hurt) never uses it up; a Mod removes Hurt only when its text says "Remove all Hurt".
- **Callus (Miguel, 2026-12-26):** "Gain 4 Guard. Gain 2 additional Guard for each Hurt." It keeps the Hurt. In a fight the card shows the exact total, for example (10 now). Vit cost 1 and one copy in the starting deck are placeholders.
- **Still open about Hurt:** whether it resets (currently it builds up for the whole fight and starts at 0 each fight; "Over time" on the Hurt status in the Workshop changes that), and how Mods will use it (thresholds, spending it, scaling). Those need new building blocks when the Hurt Mods are designed.
- **On screen:** the player's Hacks sit as round painted icons under the top bar, top left. A Hack that counts something shows the number on its icon (Hurt shows 0 from the start), pulses when it triggers, and explains itself in a hover tooltip. A status counted on a Hack icon is not repeated as a badge under the Ward.

### 2.9 Patches and the Vanish pile — Decided (Miguel, 2026-12-26)
- **Patches** are the equivalent of Powers in Slay the Spire: lasting effects you add by playing their card. A Patch stays active for the rest of the fight.
- **Vanish pile.** A played Patch card goes to the Vanish pile instead of the discard pile and does not come back until the next fight. Any other Mod can be marked "Vanishes when played" too. The pile appears above End turn once it holds something and opens a viewer like the other piles.
- **How a Patch is built:** a Mod of type `patch` whose effect applies a status to the Ward; that status is the lasting effect. On screen it shows as a small round icon under the Ward's health bar, like Slay the Spire, using the Patch card's picture, with a tooltip on hover. The icon's number is its stacks, or, for a Patch that acts every few turns, the turns left until it next acts (teal square number).
- **Haemophilia is a Hurt-loss prevention mechanic (Miguel, 2026-12-26).** It is a status with stacks. Each stack stops one removal of Hurt and is then used up: with 1 stack, Clots keeps its Hurt once (and shows "(kept)" beforehand); the next Clots removes it. Several different Mods will add Haemophilia stacks later. The stacks held are shown as a small icon beside the Hurt Hack icon.
- **The Haemophilia Patch** (card name "Haemophilia"): "Add 1 stack of Haemophilia. Every 2 turns, if you have no Haemophilia, add 1 stack." (Miguel confirmed the stack on play, 2026-12-26.) Its every-2-turns part can never take Haemophilia past 1 stack. The count starts when the Patch is played, then the Patch checks every 2 turns; a check that finds a stack already held does nothing and the next check is 2 turns later. Vit cost 1 and one copy in the starting deck are placeholders. The lasting status is named "Haemophilia Patch" (placeholder name) and writes its own text from its numbers.
- **Superseded the same day:** earlier versions where the protection came back each turn, when Hurt was gained, or after Hurt was fully lost and regained. Those remain as "How often" options on a keep-type status in the Workshop but Haemophilia uses "each stack works once, then is used up".

### 2.10 The Ward's archetypes and healing — Decided direction (Miguel, 2026-12-26)
Every character should have **three main archetypes**, plus ways for savvy players to merge them. The Ward's three:
1. **Hoard Hurt.** Gain as much Hurt as possible while suffering as little damage as possible, and keep it by stacking Haemophilia. It builds to large combos: a lot of Hurt, then very large damage. The risk is that gathering that much Hurt can leave you at death's door.
2. **Spend Hurt.** Gain Hurt and spend it as often as you can. Mods will use "Hurt spent this fight" as a multiplier. (Relapse is the first Mod that reads it.)
3. **Death's door.** You deal more damage the closer you are to 0 health. Health restoration through spent Hurt tops you back up. A skilled player hovers as close to 0 as possible, with health Mods and card draw in the deck to compensate.

**Healing rules.** Health restoration must be a function of Hurt spent or gained. It must not come from plain "heal N" Mods, which would make healing trivial without engaging with the character's mechanics. Miguel will add Mods that heal, but they must not be strong, or losing health stops mattering. (The engine has no healing effect yet; add it when the first such Mod arrives, tied to Hurt spent or gained.)

**Hurt spent this fight** is tallied by the engine: Hurt taken away by a "Remove all Hurt" effect counts; Hurt kept by Haemophilia does not; regaining Hurt does not lower the tally; it starts at 0 each fight. The Hurt Hack's tooltip shows it.

**Relapse (Miguel, 2026-12-26):** "Regain all Hurt spent this fight and deal the same amount of damage. Vanish." One hit on one enemy. Costs 1 Vit (Miguel: vanishing keeps it from being overpowered). One copy in the starting deck is a placeholder.

**High Hurt is never dangerous in itself (Miguel, 2026-12-26).** Making Hurt risky would cap the "gain as much Hurt as possible" archetype. What makes Hurt consequential is the health it costs to gain.

**Pin Prick (Miguel, 2026-12-26):** "Gain 1 Hurt." Costs 1 Vit and deals no damage to the Ward: a way to gain Hurt without losing health.

**Costs and numbers** on all Mods so far are working values; Miguel will revisit them in a balance pass at the end.

**Not built yet for these archetypes:** damage that grows as health drops (archetype 3), healing from Hurt, and more Mods that add Haemophilia.

## 3. Tweaking toolset — Decided (scope)
An editor page inside the game, with no code needed:
- Tabs for cards, enemies, encounters, passive items, status effects, characters, plus global rules (for example the Overspend penalty).
- Each entry is a form with fields and toggles.
- Behaviour is assembled from building blocks picked from dropdowns (for example "deal 8 damage", then "apply 2 Burn"), with optional conditions.
- Duplicate, disable or delete any entry; playtest a single fight from the editor.
- When a new mechanic cannot be expressed with the existing blocks, a thread adds a new block in code once; it then appears in the dropdowns.
- The toolset must grow with every new mechanic or overhaul.

### 3.1 The Workshop, version 1 — Built (2026-12-17)
Open it from the game with the **Workshop** button in the top bar (or the W key, or `?workshop` in the address).
- Tabs: Mods, Enemies, Fights, Statuses, Character, Hacks, Decks, Keywords, Rules. Each list item has a form; an amber dot marks items changed from the original.
- Mods: name, type, Vit cost, aim, picture, available toggle, a list of effects from dropdowns (deal damage, with optional "Repeat for each stack of a status"; damage, Guard and status effects also take "Extra N for each stack of a status", counting stacks held now or stacks spent this fight; gain Guard, apply a status, gain Vit, lose health, draw, remove all of a status), optional custom text, and a live card preview.
- Enemies: health, size, picture, moves (each a list of effects plus the intent icon shown: attack, guard, buff or debuff; `ICON` in `main.js` and `INTENTS` in `editor.js` list them, more to be added as needed), and how the next move is picked (fixed order or weighted chances with a repeat limit).
- Fights: one to three enemies and a background. Character: health, size, picture, starting deck counts. Rules: Vit per turn, hand size, carry-over, Guard expiry, Overspend on/off, toll and lethality.
- **Decks (test decks, added 2026-12-26):** build any number of named decks from a character's Mods, shown as a grid of the real cards: clicking a card shows its − and + buttons, a green badge shows the copies in the deck, and Mods not in the deck are dimmed (Miguel asked for real cards instead of a text list, 2026-12-26) (a new deck starts as a copy of the starting deck; buttons copy the starting deck again or empty it; the heading counts Mods by type). Each deck lists every saved fight with a **Fight** button that starts that fight with that deck. The header also has a deck picker beside the fight picker, used by Playtest ("Starting deck" is the default). A test deck never changes the character's starting deck. During such a fight the top bar shows "Test deck: name", and Fight again keeps the deck. Mods are not yet tied to a character, so every Mod is offered; when a second character arrives, Mods need an owner field and this list must filter by it.
- New, Duplicate, Delete (blocked while something still uses the item) and Restore original.
- **Playtest** closes the Workshop and starts the chosen fight with the edited content. A red bar lists problems in plain language and blocks Playtest until they are fixed (`validate()` in `content.js`).
- **Hacks (added 2026-12-26):** name, picture, available toggle, the number shown on its icon (none, or the amount of a status), and a list of triggers. Each trigger is a "When" dropdown (each time you damage yourself, at the start of each fight, at the start of each of your turns) plus a list of effects from the same dropdowns as Mods. The text shown to the player is written automatically ("Reads as"), with an optional custom text. The form says whether the Hack is someone's base Hack. The Character tab has a **Base Hack** dropdown; a Hack that is one character's base is not offered to another, and it cannot be deleted while it is someone's base.
- Mods have a type "Patch" and a "Vanishes when played" toggle (section 2.9). Statuses have a kind "Keeps another status the first time it would be removed", with "Status it keeps" and "How often" (again after that status is all lost and gained anew, once each turn, or once each fight).
- Statuses have a kind "Nothing by itself: a counter that Hacks and Mods use" (Hurt is one).
- Not in version 1: conditions on effects, uploading new pictures (the picture field offers the images already in `game/art/`; new art is added by a thread).

### 3.2 Where Workshop edits live, and how they reach the repo
- The shipped files in `game/data/` are never changed by the Workshop. Edits are saved separately as an overlay and laid over the shipped content at start-up (`applyEdits()` in `content.js`).
- On the shared page, edits are saved in the page's own database: collections `cards`, `enemies`, `encounters`, `statuses`, `characters`, `decks`, `hacks` (one document per edited item, id = item id, body = the whole item, or `{ "_deleted": true }` for a removed shipped item) and `config` (documents `rules` and `keywords`, the latter as `{ words: {...} }`). They persist across reloads and devices. The Workshop shows "All changes saved".
- Anywhere else (a local server), edits are saved in that browser only (localStorage key `ccg-workshop-edits`). The Workshop shows "Saved in this browser only".
- **Making edits permanent (a thread does this when Miguel asks, for example "save my Workshop edits to the repo"):**
  1. Read every collection above from the shared page's database (`db_list` with the page's slug from project memory) and write them into one JSON file shaped `{ cards: {id: body}, ..., config: { rules, keywords } }`.
  2. In `game/`: `node tools/apply-edits.mjs edits.json --check`, then without `--check`. It refuses to write content that fails validation.
  3. `node tests/sim.js`, commit, push, and update the shared page's `data/*.json` files.
  4. Only after the page serves the new data, delete the overlay documents from the database, so the dots clear and "Restore original" means the new baseline. Report the win-rate changes from the tests to Miguel.
- Adding a mechanic: add the effect or status kind in `combat.js`, add one line to the matching option list at the top of `editor.js`, extend `validate()` if it can be set wrongly, and add a rule check in `tests/sim.js`.

## 4. Technical setup and conventions
- **Prototype first**, playable in the browser, plain web files, no compile step and no dependencies to install. Decision on Steam/PC port comes at the end.
- **Code home:** private GitHub repo `Miguel-Villarreal/ccg-roguelike`, saved to the project so new threads start with it. Keep any local working copy outside Google Drive synced folders, since Drive sync can corrupt git folders.
- **Models:** Fable for technical work, design and balance; Opus 5.5 for smaller tasks.

### 4.1 Layout of the repo
```
DESIGN.md            this file
CLAUDE.md            tells Claude threads to read DESIGN.md first
docs/references/     Miguel's style reference images
mockups/combat/      the approved static style mockup (kept for reference)
game/                the actual game
  index.html, style.css, workshop.css
  data/              ALL content and tunable numbers, as JSON (see 4.3)
  art/               images used by the game
  src/engine/combat.js   the rules engine: pure logic, no screen code, seeded randomness
  src/engine/content.js  shared content helpers: lay Workshop edits over shipped data, validate content
  src/ui/main.js         the combat screen: draws engine state, sends player actions to it
  src/ui/editor.js       the Workshop (the no-code tweaking toolset), see section 3.1
  src/ui/storage.js      where Workshop edits are saved (page database, or the browser), see 3.2
  tools/apply-edits.mjs  copies saved Workshop edits into data/*.json (see 3.2)
  tests/sim.js           rule checks plus automated fights, run with Node
```

### 4.2 How to run it
- **Easiest:** the private page shared with Miguel (link in project memory and the thread). A thread republishes it after changes.
- **Locally:** the game loads its data files, so it must be served, not opened by double-click. In a terminal inside `game/`: `python -m http.server 8000`, then open `http://localhost:8000`. The VS Code "Live Server" extension also works.
- Add `?seed=123` to the address to replay the exact same fight, `?encounter=ick_hound_pack` to pick an encounter by id, and `?deck=<id>` to fight with a saved test deck.
- **Checks:** `node tests/sim.js` inside `game/` (Node 18 or newer, nothing to install). It runs the rule tests and 200 automated fights per encounter, with and without overspending, and prints win rates. Run it after every engine or data change.

### 4.3 Conventions
- **Content is data.** Every Mod, enemy, encounter, status, keyword, character, test deck and rule value lives in `game/data/*.json`. Test decks (`decks.json`, shipped empty) are `{ id, name, character, cards: [Mod ids] }`; `createCombat` takes an optional `deck` list that replaces the starting deck for that fight. The engine has no card-specific or enemy-specific code. The tweaking toolset will be an editor for these files.
- **Effects are building blocks.** A Mod or enemy move is a list of effects: `{ "do": "damage" | "guard" | "status" | "vit" | "lose_health" | "draw" | "clear_status", "amount": n, "times"?: n, "repeatPer"?: status id, "perStatus"?: status id, "perAmount"?: n, "status"?: id, "target"?: "chosen" | "self" | "all_enemies" | "player" }`. `repeatPer` (damage only) repeats the hit once more for each stack of that status the source has when the effect starts (`effectTimes`); in a fight the card text shows the total as (×N). `clear_status` removes every stack of a status. `perStatus` with `perAmount` (damage, guard and status effects) adds `perAmount` for each stack of that status the source has, or with `perKind: "spent"` for each stack spent this fight (`effectAmount`, `spentOf`; the tally is `unit.spent`, filled by `clearStatus`); an effect with amount 0, `perAmount` 1 and `perKind: "spent"` reads as "regain all X spent this fight" or "the same amount"; in a fight the card text shows the total as (N now). A new mechanic means adding one new `do` block (or status `kind`) in `combat.js`, a test for it in `sim.js`, and a line here.
- **Hacks** (`hacks.json`): `{ id, name, art, enabled, counter?: status id shown on the icon, text?, triggers: [{ when, effects }] }`. `when` is `self_damage`, `combat_start` or `turn_start` (`HACK_WHEN` in `combat.js`; a new moment means one entry there, one `fireHacks(s, '<when>')` call at the right place in the engine, and the id in `WHENS` in `validate()`). A character names their base Hack in `baseHack`. A fight holds the player's Hacks in `s.hacks`; when one triggers the engine emits `{ t: 'hack', hack: id }`. Effects of a `self_damage` trigger cannot set `self_damage` triggers off again, so Hacks cannot loop. Hack text is generated by `describeHack`.
- **Status kinds** (in `statuses.json`): `attack_add`, `attack_dealt_mult`, `attack_taken_mult`, `turn_start_damage`, `counter` (does nothing itself; Hurt), `keep_status` (with `protects`: status id and `per`: `consume` (each stack works once and is used up; Haemophilia) | `gain` (uses return once the protected status has been lost entirely and is gained anew from 0) | `turn` | `fight`; `keepsLeft` gives the uses left; `keeperOf` / `clearStatus` in `combat.js`), `periodic_status` (with `gives`: status id, `every`: n turns, `onlyIfNone`; gives `value` stacks at the start of every nth owner turn, counted in `unit.timers`; `turnsUntil` for the icon; its text comes from `statusText` when `description` is empty; Haemophilia Patch); `decay` is `per_turn` or `none`. Current statuses: Brawn, Exposed, Feeble, Bleed, Hurt, Haemophilia (Exposed, Hurt and Haemophilia are used by Mods so far). A status explanation may mark keywords in `{braces}`. **Mod types:** attack, guard, utility, patch. A fight has `s.vanish` beside `s.draw`, `s.hand` and `s.discard`; `vanishes(card)` decides where a played Mod goes.
- **Enemy patterns:** `sequence` (fixed order, loops) or `weighted` (seeded random pick with `maxRepeat`). The next move is always chosen ahead of time and shown.
- **Perfect information is enforced in code:** intent numbers and card text are computed by the same function that applies the damage (`attackDamage`), and a test checks that the shown number equals the damage taken. Timed statuses on the player tick down at the start of the player's turn, after enemies act, for the same reason.
- **Card text is generated** from the effects (`describeCard`), so it cannot disagree with what a Mod does. Passed a fight and a target enemy, it gives the exact damage on that enemy (the held-over-an-enemy preview; `preview()` in `main.js` swaps the text in), counts statuses the Mod itself applies earlier in its effect list, and marks changed numbers as `[n|up]` or `[n|down]` for colouring. A test checks that the previewed number equals the damage dealt. Keywords come out in `{braces}`; the UI colours them and builds the tooltip from `keywords.json` or the status description. A Mod may carry a hand-written `text` to override.
- **One rules engine** is shared by the game and the simulator, so simulated fights test the real game. The UI never changes numbers itself.
- **Balance testing (later):** grow `tests/sim.js` into the full run simulator with varied player styles. How much balancing is conversational versus manual is still to be discussed with Miguel.

## 5. Current tasks and objectives
Done so far: foundations, art route, UI baseline, a first playable single fight (engine, data files, combat screen, checks), and the Workshop version 1 (section 3.1).

Next, in order:
1. Miguel tries the Workshop and gives feedback (saving to the shared page's database is confirmed working). Note that an item he has edited overrides the shipped version entirely, so later changes to that item in `data/` stay hidden from him until he restores the original or his edits are synced.
2. Mods that use Hurt (Miguel will send them). They need new building blocks, for example a condition "if you have N Hurt", "spend N Hurt", or an amount that grows with Hurt; add them to the engine, the Workshop dropdowns, card text and tests together. Miguel also needs to confirm the reading of "damages himself" in 2.8 and whether Hurt resets.
2b. Workshop follow-ups as mechanics arrive: conditions on effects, a way to add pictures, more Hack trigger moments.
3. Fill out content to the agreed starting amounts (about 25 Mods, 6 enemies, 2 elites, 1 boss, 8 passive items, 6 statuses), with art for each. Painted icons are still needed for status badges (currently small text pills).
4. The run layer: branching map of the Ick, Gal rewards (buy one Mod or keep the Gal), shops, rest stops, events, boss.
5. Full run simulator and balance reports.
Still open: card upgrades, card removal, final name for Overspend, game title.

## 6. Changelog
- **2026-12-26** — New Mod **Pin Prick** (gain 1 Hurt, 1 Vit, no health cost). Relapse now costs 1 Vit.
- **2026-12-26** — The Ward's three archetypes and the healing rules recorded (section 2.10). New Mod **Relapse** with painted art. The engine now tallies Hurt spent this fight, and effects can scale with it.
- **2026-12-26** — New Mod **Callus** (4 Guard, plus 2 for each Hurt, keeps the Hurt) with painted art. New option on damage and Guard effects: extra amount for each stack of a status.
- **2026-12-26** — Haemophilia reworked: a stack that stops one Hurt removal and is used up. The Haemophilia Patch now adds 1 stack every 2 turns if the Ward has none. New status kind `periodic_status`, new keep mode `consume`.
- **2026-12-26** — Haemophilia's protection now returns only after all Hurt is lost and Hurt is gained anew (Miguel's correction).
- **2026-12-26** — Haemophilia's protection is now one use per stack and returns when Hurt is gained again; a small icon beside the Hurt Hack shows the uses left.
- **2026-12-26** — **Patches** and the **Vanish pile** (section 2.9), and the first Patch, **Haemophilia**, with painted art. Patch icons sit under the Ward's health bar. Status badges no longer push a fighter up off the ground. The hit count shown on Clots now includes the Hurt from its own Overspend.
- **2026-12-26** — The Ward's multi-hit Mods (Clots) animate once per hit.
- **2026-12-26** — Self Mods (Guard and the like) and hit-every-enemy Mods can be dropped anywhere in the playable area, not only on a fighter.
- **2026-12-26** — New Mod **Clots** (4 damage, once more per Hurt, then removes all Hurt) with painted art. New building blocks: "Repeat for each stack of a status" on damage, and "Remove all of a status"; both are in the Workshop dropdowns.
- **2026-12-26** — Hacks (the passive items) exist: data file `hacks.json`, triggers in the engine, a row of Hack icons on the combat screen, and a Hacks tab in the Workshop. Each character has a base Hack only they can have (section 2.8). The Ward's is **Hurt**: 1 Hurt each time he damages himself (Overspend or his own "lose health"), shown as a number on the Hack icon. New status kind `counter`. No Mods use Hurt yet.
- **2026-12-26** — Workshop: new Decks tab for building test decks and fighting any saved fight with them (section 3.1). New data file `decks.json`, engine option `deck`, validation and rule checks for decks.
- **2026-12-26** — Health cost preview: the Ward's health bar shows what the Mod in hand would cost (Overspend toll and self-damage) before it is played.
- **2026-12-26** — Damage preview: a Mod held over an enemy shows the damage that enemy will really take (Exposed and the like), green when raised and red when lowered.
- **2026-12-17** — Enemy names appear under the health bar while the pointer, or a dragged Mod, is over that enemy (all enemies for hit-everyone Mods). The label sits in the gap above the hand and is drawn above the cards.
- **2026-12-17** — Two more painted intent icons: buff (green arrowhead, an enemy strengthening itself or an ally) and debuff (violet skull, an enemy weakening the Ward). Selectable per move in the Workshop. Sump Hound gained Snarl (2 Feeble) and the Enforcer gained Rile (2 Brawn) to show them. Saving Workshop edits to the shared page's database confirmed working.
- **2026-12-17** — Workshop version 1 built: in-game no-code editor for Mods, enemies, fights, statuses, character, keywords and rules, with validation, card preview and Playtest. Edits are saved as an overlay (page database or browser) and copied into the repo with `tools/apply-edits.mjs`.
- **2026-12-17** — Game: enemy multi-hit moves play hit by hit; Guard shown as a blue health bar with its amount beside it.
- **2026-12-17** — Game: self Mods can be dropped on any fighter; draw and discard piles are clickable and open a viewer (draw pile order hidden).
- **2026-12-17** — First playable fight built in `game/`: data-driven rules engine, combat screen wired to it, rule checks and automated fights. Input by click or drag. Repo layout and conventions documented in section 4.
- **2026-12-17** — Mockup: Vit orb replaced by a pulse monitor; coloured keywords with hover tooltips added (Guard).
- **2026-12-17** — Mockup: painted icons for intents, Vit, health and Gal; text stripped from the combat screen; fighters made smaller; turn rules approved.
- **2026-12-17** — Complexity decided (approachable first). UI baseline approved; mockup now has stacked draw/discard piles and icon intents.
- **2026-12-17** — Mockup reworked so characters stand on a street: new stage-style background, shadows, reflections.
- **2026-12-17** — Art production decided (AI-generated via Canva, pipeline documented). First nine test images made. Combat style mockup built in `mockups/combat/`.
- **2026-12-17** — Repo created and this doc moved into it. Art direction decided: neon-on-black painterly body-horror card art, side-view combat, dark green-hazed Ick.
- **2026-12-17** — Decided: cards are Mods bought from Modders and paid per use in Vit; Gal is the separate run currency (loot, card purchase or keep, shops); tone is bleak with dark satire; protagonist is The Ward. Pool-as-mechanic parked.
- **2026-12-17** — Setting decided: dystopian city-state, Vit as currency and energy, three zones as three acts (The Ick, Functionary's Haunt, The Manifest's Court), The Lux, protagonist from the Ick with a mysterious benefactor.
- **2026-12-17** — Doc created. Decided: energy with Overspend, strict determinism and visible intent, one hero versus one to three enemies, branching map, one act first, starting content quantities, tweaking toolset scope, plain-web tech approach, private GitHub repo.
