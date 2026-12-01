# Road Atlas (working title)

A 2D physics driving game in the hill-climb genre, part of the Games platform in
[JLB3Match](https://github.com/ppoussane/JLB3Match): its server hosts Road Atlas at `/race/`, next to Matchday at `/`,
and both share player accounts. So far: eleven levels (five Iranian cities and the road to the north among them),
eleven cars from three brands and six motorcycles from four, with upgrades, an automatic gearbox with a retro dashboard (a handlebar screen on the motorcycles),
start lights, coins, fuel, repair toolboxes, crash damage, stunt bonuses, changing weather, accounts with cloud saves,
and leaderboards. It installs on phones as an app, and its menus fit a phone held sideways.

## The repository

This repository is [Atlas](https://github.com/ppoussane/Atlas). JLB3Match includes it at `games/race` as a git submodule
and builds it with the server, so work on it from there:

```bash
git clone --recurse-submodules git@github.com:ppoussane/JLB3Match.git
```

Commit and push a change here (inside `games/race`), then commit `games/race` in JLB3Match so it uses the new version.

## Run it

From the root of JLB3Match:

```bash
npm install
npm run dev:race
```

Open http://localhost:5199. It plays as a guest without a server. For accounts and leaderboards, also start the
games server: `npm run dev:server` (needs MySQL, see JLB3Match's `DEPLOY.md`) or `npm run dev:memory` (no database;
everything is gone when it stops). The dev server passes `/api` on to it (port 3000; set `API_PROXY` for another
address).

To try it on a phone on the same Wi-Fi, run `npm run dev:race -- --host` and open the "Network" address it prints.

Other scripts (in this folder, or from the root with `-w games/race`): `npm run build` (type-check + production
build into `dist/`, for serving at `/race/`), `npm test` (the save rules), `npm run preview`.

## Controls

| | Keyboard | Touch |
|---|---|---|
| Gas | → or D (also ↑ / W) | right pedal |
| Brake / reverse | ← or A (also ↓ / S) | left pedal |
| Tilt in the air | gas = lean back, brake = lean forward | same pedals |
| Pause | Esc or P | pause button |

## What's in it

- **Vehicles by brand**: the garage lists brands (Toyota, Mercedes-Benz, BMW for cars; Kawasaki, Honda, Ducati, Yamaha
  for motorcycles), then each brand's models. Brand and model names only, no logos (the brands' licences are being
  arranged; official artwork can replace the drawings later). Each model is a class (physics and price) plus a body (look):

  | Brand | Model | Kind | Price | Character |
  |---|---|---|---|---|
  | Toyota | Corolla Cross Hybrid | crossover | starter | balanced, goes further on a tank |
  | Toyota | Corolla | sedan | 1,500 | fast and stable, low and fragile, front-wheel drive |
  | Toyota | RAV4 | compact SUV | 3,000 | a little more grip and strength than the starter |
  | Toyota | Land Cruiser Prado | SUV | 5,000 | strong 4x4, high, tougher body |
  | Toyota | Land Cruiser 300 | big SUV | 12,000 | huge power, fuel tank and armor, but heavy and slower |
  | Mercedes-Benz | C-Class | sedan | 4,000 | rear-wheel drive, quick |
  | Mercedes-Benz | GLE | SUV | 8,000 | heavy, strong and comfortable |
  | Mercedes-Benz | G-Class | off-roader | 16,000 | the strongest climber, the most armor |
  | BMW | 3 Series | sports sedan | 4,500 | rear-wheel drive, nimble |
  | BMW | X5 | sports SUV | 7,500 | fast for its size |
  | BMW | M4 Coupe | sports coupe | 14,000 | the fastest car |
  | Kawasaki | KLX300 | trail bike | 2,500 | light, soft suspension, knobbly tyres, flips easily |
  | Honda | CRF300L | trail bike | 2,800 | a touch faster and tougher than the KLX |
  | Kawasaki | Ninja ZX-10RR | race bike | 11,000 | very fast, the toughest race bike |
  | Honda | CBR1000RR-R Fireblade | race bike | 11,500 | very fast, balanced |
  | Yamaha | YZF-R1M | race bike | 12,000 | very fast, the best control in the air |
  | Ducati | Panigale V4 R | race bike | 13,000 | the fastest of all, the most fragile |

  The first four cars had made-up names (Blue Jay, Red Fox, Moose, Mammoth). They are now the Corolla, Corolla Cross,
  Prado and Land Cruiser 300 with the same physics; saves and leaderboards that hold the old ids are read as the new ones.
- **Motorcycles** have a rider: trail riders in motocross gear, and race bikes ridden by a woman in one-piece leathers
  (ponytail out of the helmet). The swingarm and fork move with the suspension. Bikes are light and flip easily;
  hitting the ground with the rider hurts, and the run ends once the rider is down.
- **Garage**: pick a brand, then a model; buy it with coins, pick the one you drive, and buy upgrades. Each vehicle has
  its own upgrades: Engine, Tires, Suspension, Fuel tank and Body armor, 8 levels each, getting pricier per level.
- **Levels** (3 stars each for goal distances). Jaddeye Shomal is free, and every player may unlock **one more level
  of their choice for free**; the rest cost coins:

  | Level | Background | Price | What's different |
  |---|---|---|---|
  | Jaddeye Shomal, Iran | snowy mountains, green valleys | free | rolling hills |
  | Tehran, Iran | the Alborz, the Milad Tower, the Azadi Tower; sunny | 1,000 | smooth highway |
  | Rasht, Iran | the municipality's clock tower, Gilan houses | 1,800 | changing weather (rain, downpours, clouds, sun), mud on the road, a speed bump every 500 m |
  | Isfahan, Iran | the Si-o-se-pol, the Imam Mosque's dome; sunny | 2,500 | the road crosses old stone bridges |
  | Shiraz, Iran | Persepolis, cypress gardens | 3,000 | flowers everywhere, cypresses and orange trees |
  | Deylaman, Iran | green hills above a sea of clouds | 4,500 | the road keeps climbing, steep hills |
  | Tokyo, Japan | city at night | 800 | grippy asphalt, gentle roads |
  | Rio de Janeiro, Brazil | seaside | 2,000 | soft sand (less grip) |
  | Dubai, UAE | desert city | 3,500 | long, tall dunes |
  | Amazon Rainforest, Brazil | jungle | 5,000 | slippery mud, very bumpy |
  | Sky Islands | above the clouds | 8,000 | low gravity, big floaty jumps |

  (Jaddeye Shomal was called Alpine Valley before; its id is still `alps`, so bests and leaderboards stay with it.)
- **Weather** (Rasht): spells of light rain, downpours with thunder, clouds and sun follow each other, the same for every
  run (they come from the level's seed and count from the green light). Rain falls over the scene, grey clouds roll in,
  and a wet road has up to 24% less grip, drying slowly once the rain stops.
- **Mud and speed bumps** (Rasht): patches of mud a few meters long, about one every 130 m, throw mud from the tyres
  and grip less (45% less; knobbly trail-bike tyres only 15%, a race bike's road tyres 55%). A speed bump sits just past
  every 500 m sign, painted yellow and black, with a warning sign before it.
- **Automatic gearbox**: engine rpm comes from wheel speed and gear; it shifts up and down based on rpm,
  throttle, climbing and being in the air, with a short power cut while the clutch is open. Cars have 5 speeds;
  motorcycles have a sequential 6-speed with quicker shifts (the race bikes' quickshifter quickest) and shift at the
  same share of their higher rev range. Each shift has a clunk sound, and the engine's tone and a gearbox whine change
  with the gear.
- **Retro dashboard** (cars): analog tachometer (with each car's redline), speedometer with an odometer readout, and an
  H-pattern shifter showing the current gear (N, R, 1-5).
- **Handlebar screen** (motorcycles): an LCD on the trail bikes, a colour TFT on the race bikes. A rev bar (rising
  towards the redline on the race bikes), the gear in a big box and in the sequential order 1 N 2 3 4 5 6, the speed,
  and a shift light: the gear flashes just before the next upshift.
- **Testing coins**: while the games are admin-only, an admin signed in to the admin panel finds their wallet topped up
  to 10,000,000 coins when the game starts (`GET /api/race/perks`), to try every vehicle, upgrade and level.
- **Start lights**: three lights turn red one by one, then all three go green and the car can go. You can rev
  the engine while you wait.
- **Repair toolboxes** (blue) on the track restore the car to full health, like fuel cans refill the tank.
  You get a warning when the body drops below 30%.
- Real suspension (sprung wheel joints), air control, engine sound that follows RPM with a different voice per car.
- Endless track generated from a seed: same seed, same hills for every player. Hills grow over the first 1.2 km.
- Coins (lines and arcs, bigger 25-coin gems), fuel cans that get further apart, distance signs, your best-distance flag.
- Damage: roof hits hurt most; the run ends when the car is wrecked, flipped over, or out of fuel.
- Bonuses for flips and big air.
- **Accounts** (top left of the title screen): sign up with a username and password, or sign in. The account is the
  platform's, so it works in Matchday too, and signing in or out in one game does the same in the other.
- **Saved progress**: coins, cars, upgrades, unlocked levels and best distances are saved in the browser. When signed
  in, they also go to the server a moment later (or when the connection is back) and come back on any device. Two
  devices never lose each other's purchases; each one's coins earned and spent are added up. On signing in, a guest's
  progress joins the account; on signing out, the device starts a new guest game.
- **Leaderboards** per level (the trophy on the title screen): the furthest distance of each signed-in player. The
  server times each run from the start lights and refuses distances the car couldn't drive in that time. A new best
  shows its place on the game-over screen.
- React menus and HUD over the Phaser canvas: title, garage, pause, game over, toasts, touch pedals, "rotate your phone" hint.
  On short screens (a phone held sideways) the menus switch to compact layouts: levels become a row to swipe, the game
  over card has two columns, the sign-in form goes side by side. Screens under about 350 px tall zoom the menus out
  (`--ui-zoom`, set in `main.tsx`) instead of scrolling.
- All art and sound are generated in code (Canvas 2D and Web Audio), so there are no asset files yet.

## Where things live

```
src/
  config.ts              title, scale (pixels per meter), camera framing
  bus.ts                 events between the React UI and the game
  storage.ts             saves on the device: the guest's, each signed-in account's copy, and the sound setting
  progress.ts            garage and level actions: buy/select car, buy upgrade, unlock/select level
  net/                   accounts: types.ts (the API, shared with the server), progress.ts (cleaning and merging
                         saves, shared with the server), session.ts (sign-in shared with Matchday), sync.ts (cloud
                         saves), runs.ts (leaderboard runs), perks.ts (an admin's testing coins), api.ts
  telemetry.ts           live rpm, speed and gear for the dashboard
  App.tsx, ui/           menus, HUD, pedals, garage, level select, dashboard, start lights, account, leaderboard
  game/
    createGame.ts        Phaser setup (WebGL, falls back to Canvas)
    scenes/RaceScene.ts  game loop: physics, camera, pickups, damage, bonuses
    world/track.ts       terrain from a seed (hills, climbs, bridges) + coin, fuel and repair layout
    world/chunks.ts      streams 16 m chunks: ground physics, drawn hill, props, pickups
    car/carData.ts       brands, the vehicle types (CLASS = physics, BODY = look), old car ids, lookups
    car/models/          the models: toyota.ts, mercedes.ts, bmw.ts, bikes.ts
    car/upgrades.ts      upgrade list, prices, effects, garage stat bars
    car/Car.ts           chassis + wheels + suspension + motor (cars and bikes)
    car/gearbox.ts       automatic gearbox: rpm, torque curve, shift logic
    car/carDraw.ts       draws a car body and wheels from its data (game and garage)
    car/bikeDraw.ts      draws a motorcycle and its rider, swingarm and fork
    car/carArt.ts        turns a vehicle into game textures
    levels.ts            the level list (place, theme, track, price, star goals)
    art/theme.ts         theme packs (sky, background layers, ground, props, gravity, grip, weather)
    art/backdrop.ts      sky, sun/moon, clouds, skylines, mountains, sea, islands, villages (+ level thumbnails)
    art/landmarks.ts     Azadi and Milad towers, Rasht's municipality, Si-o-se-pol, Naqsh-e Jahan, Persepolis
    art/weather.ts       rain, storms and sunny spells; wet-road grip
    art/props.ts         scenery: lamps, buildings, palms, umbrellas, jungle trees, floating islands...
    art/propsIran.ts     plane trees, cypresses, orange trees, roses, flower beds, Tehran blocks, Gilan houses
    art/textures.ts      coins, fuel can, toolbox, trees, signs, start lights, particles
    audio/sound.ts       synthesised engine and sound effects
```

### Tuning

- **How each vehicle drives and what it costs:** the `cls` block of each model in `src/game/car/models/`
  (price, torque, top speed, grip, suspension, air control, fuel, health).
- **Upgrade prices and effects:** `upgradeCost` and `applyUpgrades` in `src/game/car/upgrades.ts`.
- **Gears:** `GEAR_RATIOS`, `BIKE_GEAR_RATIOS`, shift points and clutch time in `src/game/car/gearbox.ts`; each
  vehicle's `idleRpm`, `redline`, `gears` and `shiftTime` in its `cls` block.
- **Fuel can and toolbox spacing:** the end of `layout()` in `src/game/world/track.ts`.
- **Levels:** `LEVELS` in `src/game/levels.ts` (track seed, hill height, bumpiness, hill length, climb, bridges, mud,
  speed bumps, price, goals). Mud and bump sizes: `DIRT_EVERY`, `BUMP_HALF` and `BUMP_HEIGHT` in `track.ts`; mud grip:
  `MUD_GRIP` in `RaceScene.ts` and each vehicle's `mudGrip`.
- **The look and feel of a place:** the themes in `src/game/art/theme.ts` (colours, layers, landmarks, props, gravity,
  grip, weather odds and wet grip).

### Adding a level

Add an entry to `LEVELS` in `src/game/levels.ts` with a name, place, one of the themes and track numbers.
To make a new kind of place, add a theme in `theme.ts` (and any new props in `props.ts`, landmarks in `landmarks.ts`).

### Adding a car or motorcycle

Add a model to its brand's file in `src/game/car/models/` (a new brand also goes in `BRANDS` in `carData.ts`): a class
(physics and price) and a body (wheel positions, collision outline and drawing data; a motorcycle uses the trail or
race frame and picks its colours). It shows up in the garage automatically. The admin panel will later create these
entries from an uploaded picture instead.

## Roadmap

1. ~~Driving prototype~~
2. ~~Garage: car classes, buying cars, upgrades; themes (city, seaside, desert, jungle, sky) and level select~~
3. ~~Accounts, cloud saves and leaderboards, on the games server shared with Matchday~~. Still to do: continuing a run
   later from where it was left, and moving coins to the server (so they can't be edited on the device).
4. Admin panel: car body editor (upload picture, place wheels, set outline) and level editor.
5. Content (countries and cities), polish, Android/iOS builds with Capacitor.
