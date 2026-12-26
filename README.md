# Jaddeh (جاده)

A 2D physics driving game in the hill-climb genre (code name Road Atlas), part of the Games platform in
[JLB3Match](https://github.com/ppoussane/JLB3Match): its server hosts Jaddeh at charehco.ir/jaddeh/, next to Tarkib (the match-3),
and both share player accounts. So far: twelve levels (six Iranian places and the road to the north among them),
eleven cars from three brands and six motorcycles from four, with upgrades, an automatic gearbox with a retro dashboard (a handlebar screen on the motorcycles),
start lights, coins, fuel, repair toolboxes, crash damage, stunt bonuses, changing weather and snow, accounts with cloud saves,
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
build into `dist/`, for serving at `/jaddeh/`), `npm test` (the save rules), `npm run preview`, and for the Android app
`npm run build:app` (its copy of the game, into `dist-app/`) and `npm run android:sync` (that, copied into `android/`;
see "Coins for money").

## Controls

| | Keyboard | Touch |
|---|---|---|
| Gas | → or D (also ↑ / W) | right pedal |
| Rear (slows the car, then drives it backwards) | ← or A (also ↓ / S) | left pedal |
| Tilt in the air | gas = lean back, rear = lean forward | same pedals |
| Take off at the start | gas and rear together while the second light is on, then keep the gas down | same pedals |
| Pause | Esc or P | pause button |

The **Sound** switch at the top left of the title screen turns all sound off and on (the pause menu has one too), and
the device remembers it.

