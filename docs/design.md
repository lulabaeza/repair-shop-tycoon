# Repair Shop Tycoon — Game Design Document

Source: the "Repair Shop Tycoon — Game Design Document" Claude Doc (12 Dec 2026). This file is the copy Claude Code builds from.

## Vision and pillars

Repair Shop Tycoon is a relaxing idle game about growing a tiny electronics repair stall into a beloved chain of shops. It is built first for friends to play, with a possible store release later, so v1 skips monetization but keeps the code ready for it.

**Elevator pitch:** Fix a cracked phone on your kitchen table. Hire a friendly technician. Wake up to a shop that ran all night. Grow until the whole town brings you their broken things.

**Design pillars**

- **Cozy, never stressful.** No fail states, no angry customers, no timers that punish you. Customers wait patiently; missed chances just mean less money, never a loss.
- **Satisfying hands-on repairs.** Tapping through a repair should feel tactile, like popping bubble wrap. The manual repair is the game's signature, even after automation takes over.
- **Always something to look forward to.** A new device, upgrade or decoration unlocks every few minutes early on, then every session later.
- **Respect the player's time.** Offline progress is generous, sessions of 2 to 5 minutes feel worthwhile, and nothing requires daily logins.
- **Charming tech nostalgia.** Devices span eras, from a 2007 flip phone to a retro console to a gaming laptop, with light humor in item descriptions.

**Reference games:** Cookie Clicker (number growth), Idle Miner Tycoon (managers and locations), Unpacking and Cozy Grove (calm tone), PC Building Simulator (repair satisfaction).

## Core loop

A broken device arrives, you repair it, the customer pays, you spend the money on upgrades that bring more and better devices. Automation slowly takes over the repairing, and your role shifts from technician to shop owner.

**First 30 seconds**
- A customer walks up to your kitchen-table stall with a cracked phone screen.
- You tap through a 4-step repair: unscrew, lift the old screen, place the new one, power on.
- The phone lights up with a happy chime and coins pop out. A second customer is already waiting.

**First 5 minutes**
- After about 5 repairs you can afford a better screwdriver (faster repairs) and a sign that brings customers more often.
- Tablets unlock as the second device type, with a slightly longer repair and a bigger payout.
- Your first hire, a technician, repairs phones on their own while you tap on tablets. Idle income starts here.

**First hour**
- You move from the kitchen table to a small storefront with 3 workbenches.
- 4 to 5 device types are unlocked, each with its own technician to hire and upgrade.
- Salvaged parts from broken devices start to pile up and feed the crafting system.
- Closing the game for a few hours and coming back to a pile of coins feels great, and the first big upgrade is within reach.

**Long term (days to weeks)**
- New locations: storefront, mall kiosk, high-street shop, repair megastore, a franchise across town.
- Prestige: sell the business to a big chain and start over with Reputation, a permanent income multiplier. Each run is faster than the last.

## Repair mechanic

Each repair is a short sequence of taps on a close-up of the device, with every step giving visual and audio feedback. A repair takes 3 to 8 seconds by hand, depending on the device.

**How a manual repair works**
1. The device slides onto the workbench in close-up, with the broken part highlighted.
2. The player taps each step in order: screws spin out, a panel lifts, the old part pops free, the new part clicks in.
3. A wrong tap does nothing bad. The correct spot just pulses gently as a hint.
4. Power-on moment: the screen flickers to life, and a chime plays as coins and sometimes a salvaged part drop out.

**Repair types per device:** screen swap, battery swap, port cleaning, water damage (dry out with a hair dryer), button replacement. Later devices add one new step type each, such as thermal paste for laptops or joystick modules for consoles.

**From hands-on to automated**
- **Manual:** you do every repair yourself.
- **Technician:** repairs one device type automatically. Tapping their bench gives a 2x boost while tapping.
- **Manager:** keeps a whole location running while you're away (unlocks offline income for that location).
- **Owner:** late game is decisions: upgrade, expand, craft. Manual repairs stay as an optional relaxing "fidget" with a small bonus.

**Special repairs** (occasional, never required): a rare or vintage device (1980s handheld, prototype phone) arrives now and then. Longer repair, big payout or a unique decoration.

## Progression

Three tracks: devices (what you fix), locations (where), staff and tools (how fast). Exact numbers live in `src/data/economy.json`.

