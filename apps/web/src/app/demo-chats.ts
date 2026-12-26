import type { Provider } from '@yapshelf/core/schema';

export interface DemoConversation {
  key: string;
  provider: Provider;
  title: string;
  daysAgo: number;
  model?: string;
  /** Alternating turns, starting with the user. */
  turns: string[];
}

export const DEMO_CONVERSATIONS: DemoConversation[] = [
  {
    key: 'trail-data-model',
    provider: 'chatgpt',
    title: 'Trail app data model',
    daysAgo: 41,
    model: 'gpt-4o',
    turns: [
      'I am building a small offline-first app for weekend trail runs. What should the data model look like for routes, runs and waypoints?',
      'A simple model that will grow well:\n\n- **Route**: id, name, distance, elevation gain, the track itself.\n- **Run**: id, route id, start time, duration and the recorded track.\n- **Waypoint**: id, route id, position, label (water, junction, viewpoint).\n\nFor a first version, store routes as GPX files on disk and keep only an index in the app. GPX is the format every watch and mapping tool understands so import and export come for free.',
      'Would that make it hard to search routes by distance or elevation later?',
      'Yes, somewhat. You would have to parse every file or keep the derived numbers in the index and keep them in step with the files. If search matters, a database is the better home for routes.',
    ],
  },
  {
    key: 'offline-storage',
    provider: 'claude',
    title: 'Offline route storage',
    daysAgo: 30,
    turns: [
      'Revisiting storage for the trail app. Should routes live as GPX files or in the database? I want to filter by distance and elevation.',
      'Given the filtering you want, the database should be the source of truth. Keep routes in SQLite and export GPX on demand. Store the track as an encoded polyline, with distance and elevation gain in their own columns so you can index them.\n\nWhen someone shares a route, generate the GPX at that moment. You lose nothing and search stays fast.',
      'And importing GPX from my watch?',
      'Parse it once on import, compute distance and elevation gain and write a row. Keep the original file name in a column if you want to show where it came from.',
    ],
  },
  {
    key: 'map-tiles',
    provider: 'claude',
    title: 'Offline map tiles',
    daysAgo: 24,
    turns: [
      'Which map library should I use for offline maps in the trail app?',
      'MapLibre GL is a good fit: open source, vector tiles and it can read tiles from a local file. Use MapLibre GL with vector tiles packaged as PMTiles for the regions you run in.\n\nThe open question is how much to cache. A whole country at trail zoom levels can be several gigabytes; a 30 km radius around home is usually a few hundred megabytes.',
      'I will start with one region and measure.',
    ],
  },
  {
    key: 'pace-bug',
    provider: 'chatgpt',
    title: 'Pace calculation bug',
    daysAgo: 9,
    model: 'gpt-4o',
    turns: [
      'My pace sometimes shows as 4:60 per km. Here is the code:\n\n```ts\nconst min = Math.floor(secPerKm / 60);\nconst sec = Math.round(secPerKm % 60);\n```',
      'The seconds are rounded after the minutes are taken so 299.6 seconds becomes 4 minutes and 60 seconds. Round the total seconds once, then split into minutes and seconds:\n\n```ts\nconst total = Math.round(secPerKm);\nconst min = Math.floor(total / 60);\nconst sec = total % 60;\n```',
      'That fixed it, thanks.',
    ],
  },
  {
    key: 'countertops',
    provider: 'claude',
    title: 'Countertops: quartz or marble',
    daysAgo: 20,
    turns: [
      'We cook a lot, with lemons and red wine. Quartz or marble for the kitchen countertops?',
      'Marble is beautiful but etches with acid and stains easily so it will show lemon juice and wine within weeks. Quartz is non-porous, needs no sealing and resists stains. For a kitchen that is cooked in every day, choose quartz; if you love the look of marble, pick a quartz with a marble-like vein.',
      'Quartz it is. Any downside?',
      'It does not like direct heat so use trivets for hot pans and seams can be more visible than in natural stone.',
    ],
  },
  {
    key: 'electrical',
    provider: 'chatgpt',
    title: 'Induction hob wiring',
    daysAgo: 15,
    model: 'gpt-4o',
    turns: [
      'We are replacing a gas hob with induction. What should I ask the electrician?',
      'Ask whether the hob needs a dedicated circuit and what rating, since most full-size induction hobs draw far more than a normal socket circuit allows. Also ask about the condition of the consumer unit and whether the cable run from the board is long enough to need a thicker cable. Get the answers in writing with the quote.',
    ],
  },
  {
    key: 'kitchen-budget',
    provider: 'chatgpt',
    title: 'Kitchen budget breakdown',
    daysAgo: 6,
    model: 'gpt-4o',
    turns: [
      'Help me split a kitchen budget: cabinets, countertops, appliances, electrics, labour and a contingency.',
      'A common split for a mid-range renovation: cabinets 35%, labour 20%, appliances 15%, countertops 10%, electrics and plumbing 10% and keep 10% as contingency. Hold the contingency back until the walls are open, because that is when surprises appear.',
      'Can the existing extractor duct be reused?',
      'Possibly, if it runs to the outside and is wide enough for the new hood. Check the diameter against the hood’s specification; a narrower duct makes the hood loud and weak.',
    ],
  },
  {
    key: 'rust-lifetimes',
    provider: 'claude',
    title: 'Rust lifetimes, finally',
    daysAgo: 12,
    turns: [
      'I keep fighting the borrow checker over lifetimes. What is a lifetime annotation actually doing?',
      'A lifetime annotation describes how long references must stay valid; it does not change how long values live. When you write `fn longest<\'a>(x: &\'a str, y: &\'a str) -> &\'a str`, you are promising the result will not outlive either input. The compiler checks the promise; it never extends anything.',
      'So the fix is usually to change ownership, not to add annotations?',
      'Often, yes. If the compiler complains, ask who owns the data and whether it should be returned as an owned `String` instead of a borrowed `&str`.',
    ],
  },
  {
    key: 'rust-errors',
    provider: 'chatgpt',
    title: 'Error handling: thiserror or anyhow',
    daysAgo: 5,
    model: 'gpt-4o',
    turns: [
      'Should I use thiserror or anyhow for errors in my Rust project?',
      'Both, in different places. Use thiserror in libraries and anyhow in binaries. Libraries should expose typed errors that callers can match on; applications mostly need to add context and report, which is what anyhow is for.',
    ],
  },
  {
    key: 'lisbon',
    provider: 'claude',
    title: 'Lisbon weekend itinerary',
    daysAgo: 3,
    turns: [
      'Plan a relaxed two-day weekend in Lisbon. We like walking, small museums and good food, not queues.',
      'Day one: Alfama in the morning before it gets busy, lunch near the castle, then the tile museum in the afternoon. Day two: tram or walk to Belém early, then the LX Factory area for lunch and an evening viewpoint at Senhora do Monte. Book the tile museum online; the rest needs no tickets.',
    ],
  },
  {
    key: 'sourdough',
    provider: 'chatgpt',
    title: 'Sourdough hydration maths',
    daysAgo: 1,
    model: 'gpt-4o',
    turns: [
      'My recipe is 500 g flour, 350 g water and 100 g starter at 100% hydration. What is the real hydration?',
      'Count the starter’s flour and water too: 50 g of each. That is 400 g water over 550 g flour, about 72.7% hydration, not the 70% the recipe suggests.',
    ],
  },
  {
    key: 'watch-import',
    provider: 'gemini',
    title: 'Importing runs from a watch',
    daysAgo: 35,
    turns: [
      'My watch exports each run as a GPX or a FIT file. What should the trail app do with them on import?',
      'Read the track once, work out distance, elevation gain and moving time and store the run with its route. GPX is plain XML and easy to read; FIT is smaller and carries heart rate so support GPX first.\n\nMatch an imported run to a saved route by its start point and distance and ask when two routes are close.',
      'And if I import the same file twice?',
      'Keep a fingerprint of the file: its start time and distance are enough. If a run with that fingerprint exists, skip it and say so.',
    ],
  },
  {
    key: 'offline-maps-others',
    provider: 'perplexity',
    title: 'How trail apps store offline maps',
    daysAgo: 43,
    turns: [
      'How do trail running apps usually store maps for offline use?',
      'There are two common ways. Raster tiles are ready-made pictures: simple to draw but large and blurry between zoom levels. Vector tiles hold the shapes and are drawn on the phone: much smaller for the same region, sharp at every zoom and they can be styled for trails.\n\nFor a region you download once, vector tiles in a single file are the usual choice.',
    ],
  },
  {
    key: 'battery',
    provider: 'grok',
    title: 'GPS battery drain on long runs',
    daysAgo: 18,
    turns: [
      'Recording a three-hour trail run eats half my battery. What can the app do about it?',
      'Take a GPS point every few seconds, not every second and pause the map while the screen is off. Most of the battery goes to the screen and to reading the position too often.\n\nOn a trail, a point every 3 to 5 seconds still gives a good track. Offer it as a setting for long runs.',
      'Are the elevation numbers still right then?',
      'Slightly and mostly for the better: fewer points means less noise to add up as climbing.',
    ],
  },
  {
    key: 'elevation-gain',
    provider: 'deepseek',
    title: 'Elevation gain looks too high',
    daysAgo: 14,
    turns: [
      'The app says 640 m of elevation gain for a run where my watch says 480 m. Why?',
      'GPS height jumps by a few metres from point to point and adding every small rise counts that noise as climbing. Smooth the heights first, then count a climb only when it passes a threshold of about 3 m.\n\nIf the watch has a barometer, trust its heights over GPS.',
      'With a 3 m threshold I get 491 m. Good enough.',
    ],
  },
  {
    key: 'cabinet-layout',
    provider: 'copilot',
    title: 'Layout for a narrow kitchen',
    daysAgo: 88,
    turns: [
      'The kitchen is 2.1 m wide and 4 m long. One run of cabinets or two?',
      'Two runs of cabinets leave about 90 cm between them, which works for one cook and is tight for two. Put the hob and sink on the same side with at least 60 cm of countertop between them and the fridge at the end nearest the door.\n\nIf two of you cook together, take one full run and a shallow 35 cm run opposite.',
    ],
  },
  {
    key: 'extractor',
    provider: 'perplexity',
    title: 'Extractor hood: ducted or recirculating',
    daysAgo: 17,
    turns: [
      'For an induction hob, is a recirculating extractor hood good enough or do I need a duct to the outside?',
      'A ducted hood takes steam and smells out of the kitchen and is quieter for the same effect. A recirculating hood filters grease and some smell and puts the moist air back so it needs a window you will open and charcoal filters you will replace.\n\nIf a duct is already there, use it when its diameter fits the hood.',
    ],
  },
  {
    key: 'tiles',
    provider: 'gemini',
    title: 'Backsplash tiles behind a hob',
    daysAgo: 10,
    turns: [
      'What works as a backsplash behind an induction hob, next to quartz countertops?',
      'Glazed ceramic tiles are the easy answer: they take heat, wipe clean and cost little. Use a grey grout, since white grout behind a hob does not stay white. A slab of the same quartz looks calmer but keep it away from direct heat.',
    ],
  },
  {
    key: 'rust-cli',
    provider: 'claude',
    title: 'Command-line arguments in Rust',
    daysAgo: 61,
    turns: [
      'I want to write a small command-line tool in Rust that renames photos by date. How do people read arguments?',
      'Use clap with its derive feature: you describe the arguments as a struct and it writes the parsing, the help text and the errors.\n\n```rust\n#[derive(clap::Parser)]\nstruct Args {\n    /// Folder with the photos\n    folder: std::path::PathBuf,\n    /// Show the new names without renaming\n    #[arg(long)]\n    dry_run: bool,\n}\n```\n\nStart with the dry run. You will be glad you did.',
      'Should the struct own the path or borrow it?',
      'Own it. Arguments live as long as the program so an owned `PathBuf` keeps lifetimes out of your way.',
    ],
  },
  {
    key: 'rust-traits',
    provider: 'deepseek',
    title: 'Traits or enums in Rust',
    daysAgo: 8,
    turns: [
      'When do I use a trait and when an enum in Rust?',
      'Use an enum when you know every case and want the compiler to check that you handled them all. Use a trait when others should be able to add cases or when you want to write one function for many types.\n\nFor the photo tool, the kinds of date you can find are a fixed list so an enum fits.',
    ],
  },
  {
    key: 'half-plan',
    provider: 'chatgpt',
    title: 'Ten weeks to a half marathon',
    daysAgo: 74,
    model: 'gpt-4o',
    turns: [
      'I run 20 km a week and want to run a half marathon in ten weeks. What does a sensible plan look like?',
      'Three runs a week are enough: an easy run, a run with some tempo in it and a long run at the weekend. Let the long run grow by one or two kilometres a week, from 10 to 18, with an easier week every fourth.\n\nTaper in the last ten days: keep the rhythm, halve the distance.',
      'Can the long run be on trails?',
      'Yes and your legs will thank you. Go by time instead of pace, because climbing makes the pace meaningless.',
    ],
  },
  {
    key: 'lisbon-race',
    provider: 'perplexity',
    title: 'Lisbon half marathon: route and start',
    daysAgo: 11,
    turns: [
      'What should I know about running a half marathon in Lisbon? Mainly the route and getting to the start.',
      'Races along the river are flat and exposed so expect wind and sun and carry water even in autumn. The start is often on the other side of the river from the finish: check how you get there the evening before and leave earlier than feels necessary.\n\nCollect your number the day before. There is rarely time in the morning.',
    ],
  },
  {
    key: 'race-day',
    provider: 'claude',
    title: 'What to eat before a half marathon',
    daysAgo: 7,
    turns: [
      'What should I eat the evening before and the morning of a half marathon?',
      'Nothing new. The evening before, a normal dinner with more carbohydrates than usual: pasta, rice or potatoes and little fat. In the morning, eat two to three hours before the start: bread with honey or a banana and water.\n\nDuring the race, a gel at 8 and at 14 km is plenty if you have tried it on a long run.',
      'And after?',
      'Something salty, something with protein and a long lunch.',
    ],
  },
  {
    key: 'lisbon-food',
    provider: 'gemini',
    title: 'Where to eat in Alfama',
    daysAgo: 4,
    turns: [
      'We want a long lunch in Alfama after the race. Not a tourist trap.',
      'Walk two streets away from the tram line and look for a short menu, handwritten, with grilled fish of the day. Lunch is served until about three. Order the fish, a salad and the house wine and ask what is left of the desserts.\n\nBook if you are more than four.',
    ],
  },
  {
    key: 'packing',
    provider: 'copilot',
    title: 'Packing for a running weekend',
    daysAgo: 2,
    turns: [
      'Make me a packing list for a weekend in Lisbon with a half marathon on Sunday. Hand luggage only.',
      'For the race, in your hand luggage and never in the hold: shoes, socks, shorts, shirt, number belt, gels, plasters. For the city: comfortable shoes for the hills of Alfama, a light jacket for the evening, sunscreen.\n\nWear the running shoes on the plane if space is short.',
    ],
  },
  {
    key: 'starter',
    provider: 'claude',
    title: 'Keeping a sourdough starter alive',
    daysAgo: 130,
    turns: [
      'My sourdough starter smells sharp and has liquid on top. Is it dead?',
      'No, it is hungry. The liquid is alcohol from yeast that ran out of flour. Pour it off, keep a spoonful and feed it equal weights of flour and water twice a day until it doubles within six hours.\n\nIf you bake once a week, keep the starter in the fridge and feed it the evening before.',
    ],
  },
  {
    key: 'oven',
    provider: 'chatgpt',
    title: 'Baking bread in a Dutch oven',
    daysAgo: 110,
    model: 'gpt-4o',
    turns: [
      'Why does bread baked in a Dutch oven get a better crust?',
      'The lid keeps the steam from the dough around the loaf so the crust stays soft long enough for the bread to rise. Then you take the lid off and the dry heat makes it crisp.\n\nHeat the pot for 30 minutes at 250 °C, bake 20 minutes with the lid and 20 to 25 without, at 230 °C.',
    ],
  },
  {
    key: 'flat-loaf',
    provider: 'gemini',
    title: 'Why the loaf came out flat',
    daysAgo: 13,
    turns: [
      'My sourdough loaf spread out flat instead of rising. The crumb is dense with a few big holes.',
      'A few big holes in a dense crumb point to dough that was not fermented long enough. Give the first rise more time: until the dough has grown by half and wobbles when you move the bowl, whatever the clock says.\n\nAt 75% hydration, shape it twice, with a rest in between so the loaf can hold itself up.',
      'The kitchen is only 18 °C.',
      'Then the first rise can take eight hours or more. An oven with just the light on is a warm place for dough.',
    ],
  },
];