The pause menu has **Save and quit**: the run ends where it is and keeps its coins and distance (a best still counts,
and a signed-in player's run still goes to the leaderboard and to any challenge on that level), then the game goes back
to the menu it came from. A test drive from the level editor has "Main menu" there instead, as it keeps nothing.

## What's in it

- **Vehicles by brand**: the garage lists brands (Toyota, Saipa, Iran Khodro, Peugeot, Mercedes-Benz, BMW, Porsche,
  Maserati, Bentley and Rolls-Royce for cars; Kawasaki, Honda, Ducati and Yamaha for motorcycles), then each brand's
  models. Brand and model names only, no logos (the brands' licences are being arranged; official artwork can replace
  the drawings later). Every car is drawn from its real side profile (the current model, or the last one built): the
  outline, window line, lamps, creases, arches and wheel design follow the real car, traced over photos lined up on the
  wheels where a clean side view exists. Each model is a class (physics and price) plus a body (look):

  | Brand | Model | Kind | Price | Character |
  |---|---|---|---|---|
  | Toyota | Corolla Cross Hybrid | crossover | starter | balanced, goes further on a tank |
  | Toyota | Corolla | sedan | 1,500 | fast and stable, low and fragile, front-wheel drive |
  | Toyota | RAV4 | compact SUV | 3,000 | a little more grip and strength than the starter |
  | Toyota | Land Cruiser Prado | SUV | 5,000 | strong 4x4, high, tougher body |
  | Toyota | Land Cruiser 300 | big SUV | 12,000 | huge power, fuel tank and armor, but heavy and slower |
  | Saipa | Pride 111 | small hatchback | 400 | the cheapest car: light, slow and fragile |
  | Saipa | Pride 132 | small sedan | 500 | the Pride with a boot, a touch steadier |
  | Saipa | Tiba 2 | hatchback | 700 | a little faster and tougher than the Pride |
  | Saipa | Tiba | sedan | 800 | the Tiba 2 with a boot, a touch faster |
  | Iran Khodro | Samand | family sedan | 1,300 | the toughest of the cheap cars |
  | Peugeot | 206 | hatchback | 1,000 | light and nimble, good grip |
  | Peugeot | 405 | family sedan | 1,200 | quicker on the straight, steady |
  | Mercedes-Benz | C-Class | sedan | 4,000 | rear-wheel drive, quick |
  | Mercedes-Benz | GLE | SUV | 8,000 | heavy, strong and comfortable |
  | Mercedes-Benz | G-Class | off-roader | 16,000 | the best grip, a great climber |
  | BMW | 3 Series | sports sedan | 4,500 | rear-wheel drive, nimble |
  | BMW | X5 | sports SUV | 7,500 | fast for its size |
  | BMW | M4 Coupe | sports coupe | 14,000 | very fast |
  | Porsche | Cayenne | performance SUV | 9,500 | a fast all-wheel-drive SUV |
  | Porsche | 911 Carrera | sports car | 15,000 | light, the quickest to accelerate, fragile |
  | Maserati | Grecale | sports SUV | 9,000 | lighter and a little quicker than the Cayenne |
  | Maserati | MC20 | supercar | 17,500 | the fastest car; very low and the most fragile |
  | Bentley | Bentayga | luxury SUV | 13,000 | heavy, powerful and tough |
  | Bentley | Continental GT | grand tourer | 18,500 | heavy with big torque, all-wheel drive, strong for a coupe |
  | Rolls-Royce | Phantom | limousine | 22,000 | very heavy and soft, rear-wheel drive: no climber |
  | Rolls-Royce | Cullinan | big luxury SUV | 24,000 | the heaviest and toughest car, a top climber once upgraded |
  | Kawasaki | KLX300 | trail bike | 2,500 | light, soft suspension, knobbly tyres |
  | Honda | CG125 | street bike | 1,800 | the cheapest bike: a thrifty 125 single, slow and steady, road tyres |
  | Honda | CRF300L | trail bike | 2,800 | a touch faster and tougher than the KLX |
  | Kawasaki | Ninja ZX-10RR | race bike | 11,000 | very fast, the toughest race bike |
  | Honda | CBR1000RR-R Fireblade | race bike | 11,500 | very fast, balanced |
  | Yamaha | YZF-R1M | race bike | 12,000 | very fast, the best control in the air |
  | Ducati | Panigale V4 R | race bike | 13,000 | the fastest of all, the most fragile |

  The first four cars had made-up names (Blue Jay, Red Fox, Moose, Mammoth). They are now the Corolla, Corolla Cross,
  Prado and Land Cruiser 300 with the same physics; saves and leaderboards that hold the old ids are read as the new ones.
- **Motorcycles** have a rider: trail riders in motocross gear, race bikes ridden by a woman in one-piece leathers
  (ponytail out of the helmet), and the CG125 street bike by a commuter in an open-face helmet, jacket and jeans. The
  swingarm and fork move with the suspension. Hitting the ground with the rider hurts, and the run ends once the rider
  is down. A bike is light, so it has help to stay on its wheels, about as steady as a car in the end:
  - Its **gas is gentle**: the power comes in over about a second, however strong the engine. Like real modern bikes it
    has **wheelie control** as well: once the front wheel is up, the power fades out as the nose rises (from about 6° to
    29° against the road).
  - The rider **keeps the balance**: on one wheel they bring the bike back down onto both. A landing too close to standing
    on end still throws them off.
  - In the air the pedals lean the bike (gas back, rear forward): gently at first, faster the longer they're held, and at
    once when that brings it back level. Gas held since before the jump hardly leans it for the first second. With
    neither pressed it levels itself with the road below.

  The numbers are at the top of `src/game/car/Vehicle.ts`. The rear pedal brakes the back wheel only, so a landing with
  it still pressed doesn't throw the rider over the bars.
- **Garage**: a catalog of every brand and model that scrolls up and down (brand by brand, with the brand's country and
  how many of its models you have), with a search box and filters for cars, bikes and the ones you own, so it keeps
  working as brands and models are added. Beside it is the chosen model: buy it, pick the one you drive, and buy
  upgrades. Each vehicle has its own upgrades: Engine, Tires, Suspension, Fuel tank and Body armor, 8 levels each,
  getting pricier per level.
- **Paint shop** (the garage's Paint tab): 18 colours and the factory colour, in six finishes: gloss (free), metallic
  (300), pearl (600), matte (800), candy (1,200) and chrome (2,500). A finish is bought once per vehicle, and then every
  colour in it is free for that vehicle. Any paint can be tried on the preview first, even on a vehicle you don't own.
  The paint is drawn on the car in the race (flakes, a pearly sheen, mirror streaks...) and on a motorcycle's tank and
  plastics. Paint jobs are part of the saved progress (`paints` and `finishes`).
- **Levels** (3 stars each for goal distances). Jaddeye Shomal is free, and every player may unlock **one more level
  of their choice for free**; the rest cost coins. Every level starts **easy and quickly gets harder** (easy, then
  medium from 200 m, hard from 600 m, harder from 1.3 km, hardest from 2.4 km and extreme from 4.5 km, with a message
  as each begins); a level's own numbers give it its character on top of that. However hard it gets, the road never
  climbs steeper than upgraded tyres can hold on its surface (`maxSlope` in `track.ts`), so no hill is impossible:

  | Level | Background | Price | What's different |
  |---|---|---|---|
  | Jaddeye Shomal, Iran | snowy mountains, green valleys | free | rolling hills between trees on both sides of the road |
  | Tehran, Iran | the Alborz, the Milad Tower, the Azadi Tower; sunny | 1,000 | smooth highway |
  | Rasht, Iran | the municipality's clock tower, Gilan houses | 1,800 | changing weather (rain, downpours, clouds, sun), mud on the road, a speed bump every 500 m |
  | Arghavan, Iran | hills covered in flowers, purple Judas trees | 2,200 | spring: purple trees on both sides of the road, flowers and fallen blossom on it |
  | Isfahan, Iran | the Si-o-se-pol, the Imam Mosque's dome; sunny | 2,500 | the road crosses old stone bridges |
  | Shiraz, Iran | Persepolis, cypress gardens | 3,000 | flowers everywhere, cypresses and orange trees |
  | Deylaman, Iran | green hills above a sea of clouds | 4,500 | the road keeps climbing, from the sun into the snow |
  | Tokyo, Japan | city at night | 800 | grippy asphalt, few bumps |
  | Rio de Janeiro, Brazil | seaside | 2,000 | soft sand (less grip) |
  | Dubai, UAE | desert city | 3,500 | long, tall dunes |
  | Amazon Rainforest, Brazil | jungle | 5,000 | slippery mud, very bumpy |
  | Sky Islands | above the clouds | 8,000 | low gravity, big floaty jumps |

  (Jaddeye Shomal was called Alpine Valley before; its id is still `alps`, so bests and leaderboards stay with it.)
- **Weather** (Rasht): spells of light rain, downpours with thunder, clouds and sun follow each other, the same for every
  run (they come from the level's seed and count from the green light). Rain falls over the scene, grey clouds roll in,
  and a wet road has up to 24% less grip, drying slowly once the rain stops.
- **Snow** (Deylaman): it starts in the sun; higher up a light snow sets in for a long while, then a heavy fall (a
  whiteout of big flakes), then it stops and the sky clears over a white world. The snow comes with the distance, not
  the clock (`snow` in the theme, `src/game/world/snow.ts`), settles patchily at first and then covers the road, the
  hills and the trees, and a snowy road has up to 15% less grip.
- **Trees on both sides of the road** (Jaddeye Shomal, Arghavan): a row of trees stands on the near verge, drawn in
  front of the car, so the car drives between them and the trees behind the road (`front` in the theme).
- **Mud and speed bumps** (Rasht): patches of mud a few meters long, about one every 130 m, throw mud from the tyres
  and grip less (45% less; knobbly trail-bike tyres only 15%, a race bike's road tyres 55%). A speed bump sits just past
  every 500 m sign, painted yellow and black, with a warning sign before it.
- **Automatic gearbox**: engine rpm comes from wheel speed and gear; it shifts up and down based on rpm,
  throttle, climbing and being in the air, with a short power cut while the clutch is open. It holds its gear while
  the driven wheel spins (a front-drive car starting up a steep hill, whose front wheels lose their weight) and never
  shifts up rolling backwards, since a higher gear would pull less and the car would roll back. Cars have 5 speeds;
  motorcycles have a sequential 6-speed with quicker shifts (the race bikes' quickshifter quickest) and shift at the
  same share of their higher rev range. Each shift has a clunk sound, and the engine's tone and a gearbox whine change
  with the gear.
- **Retro dashboard** (cars): analog tachometer (with each car's redline), speedometer with an odometer readout, and an
  H-pattern shifter showing the current gear (N, R, 1-5).
- **Handlebar screen** (motorcycles): an LCD on the trail bikes, a colour TFT on the race bikes. A rev bar (rising
  towards the redline on the race bikes), the gear in a big box and in the sequential order 1 N 2 3 4 5 6, the speed,
  and a shift light: the gear flashes just before the next upshift.
- **Testing coins**: an admin signed in to the admin panel finds the coins topped up to 10,000,000 when the game starts
  (`GET /api/race/perks`), to try every vehicle, upgrade and level: on the server for the account they're signed in to
  the game with, or only on the device as a guest (those never go into an account).
- **Start lights**: three lights turn red one by one, then all three go green and the car can go. You can rev
  the engine while you wait.
- **Take-off** (تیک‌آف): with the second light on, both pedals together make the driven wheels spin on the spot, squealing
  and smoking. Still spinning when the third light comes on, they earn a take-off: on green the vehicle shoots off with
  its wheels spinning, and is about 5 m further after two seconds than from a normal start. The lights say which pedals,
  and the pedals light up. Rules in `src/game/takeoff.ts`, physics in `src/game/car/Vehicle.ts`.
- **Repair toolboxes** (blue) on the track restore the car to full health, like fuel cans refill the tank.
  You get a warning when the body drops below 30%.
- Real suspension (sprung wheel joints), air control, engine sound that follows RPM with a different voice per car.
- Endless track generated from a seed: same seed, same hills for every player. Hills grow with the distance driven
  (`STAGES` in `track.ts`).
- Coins (lines and arcs, bigger 25-coin gems), fuel cans that get further apart, distance signs, your best-distance flag.
- Damage: roof hits hurt most; the run ends when the car is wrecked, flipped over, or out of fuel.
- Bonuses for flips and big air.
- **Accounts** (top left of the title screen): sign in or sign up with a username and a password, and a mobile number
  if you like. Nothing checks the number yet; it's where a new password goes. "Forgot your password?" sends the
  username and a number to the admins, who set a new password in the admin panel and send it there; after signing in
  with it, the game opens **Account settings** to pick your own. There you can also add, change or remove your number
  and change your password (which signs your other devices out). The account is the platform's, so it works in Tarkib
  too, and signing in or out in one game does the same in the other. Accounts made with an email address still sign
  in with it.
- **Codes and Google**, built but hidden until the server turns them on: a one-time code texted (**SMS**) to an Iranian
  mobile number (`SMS_SIGN_IN=1` and an SMS vendor, see `.env.example`), and **Continue with Google** (`GOOGLE_CLIENT_ID`
  and `GOOGLE_CLIENT_SECRET`). A new number or Google account picks a username and becomes an account. A code works
  once, for 10 minutes, and only with the challenge the server gave the device that asked for it, so nobody else can
  use up its five tries; a number gets at most 5 codes an hour and 10 a day. Google's popup hands the game a one-time
  code, which the server exchanges with Google.
- **Saved progress**: coins, cars, upgrades, unlocked levels and best distances are saved in the browser. When signed
  in, they also go to the server a moment later (or when the connection is back) and come back on any device. The
  coins are the server's: it counts each run and charges each purchase (see "How coins work" below). Two devices never
  lose each other's purchases. On signing in, a guest's progress joins the account; on signing out, the device starts a
  new guest game.
- **Leaderboards** per level (the trophy on the title screen): the furthest distance of each signed-in player. The
  server times each run from the start lights and refuses distances the car couldn't drive in that time. A new best
  shows its place on the game-over screen.
- **Beating the leader**: the level's record stands on the road as a crowned flag with the leader's name. Driving past
  it sets off a fanfare, fireworks over the road and a "New leader!" banner with confetti, and the game-over screen
  says you are No. 1 (a guest who beats it is asked to sign in to keep the record).
- **Close to the record**: your own best stands under the distance. In the last kilometre to the level's record, the
  meters left to that one count down in gold in its place, and a message and a sound say when it begins. In a challenge
  it's the distance to beat that counts down, in the same way, and the level's record doesn't show. When the run ends,
  the card says how far it still was ("1,420 m to ali's record of 2,630 m"). Rules in `src/game/records.ts`.
- **Challenges** (the crossed swords on the title screen; a badge counts requests and news since you last looked).
  Dare a player to beat **your best on a level**: from the game over card (it picks the level just driven), from their
  name on the leaderboard (the swords next to it), from their profile, or by typing their username. They have 3 days to accept or decline; once they accept they get **24
  hours**, and every run of theirs on that level that the server counts goes towards it (Save and quit included). The
  first one past your distance wins; if none does in time, you win. The road shows the distance as a flag with your
  name, passing it sets off a "Challenge won!" banner, and the game over card says how it went. Nothing is paid or
  staked: a win adds to the winner's **count of challenges won**, at most 3 a day and one against the same rival (a
  win past that still shows as a win), and the count earns **badges** at 1, 5, 15, 30, 60 and 100 wins (bronze,
  silver, gold, platinum, diamond, legend). The challenges screen shows your count, your badges and the next one, and
  announces a new badge once; profiles show a player's count and badges, and leaderboards their best badge next to
  their name. One challenge at a time between two players, and 10 open ones at most. A player's level can be used while it is listed, and the player
  challenged can drive it during the challenge without opening it. Rules in `src/net/challengeRules.ts`; the server
  settles challenges when they are read (`server/src/challenges.ts`), so nothing has to watch the clock.
- **Players' levels** (the Levels screen has three tabs: Jaddeh, Players' and Mine). Signed-in players make levels
  in the editor: a place (any of the game's themes), hill height and length, bumps, a steady climb, gravity, speed
  bumps, mud and bridges, a road shape (seed), a name and a price to open (100 to 2,000 coins). A test drive tries the
  level first (no coins, bests or runs count). A new level **waits for an admin's approval** ("Waiting for approval" in
  Mine): until then only its maker sees and drives it, and a notification tells them what the admin decided. An approved
  level's name stays as it was approved. Players' levels are listed **top rated first** (average stars, pulled
  towards 3 until a level has a few votes) or newest; opening one costs its price, and **its maker gets half**. Players
  rate a level (1 to 5 stars) after driving it. The server does the buying: it takes the coins from the account's saved
  progress, and only at the price the player was shown (if the maker changed it meanwhile, the player sees the new
  price first). A player may have 30 levels and make 5 a day; they can hide their own levels. Admins
  can rename, unpublish or remove any, and stop a player from making more (admin panel, Jaddeh's pages): Mine says so.
  Bought and own levels are kept on the device, so they play offline too.
- **Reporting a level**: the flag on another player's level (in the lists; "Report" on a shared one) tells the admins
  that its name, its maker's name or something else about it is inappropriate. Guests can too; at most 10 an hour. The
  level stays as it is until an admin has looked at it (`server/src/level-checks.ts`). Cafe Bazaar and Myket ask games
  with content by players for both, the approval and the reports.
- **Makers' profiles**: a maker's name on a players' level (in the lists and on a shared level) opens their profile:
  when they joined, their listed levels best rated first, how often those were opened and played, and their average
  rating (`GET /api/race/creators/:id`). Mine has "Your profile", to see yours as others do.
- **Sharing**: makers share their listed levels (from Mine, their profile, and the notification that one was approved),
  and every player can share a run from the game over card, with the distance reached and its stars. Phones open their share
  sheet; elsewhere the link is copied. A link names the level and the distance to beat:
  `https://charehco.ir/jaddeh/l/u12?d=1500` (`src/links.ts`).
- **Opening a shared link**: an installed copy opens on the level's card (Android sends links under `/jaddeh/` to the
  web app added to the home screen). A browser shows a landing page, upright phones included: the level and the
  friend's distance, buttons for Cafe Bazaar and Myket ("Soon" until their addresses are filled in `STORES` in
  `src/links.ts`), and "Play online", which opens the level's card right there. A level the player hasn't unlocked
  can be driven **once for free** on each device; after that it unlocks as usual (players' levels need an account).
  For the Android app to open these links it needs an intent filter for `https://charehco.ir/jaddeh/l/`; the server
  already publishes `/.well-known/assetlinks.json` from `ANDROID_PACKAGE` and `ANDROID_SHA256`.
- **Welcome bonus**: a guest playing in a browser (not signed in, not an installed copy) gets **50% more coins** on
  the first run that earns any, once per device (`src/welcome.ts`); the game over card shows it, with the store
  buttons.
- **Coins for money** (the coin store: the + on the coins, anywhere): packs of 3,000 to 120,000 coins, bought in the
  Android app through **Cafe Bazaar** or **Myket**. The server checks each purchase with the store before adding the
  coins (see "Coins for money" below). The web game shows the packs but has no store.
- **Bug reports** ("Report a bug" on the title screen and in the pause menu, for signed-in players): what went wrong,
  with the level and the vehicle (the ones being played, unless the player picks others), or a general topic without
  either. An admin answers in the admin panel, and the answer comes back as a **notification**. At most 10 an hour; the
  lengths are in `src/net/reportRules.ts`.
- React menus and HUD over the Phaser canvas: title, garage, pause, game over, toasts, touch pedals, "rotate your phone" hint.
  On short screens (a phone held sideways) the menus switch to compact layouts: the level lists and the garage's
  catalog scroll up and down in smaller rows, the game over card has two columns, the sign-in form goes side by side. Screens under about 350 px tall zoom the menus out
  (`--ui-zoom`, set in `main.tsx`) instead of scrolling.
- **The opening**: a picture over the whole screen with the game's name in big letters and a line under it, from the first
  moment, while the game loads behind it. It stays long enough to read; a tap or a key goes on at once, and so does
  opening a shared link or an alert. It's written in `index.html`, which also works out the language.
- **As sharp as the screen**: the race is drawn in the screen's own pixels, up to 3 for each CSS pixel. A phone that can't
  keep up 50 frames a second with that gets a coarser picture by itself, in steps down to 2 (`src/game/quality.ts`).
- All art and sound are generated in code (Canvas 2D and Web Audio), except the take-off's sound: a recording of a real
  car, "Car peels off" by therisingorder (https://freesound.org/s/271337/), in the public domain (CC0). The only picture
  files are the app's icons and the opening's two pictures, which were made from the same art.

## Where things live

```
src/
  config.ts              title, scale (pixels per meter), camera framing
  bus.ts                 events between the React UI and the game
  storage.ts             saves on the device: the guest's, each signed-in account's copy (with the runs whose coins
                         the server hasn't counted yet), and the sound setting
  progress.ts            garage and level actions: buy/select car, buy upgrade, buy a finish, paint, unlock/select level
  links.ts               shared links: making and reading them, the stores' addresses, free runs from a link, sharing
  welcome.ts             a browser guest's welcome bonus
  opening/               takes the opening (in index.html) away once the game is ready; its pictures and its letters
  net/                   accounts: types.ts (the API, shared with the server), progress.ts (cleaning and merging
                         saves, shared with the server), wallet.ts (how coins are counted and charged, shared with
                         the server), session.ts (sign-in shared with Tarkib), sync.ts (cloud saves), runs.ts
                         (opening and finishing runs on the server), perks.ts (an admin's testing coins), levels.ts
                         (players' levels kept on the device), leader.ts (each level's record holder), challenges.ts and
                         challengeRules.ts (challenges between players, and their rules, shared with the server),
                         store.ts (coin packs, shared with the server), coins.ts (buying coins through the app's
                         store), google.ts ("Continue with Google"), api.ts
  telemetry.ts           live rpm, speed and gear for the dashboard
  App.tsx, ui/           menus, HUD, pedals, garage, levels (Levels.tsx) and the level editor (LevelEditor.tsx), coin
                         store (Coins.tsx), shared links (SharedLink.tsx, Share.tsx), players' profiles (Creator.tsx),
                         challenges (Challenges.tsx) and their badges (Badges.tsx), notifications
                         (Notifications.tsx), bug reports (Report.tsx), reporting a player's level (ReportLevel.tsx),
                         dashboard, start lights, account, leaderboard
  game/
    createGame.ts        Phaser setup (WebGL, falls back to Canvas)
    quality.ts           how sharp the race is drawn: the screen's pixels, fewer on a phone that's too slow for them
    records.ts           the one record a run goes for, and how far away it is
    takeoff.ts           the trick of the start lights: which pedals, and when
    scenes/RaceScene.ts  game loop: physics, camera, pickups, damage, bonuses
    world/track.ts       terrain from a seed (hills, climbs, bridges, difficulty stages) + coin, fuel and repair layout
    world/snow.ts        snow that comes with the distance: how hard it falls, how much lies, grip
    world/chunks.ts      streams 16 m chunks: ground physics, drawn hill, props, pickups
    car/carData.ts       brands, the vehicle types (CLASS = physics, BODY = look), old car ids, lookups
    car/models/          the models, a file per brand (bikes.ts has the motorcycles)
    car/paints.ts        paint colours and finishes, and a vehicle with a paint job
    car/upgrades.ts      upgrade list, prices, effects, garage stat bars
    car/Car.ts           chassis + wheels + suspension + motor (cars and bikes)
    car/gearbox.ts       automatic gearbox: rpm, torque curve, shift logic
    car/carDraw.ts       draws a car body and wheels from its drawing data (BodyStyle in carData.ts), game and garage
    car/bikeDraw.ts      draws a motorcycle and its rider, swingarm and fork
    car/carArt.ts        turns a vehicle into game textures
    levels.ts            the level list (place, theme, track, price, star goals), plus the players' levels in play
    userLevels.ts        players' levels: the editor's settings and limits, prices, and the level they make
    art/theme.ts         theme packs (sky, background layers, ground, props, gravity, grip, weather)
    art/backdrop.ts      sky, sun/moon, clouds, skylines, mountains, sea, islands, villages (+ level thumbnails)
    art/landmarks.ts     Azadi and Milad towers, Rasht's municipality, Si-o-se-pol, Naqsh-e Jahan, Persepolis
    art/weather.ts       rain, storms and sunny spells; wet-road grip
    art/snowfall.ts      falling snow, haze and whiteout (levels with snow)
    art/props.ts         scenery: lamps, buildings, palms, umbrellas, jungle trees, floating islands...
    art/propsIran.ts     plane trees, cypresses, orange trees, Judas trees, roses, flowering bushes, flower beds,
                         Tehran blocks, Gilan houses
    art/textures.ts      coins, fuel can, toolbox, trees, signs, start lights, particles; snow-capped copies
    audio/sound.ts       synthesised engine and sound effects, and the take-off's recording (peel-off.mp3)
android/                 the Android app (Capacitor): app/build.gradle (store flavors, signing, Myket's key)
  app/src/main/java/ir/charehco/jaddeh/
    MainActivity.java    full screen, the back button as Esc
    billing/             the AtlasBilling plugin: the queue of store calls, errors, recovering an owned purchase
  app/src/bazaar/        Cafe Bazaar's side of the plugin (Poolakey) and its permission
  app/src/myket/         Myket's side (Myket's billing library) and its permission
  app/src/test/          unit tests for the plugin (./gradlew testBazaarDebugUnitTest)
```

### Tuning

- **How each vehicle drives and what it costs:** the `cls` block of each model in `src/game/car/models/`
  (price, torque, top speed, grip, suspension, air control, fuel, health).
- **Upgrade prices and effects:** `upgradeCost` and `applyUpgrades` in `src/game/car/upgrades.ts`.
- **Gears:** `GEAR_RATIOS`, `BIKE_GEAR_RATIOS`, shift points and clutch time in `src/game/car/gearbox.ts`; each
  vehicle's `idleRpm`, `redline`, `gears` and `shiftTime` in its `cls` block.
- **Fuel can and toolbox spacing:** the end of `layout()` in `src/game/world/track.ts`.
- **How hard the road gets, and where:** `STAGES` in `src/game/world/track.ts` (the same for every level), how big each
  stage's hills are in `hills()` there, and the steepest climbs in `maxSlope()`.
- **Motorcycle control:** `WHEELIE_FROM`, `WHEELIE_CUT` and `BIKE_SPIN` in `src/game/car/Car.ts`.
- **Levels:** `LEVELS` in `src/game/levels.ts` (track seed, hill height, bumpiness, hill length, climb, bridges, mud,
  speed bumps, price, goals). Mud and bump sizes: `DIRT_EVERY`, `BUMP_HALF` and `BUMP_HEIGHT` in `track.ts`; mud grip:
  `MUD_GRIP` in `RaceScene.ts` and each vehicle's `mudGrip`.
- **The look and feel of a place:** the themes in `src/game/art/theme.ts` (colours, layers, landmarks, props, the
  near row of trees, gravity, grip, weather odds and wet grip, where the snow falls and lies).
- **Paint:** colours and finish prices in `src/game/car/paints.ts`; how each finish is drawn in `finishLayer` in
  `carDraw.ts`.
- **Coin packs:** `COIN_PACKS` in `src/net/store.ts` (the ids must match the products in both stores' panels; the
  stores set the real prices).
- **Players' levels:** the editor's ranges, prices and the maker's share in `src/game/userLevels.ts`; how many levels a
  player may make, and how "top rated" weighs few votes, in `server/src/userlevels.ts`.
- **The picture:** `MAX_DPR` and `MIN_DPR` in `src/config.ts`; how slow is too slow, in `src/game/quality.ts`.
- **Close to a record:** `RECORD_NEAR` in `src/game/records.ts`.
- **Take-off:** how fast the wheels spin, how long it lasts and how hard it pushes are the `SPIN_…` and `TAKEOFF_…` numbers
  in `src/game/car/Vehicle.ts`; how exact the player has to be, in `src/game/takeoff.ts`; its sound is
  `peel-off.mp3` in `src/game/audio/`, with `PEEL` (which part of it is what) and `PEEL_LEVEL` (how loud) in `sound.ts`.
- **Challenges:** the time to beat a distance, how long a request waits, how many wins count a day, how many
  challenges a player may have open, and the badges and the wins they take, in `src/net/challengeRules.ts`.

### Adding a level

Add an entry to `LEVELS` in `src/game/levels.ts` with a name, place, one of the themes and track numbers.
To make a new kind of place, add a theme in `theme.ts` (and any new props in `props.ts`, landmarks in `landmarks.ts`);
add it to `LEVEL_THEMES` in `userLevels.ts` too if players may build levels there.

### Adding a car or motorcycle

Add a model to its brand's file in `src/game/car/models/` (a new brand also goes in `BRANDS` in `carData.ts`): a class
(physics and price) and a body (wheel positions, collision outline and drawing data; a motorcycle uses the trail or
race frame and picks its colours). It shows up in the garage automatically. The admin panel will later create these
entries from an uploaded picture instead.

## How coins work

The server decides every account's coins, and the game shows a preview. The coin number in a save is never counted
(`PUT /api/race/save`, in `server/src/race-coins.ts`; the rules shared with the game are in `src/net/wallet.ts`).

- **Runs earn coins.** The game keeps each run it banks as a *claim* (a key made on the device, the level, vehicle,
  distance, coins picked up, stunt bonuses and how long the run took) until the server has counted it, and sends it with
  the next save. Each claim counts once.
  - A run the server opened at the start lights (`POST /api/race/runs`, signed in or as a guest) counts at most the
    coins on that level's road up to where it ended (the server lays the coins out from the level's seed with the
    game's own code, `coinPlaces` in `track.ts`), plus stunt bonuses of at most 60 coins a second and 3 a meter, on the
    server's clock. Its distance must be possible in that time, as for the leaderboards. If its finish never arrived,
    the save finishes it.
  - A run the server didn't see (driven offline) gets the same caps on the device's clock, and counts only within the
    **offline allowance: 70,000 coins in any 7 days** (`OFFLINE_ALLOWANCE`), about what a player who plays a lot earns.
    What doesn't fit waits on the device and counts later.
  - **Carrying a run on** for coins is part of its claim: where it had ended each time, which is what the price follows
    (`src/game/continues.ts`). The claim goes to the server once the run is over for good.
- **Buying** vehicles, upgrades, paint finishes and the game's levels happens on the device, offline too. The server
  charges whatever a save brings that it didn't have, at the game's prices; a save can't remove anything, so nothing is
  charged twice or refunded. When the account's coins can't pay for all of it, the server keeps what it can (vehicles
  first, then levels, upgrades and finishes, the cheapest first) and refuses the rest: the device takes those back and
  says so. Players' levels and coin packs are bought on the server directly.
- **Two devices:** a device that saved from an older copy is told to merge first; the answer also says which of its
  claims were counted already (an earlier save's answer may have been lost). Purchases from both devices are kept, by
  the rules in `src/net/progress.ts` (`mergeSave`); the coins are the server's. There is one free level pick: a second
  one, made on another device or as a guest, is locked again.
- **A guest joining an account:** a guest's runs are opened with a random id kept on the device, so on signing in they
  count like the account's own (offline ones within the allowance), and what the guest bought is charged then. The
  guest's own coin number is never added. Guests' runs the server saw are kept for 90 days.
- **Coins without a run:** what a device had from before the server kept the coins (December 2026), and the welcome
  bonus, come along as *carried* coins: up to 300,000 for an account in all, until 1 April 2027 (`CARRIED_ALLOWANCE`,
  `CARRIED_UNTIL`), and with the offline allowance after that.
- **Older versions of the game** (the app until 24 December 2026, a page left open) send only their own coin number. What
  it went up by counts from the runs they finished on the server, then within the two allowances (`countOldSave`).
- **On the device**, coins show at once: the server's balance, plus the runs it hasn't counted yet, minus what was bought
  since. Each save's answer brings the server's balance.
- Coins also come from coin packs, makers' shares, admins' gifts and testing coins, all added by the server. Every change
  is logged in `race_wallet_log`, and shown on the player's page in the admin panel.

What is left: someone who takes the game apart can still send made-up runs that pass these checks: 70,000 coins a week
without driving, or more with a program that opens runs on the server and waits as long as they'd take. Proving a run
would need a replay of its physics on the server.

## Coins for money

Coin packs are in-app products in the Android app, sold through **Cafe Bazaar** or **Myket**: one build per store,
since each store requires its own payment library. Create the products in both developer panels with the ids in
`COIN_PACKS` (`coins_3000` ... `coins_120000`), as consumable products.

The game talks to the store through a small Capacitor plugin the Android project provides, `AtlasBilling`
(`window.Capacitor.Plugins.AtlasBilling`, see `src/net/coins.ts` and `android/`), built on the store's library:
Poolakey 2.3.0 (`com.github.cafebazaar.Poolakey`) in the Bazaar build, Myket's billing library (`ir.myket:billing:2.3`)
in the Myket build. It has five methods:

| Method | Does |
|---|---|
| `info()` | `{ store: 'bazaar' \| 'myket', ready }`: this build's store, and whether its app is installed and signed in |
| `prices({ productIds })` | optional: `{ prices }`, the store's own price text for each product its panel has |
| `buy({ productId, payload })` | opens the store's payment screen; resolves `{ productId, purchaseToken, orderId? }`, rejects with code `cancelled` when the player backs out |
| `consume({ purchaseToken })` | consumes a purchase, so the pack can be bought again |
| `pending()` | `{ purchases }`: paid purchases not consumed yet |

A purchase goes: `buy` with the payload `atlas:<user id>` (the server only counts a purchase for the account that made
it), then `POST /api/race/purchases`, where the server asks the store's API whether the purchase is real and paid
(Bazaar: `BAZAAR_PACKAGE`, `BAZAAR_API_SECRET`; Myket: `MYKET_PACKAGE`, `MYKET_ACCESS_TOKEN`), adds the coins to the
saved progress once per purchase token, and answers with the new save. Only then does the app consume the purchase.
If the app closes in between, the next start sends the purchases from `pending()` again; counting is idempotent.
A purchase the store says is fake is refused for good; when the store can't be asked (a network or settings problem),
or its answer has no payload to check the account by, the server answers 503 and the app keeps the purchase to try
again later. Each check uses some of the store's daily API quota, so a player whose purchases the store turns down
10 times in a day has to wait until the next day. While the server has no keys for a build's store, or can't be
reached, the shop in the app says so and sells nothing, so nobody pays for coins that don't come. Purchases are listed
in the admin panel (Jaddeh's "Coins" page). For development, `RACE_TEST_PURCHASES=1` adds a test store that takes made-up
purchases, so the packs can be tried in the browser.

### The Android app

`android/` is a Capacitor 9 project around the game (app id `ir.charehco.jaddeh`, landscape, full screen). It has two
product flavors, `bazaar` and `myket`: the same app, each with its own store's library and permission. It shows the
game's app build: `npm run build:app` builds into `dist-app/` with vite's `app` mode, which serves the game from the
app's own files (no `/jaddeh/` base, no service worker) and calls the server at `VITE_API_URL` from `.env.app`
(`https://charehco.ir`). Android's back button works as Esc (pause, close a menu); on the title screen it
leaves the game.

It needs Node 24 or later (Capacitor 9's tools), JDK 21 and the Android SDK with platform 37: point `ANDROID_HOME` at
the SDK, or write `sdk.dir=/path/to/sdk` in `android/local.properties` (git ignores it). From the root of JLB3Match:

```bash
npm run android:sync -w games/race
cd games/race/android
./gradlew assembleBazaarDebug assembleMyketDebug
```

`android:sync` builds the app copy and copies it into the Android project (`npx cap sync android`). Run it after every
change to the game: Gradle packs whatever copy is there. The APKs land in `android/app/build/outputs/apk/<flavor>/debug/`;
`./gradlew installBazaarDebug` (or `installMyketDebug`) puts one on a phone connected with USB debugging, and
`adb logcat -s AtlasBilling` shows what the plugin says.

**Signing.** Both stores' builds are signed with the game's own key, always the same one: a store takes an update only
with the key of the version before it. On the Windows computer that builds the app, after the release build below:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File games\race\android\sign.ps1
```

The first time, `sign.ps1` asks for a password and makes the key (`jaddeh-key\jaddeh.p12` in the home folder, alias
`jaddeh`). After that it asks for that password, signs the unsigned release builds and checks them: the build to upload
is `jaddeh-bazaar-<version>.apk` (or `jaddeh-myket-<version>.apk`), next to the unsigned one. The password isn't written
anywhere. Keep copies of the key's folder in other places, and the password on paper: without them the game can never be
updated.

Elsewhere, Gradle can sign while it builds, with the same key in `android/keystore.properties` (git ignores it):

```properties
storeFile=/path/to/jaddeh.p12
storePassword=...
keyAlias=jaddeh
keyPassword=...
```

**Myket's key.** Myket's library checks each purchase's signature with the app's RSA public key from the Myket panel.
Give it to Gradle as `myketRsaKey`: in `android/gradle.properties` (it's a public key, so it may be committed), in
`~/.gradle/gradle.properties` or as `-PmyketRsaKey=...`. A Myket release build won't build without it, and no build
takes a key that isn't an RSA public key. A debug build without it still opens Myket's payment screen, but Myket's
library then can't list the purchases already owned, so `pending()` fails.

**Releases.** Raise `versionCode` (and `versionName`) in `android/app/build.gradle` for every upload, run
`npm run android:sync -w games/race` (without `VITE_API_URL` in the shell), then
`./gradlew assembleBazaarRelease assembleMyketRelease`, and sign both. They land in
`app/build/outputs/apk/<flavor>/release/`. Upload the bazaar one to Cafe Bazaar and the myket one to Myket, never the
other way round. Try the signed build on a phone first: release builds are shrunk (R8), debug builds aren't.

**What the stores look for in the app.** The privacy text (`src/ui/Privacy.tsx`) is on the account card, and accepted
with the tap that makes an account; keep it true to what the server stores. The app's name on the phone matches the
store's page: `Jaddeh`, and `جاده` on a phone set to Persian (`res/values-fa`). The launcher icon is the stores' logo, in
two layers: `ic_launcher_sky.xml` behind, `ic_launcher_foreground.png` in front.

### Setting up the stores

**Cafe Bazaar**, in the Pishkhan developer panel:

1. Add the app with the package name `ir.charehco.jaddeh` and upload the signed bazaar APK. Choose "free" (that can't be
   changed later) and tick in-app payment.
2. Add the five coin packs as in-app products, with the ids in `COIN_PACKS` and their prices in Rial (ten times the
   Toman). An id can't be changed or deleted, and a price above 1,000,000 Rial has to be allowed by Bazaar first (an email
   to developers@cafebazaar.ir). The app only offers the packs the panel has, so the dearer ones can come later. At a
   price of 0 a purchase can be tried before the game is published.
3. On the app's "API پیشخان بازار" page, make an API secret for the server (`BAZAAR_API_SECRET`, with
   `BAZAAR_PACKAGE=ir.charehco.jaddeh`), and restart the server. The shop opens in the app then.

The app needs no key from Bazaar: Poolakey doesn't check purchases on the phone (`SecurityCheck.Disable`), since the
server checks each one with Bazaar.

**Myket**, in the Myket developer panel:

1. Add the app with the package name `ir.charehco.jaddeh` and upload the signed myket APK.
2. Add the same five products with the same ids.
3. Copy the app's RSA public key for in-app billing into `myketRsaKey`, and the access token for checking purchases
   into the server's `MYKET_ACCESS_TOKEN`.

**The server** needs, in its `.env` (see `.env.example` in JLB3Match):

```bash
BAZAAR_PACKAGE=ir.charehco.jaddeh
BAZAAR_API_SECRET=...           # from Pishkhan
MYKET_PACKAGE=ir.charehco.jaddeh
MYKET_ACCESS_TOKEN=...          # from the Myket panel
CORS_ORIGINS=https://localhost  # the app: Capacitor serves the game from https://localhost
```

A store whose two values are empty is off: the server answers its purchases with 503 and the app keeps them for later.
While the server runs with `ADMIN_ONLY=1`, the app can't use it, because the admin's sign-in is a cookie that only the
server's own pages carry. Try the app against a local server until the games open.

### Trying the app

With a phone connected (USB debugging), from the root of JLB3Match:

```bash
PORT=3555 CORS_ORIGINS=https://localhost npm run dev:memory
adb reverse tcp:3555 tcp:3555
VITE_API_URL=http://localhost:3555 npm run android:sync -w games/race
cd games/race/android && ./gradlew installBazaarDebug
```

Run the server in its own terminal, and use `installMyketDebug` for the Myket build. `adb reverse` makes the phone's
`localhost:3555` the computer's. Debug builds may call plain http on localhost; release builds only call https. Sign in
and open the coin store: when the store answers, it shows the packs the store's panel has, with the store's own prices;
otherwise all of them, with their `priceToman`. Bazaar needs its app installed and signed in; Myket also takes payments
on its website, without its app. A purchase counts only when the app and its products are in that store's panel and the
server has that store's settings; a local server can have them too (`BAZAAR_PACKAGE=... BAZAAR_API_SECRET=... PORT=3555
...`). The payment is real, so try the smallest pack. It shows up in the admin panel on Jaddeh's "Coins" page. Sync
again without `VITE_API_URL` before a release build: the app keeps the server address it was last synced with.

## Roadmap

1. ~~Driving prototype~~
2. ~~Garage: car classes, buying cars, upgrades; themes (city, seaside, desert, jungle, sky) and level select~~
3. ~~Accounts, cloud saves and leaderboards, on the games server shared with Tarkib; the server decides the coins~~
   (see "How coins work"). Still to do: continuing a run later from where it was left, and checking runs by replaying
   their physics on the server.
4. ~~Players' levels: editor, ratings, prices and the maker's share; coin packs through Cafe Bazaar and Myket~~.
   Still to do: the SMS vendor for sign-in codes, and the first uploads to the two stores.
5. Admin panel: car body editor (upload picture, place wheels, set outline).
6. Content (countries and cities), polish, Android/iOS builds with Capacitor.