**Device tiers (full game; v1 = first 5)**

| # | Device | Typical repair | Unlocks at |
| --- | --- | --- | --- |
| 1 | Smartphone | Cracked screen | Start |
| 2 | Tablet | Battery swap | Kitchen table |
| 3 | Flip phone (retro) | Keypad repair | Kitchen table |
| 4 | Laptop | Thermal paste, keyboard | Storefront |
| 5 | Game console | Joystick drift, fan cleaning | Storefront |
| 6 | Desktop PC | GPU reseat, PSU swap | Mall kiosk |
| 7 | Smart TV | Backlight repair | High-street shop |
| 8 | Drone | Rotor and gimbal | High-street shop |
| 9 | Server rack | Drive and RAM swaps | Megastore |
| 10 | Robot vacuum or e-bike | Motor repair | Megastore |

**Locations:** 1. Kitchen table (1 bench) · 2. Storefront (3 benches, first managers) · 3. Mall kiosk (second location, earns on its own) · 4. High-street shop (decorations boost customer flow) · 5. Repair megastore (B2B bulk contracts) · 6. Franchise (first prestige becomes worth it).

**Staff and tools**
- Technicians: one per device type, levelled for speed and quality.
- Managers: keep a location running offline; each has a small perk (+10% tablet income, faster customers).
- Tools: shop-wide upgrades (electric screwdriver, magnifying lamp, ultrasonic cleaner, soldering station).
- Shop look: plants, coffee machine, a cat on the counter. Mostly cosmetic, small boost to customer flow.

## Economy

See `docs/economy.md`.

## Meta and retention

Retention comes from curiosity and collection, not pressure. Nothing expires, nothing punishes a missed day.

- **Salvage and crafting:** repairs sometimes drop parts (screws, chips, screens, batteries, rare components). Craft gadgets with lasting boosts (custom charger +5% phone income; homemade robot that auto-taps a bench). Rare parts craft unique decorations.
- **Device Museum (later):** every device and vintage model gets a shelf spot with a funny description; complete shelves give a permanent bonus.
- **Gentle events (later):** seasonal themes, a daily "regular" customer with a small story. Bonuses only; missing one costs nothing.
- **Achievements:** 100 phones repaired, first franchise, first sale to a chain. Small permanent bonuses.
- **Golden screws (M10):** a second currency earned only by playing: customer orders (no deadlines, free to swap), run milestones that pay again every run (with personal-best times), and a gift when coming back after a real break (no streaks). Spent on boosts (M11) and decorations and themes (M12).
- **Friends layer (v2):** visit a friend's shop and leave a tip; lifetime-repairs leaderboard.
- **Monetization:** none in v1. If released: optional rewarded ads (double offline earnings) and a one-time cosmetic supporter pack. No pay-to-win, no energy systems.

## Look and feel

See `docs/art-style.md`. Screens:
1. **Shop view (main):** side view of the shop with benches, technicians working, customers walking in. Tap a bench to repair.
2. **Repair close-up:** full-screen device with tap points.
3. **Upgrades:** scrollable list of devices, staff and tools, with the next goal highlighted.
4. **Workshop:** parts inventory and crafting.
5. **Museum:** collection shelves (later).
6. **Map:** locations across town; where prestige happens.

Sound: soft lo-fi music; tactile repair sounds (screw clicks, snap-in, power-on chime) are the most important audio; a gentle coin sound that never gets annoying. Orientation: portrait, one thumb.

## v1 scope

A playable build friends can install and enjoy for about a week.

In v1:
- Manual repair mechanic for 5 device types (phone, tablet, flip phone, laptop, console)
- Technicians and managers, with offline earnings
- 3 locations (kitchen table, storefront, mall kiosk)
- Tool upgrades and milestone bonuses
- Basic salvage and 5 to 10 craftable gadgets
- Prestige (sell to a chain) with Reputation
- Local save, plus export/import save code
- PWA playable from a link on Android and iPhone

Later: remaining devices and locations, Device Museum, seasonal events, friends layer, store release, monetization.

## Open questions

- Name: is "Repair Shop Tycoon" final or a working title?
- Should the shop have a named owner character, or stay faceless?
- First prestige at 2 to 3 days, or shorter for quicker feedback from friends?
