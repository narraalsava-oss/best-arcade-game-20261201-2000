# LUMEN REEF — design notes (research-first)

## What the research said wins arcade games
Sources: PN Scripts "Making a Browser Game Feel Good" (100+ browser games),
game-design skill (MDA, game feel, flow), Bitvint "What Makes an Arcade Game
Great", Cool Flash Games retro-arcade breakdown, and the make.fun GTA-entry
post-mortem (study the winners first, then build; screenshots decide).

- Teach in 10 seconds, no wall of text. One rule, learned by doing.
- Every action needs an answer in the same frame: sound + visual + number.
- Escalate on a sawtooth with readable patterns; failure must be cheap
  (instant restart) where it is frequent, and every death must explain itself.
- Score must pay for risk, not just survival: near-misses, brave pickups,
  combos that reward aggression.
- The judge sees mostly a contact sheet: the cover must read at 768x480 —
  score top, lives corner, wave number, all in one glance.
- Originality is a criterion, not a garnish: own names, art, sounds, music.

## Winning-standard checklist (built to this, then verified against it)
1. COMPLETE: every screenshot shows SCORE top-centre, WAVE top-left, lives
   as skiff icons top-right, BEST under them; game-over shows FINAL SCORE,
   best, wave reached, kills, motes, time, and the named cause of death.
2. FUN/DEPTH: one rule in 10s ("steer — the lantern fires on its own");
   mastery over 100 rounds = dash-through damage, graze bonuses, brave
   harvests x2, combo x1–x8, bonus life every 10,000; five named wave
   patterns (RING SURGE, SNAKE CURRENT, SWARM TIDE, SPIRAL BLOOM, CROSS RIP)
   plus a Gloom Maw boss every 5th wave.
3. FEEL: fixed 1/60 s steps, input read every frame; instant restart with
   Space/click from title and game over; particles + floating score popups +
   screen shake + hit-stop flash on every kill/hit; synthesised WebAudio SFX
   and arpeggio loop (M mutes); every death names its killer.
4. LOOK: original neon-reef palette (indigo water, cyan skiff, magenta /
   orange threats, gold motes), all sprites drawn in code, no borrowed art,
   names or music. Nothing copies any known cabinet game.
5. STRUCTURE: one job per file, named for what it does — config, random,
   audio, input, enemies (patterns + movement), world (rules + scoring),
   particles (juice), render (all drawing + HUD), shots (staged scenes),
   main (boot + loop).

## Verification (this session, headless Chromium, real key events)
- Playtest: title -> Space starts -> 11 kills, wave 1 -> 2, score 2,750,
  pause/resume with P, zero console errors.
- Screenshots are real renders of the game's own code (?shot= scenes play
  the real rules with an autopilot; the game-over scene dies by a real
  collision: "sliced by a Razor Eel", final score 37,100).
- `MAKEFUN_OUTPUT_DIR=out node main.ts` writes game/, screenshots/,
  dossier.json (389,358 bytes); two runs byte-identical.
- Screenshots: 4 JPEGs, 1280x800, 43–79 KiB each (limit 256 KiB).
- No network references anywhere under game/ (grep clean).
- Two real bugs found and fixed during verification: jellies never
  despawned off-screen and stalled waves; the first staged game-over was
  not a real death.
