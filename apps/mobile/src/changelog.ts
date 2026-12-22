/**
 * What's new, newest first. The home page shows the top entry.
 * Add one with every feature you ship, and the app's version follows it.
 */
export type Release = { version: string; date?: string; changes: string[] };

export const CHANGELOG: Release[] = [
  {
    version: '1.26',
    date: '2026-12-22',
    changes: [
      'Outfit ideas skip what you wore the last few days, and bring back pieces you forgot about',
      'Pieces you wore together count as a strong like',
      "The ideas don't repeat the same top or bottom, so Shuffle gives real choices",
      "Work pieces on weekdays, relaxed ones at the weekend (Me → Today's outfit)",
      'Tick "☔ Not for rain" on suede shoes and the like: rainy days leave them home',
      'Smarter matching that finds the best pairs even in a big closet',
    ],
  },
  {
    version: '1.25',
    date: '2026-12-20',
    changes: ['Each person can keep up to 500 photos, so the Pis never run out of space'],
  },
  {
    version: '1.24',
    date: '2026-12-20',
    changes: [
      'Smaller text on outfit cards, so you see more of the outfit',
      'Tap an outfit to see it big',
      'Fixed: theme photos now fill the banner and the background on a computer',
    ],
  },
  {
    version: '1.23',
    date: '2026-12-20',
    changes: ['Outfit cards can all look the same in your own theme: Me → Theme → Outfit cards'],
  },
  {
    version: '1.22',
    date: '2026-12-20',
    changes: [
      '9 new whole-look themes: their own fonts, card shapes and buttons, not just colours',
      'Photo themes: a picture banner on the home page, or the picture behind every screen (Me → Theme)',
      'Outfit cards dress for their vibe: sporty, date night, party, work or summer outfits get a matching look',
    ],
  },
  {
    version: '1.21',
    date: '2026-12-20',
    changes: [
      'Invite friends: make a one-time code on the Friends page',
      'Pick your morning outfit time; it follows your time zone',
      'Fix: no more surprise log-outs when several screens load at once',
      'Big closets load faster, and the storage panel counts cut-outs',
    ],
  },
  {
    version: '1.20',
    date: '2026-12-20',
    changes: [
      'Optional warmth on items: light tops stay home on cold days, and a swingy day brings a layer',
      'Optional pattern on items: one pattern per outfit, like a leopard top with plain basics',
      '👎 on an idea: it learns what you don’t like',
      'Gold details go with gold, silver with silver',
    ],
  },
  {
    version: '1.19',
    date: '2026-12-20',
    changes: ['Names are optional: leave it empty and the item is called by its colour and kind, like “Navy top”'],
  },
  {
    version: '1.18',
    date: '2026-12-20',
    changes: [
      'Smarter outfit ideas: one style per outfit (no gym tops with suit trousers), tonal looks, at most one accent colour',
      'Ideas learn from the outfits you save and favourite',
      'Smaller outfit cards, two on a phone',
    ],
  },
  {
    version: '1.17',
    date: '2026-12-20',
    changes: ['“Cut out again by AI” in Edit: a fresh AI cut-out over an old or hand-brushed one'],
  },
  {
    version: '1.16',
    date: '2026-12-20',
    changes: [
      'Outfit cards look like a flat-lay: pieces overlap and lie at a slight angle',
      'Turn pieces in Build your own with ↺ and ↻',
    ],
  },
  {
    version: '1.15',
    date: '2026-12-20',
    changes: ['Fix: your hand cut-out now shows after you save, instead of the old one'],
  },
  {
    version: '1.14',
    date: '2026-12-20',
    changes: ['Today’s outfit for the weather on the home page, under Recently added, with Shuffle and Save'],
  },
  {
    version: '1.13',
    date: '2026-12-20',
    changes: [
      'Photos from “Many photos” wait as drafts until you fill in every detail, so nothing lands in the wrong section',
    ],
  },
  {
    version: '1.12',
    date: '2026-12-20',
    changes: [
      'Cut out by hand in Add or Edit: brush away the background, starting from the AI’s cut-out',
      'This “What’s new” card',
    ],
  },
  {
    version: '1.11',
    date: '2026-12-20',
    changes: [
      'Pack for a trip: an outfit for each day’s forecast and one list to pack',
      'Build your own outfit: drag your cut-outs onto the board',
      'A progress card while many photos upload',
    ],
  },
  {
    version: '1.10',
    date: '2026-12-20',
    changes: ['Cut-outs take 10 times less space', 'The Pis use less memory and CPU'],
  },
  { version: '1.9', date: '2026-12-20', changes: ['Add many photos at once; cut-outs wait until the Pi is free'] },
  {
    version: '1.8',
    date: '2026-12-20',
    changes: ['Colours are picked from the photo when you leave them empty', 'Outfits look like a flat-lay collage'],
  },
  {
    version: '1.7',
    changes: ['Choose to remove the background when adding or editing', 'Today’s weather on the home page'],
  },
  { version: '1.6', changes: ['Admin panel: everyone’s closets, disk space and health'] },
  {
    version: '1.5',
    changes: ['Install the app on your Home Screen', 'Morning outfit notification', 'Nightly backups'],
  },
  { version: '1.4', changes: ['Outfit of the day for your city’s weather'] },
  { version: '1.3', changes: ['Background removal', '“I wore this today”', 'Friends and their closets'] },
  { version: '1.2', changes: ['Outfit ideas: for any day, an occasion, or built around one piece'] },
  { version: '1.1', changes: ['Soft new look with four themes'] },
  { version: '1.0', changes: ['Your closet: photos, sections, colours, seasons and search'] },
];

export const VERSION = CHANGELOG[0].version;
