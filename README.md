# Hoist

**Play: https://michaeltony6.github.io/hoist/**

A flag hangs on the mast as undyed cloth. Guess any flag, and every part that has the same color in the same place gets colored in. Keep guessing until you can name it.

- A new flag every day, with a streak, a calendar of earlier days and a result you can share
- Three short practice levels on the first visit
- Two versions to pick from: matching parts show their real colors, or just turn green
- Free play with famous flags, all countries, or all 255 flags, by region, mostly ones you haven't found yet
- Flags that look the same count for each other: say Romania for Chad, or Monaco for Indonesia
- A search that knows other names and forgives typos. It shows each flag beside its name, or only names if you'd rather play from memory
- Challenge links: send a friend the flag you just found, without giving it away
- Four hints, distance and direction, the flag's true proportions if you want them, and a tap on the gray cloth shows which colors are ruled out there
- An atlas of every flag, which fills up as you find them
- Works on phones and laptops, in light and dark, and without a connection once visited

Progress is kept in the browser. There are no accounts, ads or analytics.

## What is where

`site/` is the whole game: plain HTML, CSS and JavaScript with no build step.

| File | What it does |
| --- | --- |
| `index.html`, `style.css` | the page and its look |
| `game.js` | rules, practice levels, saving, sharing, atlas |
| `match.js` | draws flags to a canvas and compares colors with CIEDE2000; under 18 counts as the same |
| `scene.js` | the harbor, and the signal flags that spell a solved name |
| `sw.js` | keeps the game playable offline |
| `places.json` | 255 places, one per line (built, not edited by hand) |
| `f/<code>.svg` | 255 flags (built, not edited by hand) |

## Working on it

Any static server will do:

```bash
python3 -m http.server --directory site
```

The tools need Node, Google Chrome and `puppeteer-core` (or set `PUPPETEER` to a copy of it):

```bash
npm install --no-save puppeteer-core
```

| Tool | What it does |
| --- | --- |
| `node tools/check.cjs [folder]` | plays every mode in headless Chrome and saves screenshots to the folder; `--only name,name` runs some of it, `--url` checks a live copy |
| `node tools/webkit.cjs [folder]` | plays the main paths in WebKit, the engine behind Safari and every iPhone browser (needs a Mac with `swiftc`) |
| `node tools/images.cjs` | redraws the icons and the link preview |
| `tools/deploy.sh "message"` | stamps a release, runs the checks, and publishes `site/` to the `gh-pages` branch |

## Rebuilding the flags and facts

Download into a new, empty folder `<dl>`:

- `<dl>/data/want.txt`: one flag code per line
- `<dl>/flags/<code>.svg` from `https://flagcdn.com/<code>.svg` for each code
- `<dl>/data/countries.json` from `https://cdn.jsdelivr.net/npm/world-countries/dist/countries.json`

Then:

```bash
python3 -I tools/build.py <dl> site
node tools/analyse.cjs
```

`build.py` rebuilds every SVG from a list of allowed elements, attributes and values, and stops at anything else, so no script or outside reference can get in. It also holds the hand-written notes and corrections. `analyse.cjs` finds each flag's closest look-alikes, measured the way the game does it, and groups the flags the game can't tell apart.

## Choices worth knowing

- The daily flag comes from 197 countries and observer states in a fixed shuffled order. Day 1 was December 8, 2026, and the day changes at midnight local time. Changing the list of countries or the shuffle would change every daily flag, so `check.cjs` guards against it.
- Every hidden flag hangs at 2:3, so its outline gives nothing away. Switching on Proportions hangs it at its true shape. Guesses are stretched to the hidden flag's shape before comparing, so the percentages barely depend on the switch (never more than two points apart in 6,120 comparisons).
- Two flags count as the same only if every part matches, both ways, at the size the game compares, whatever their true proportions. That makes six groups: Chad and Romania, Indonesia and Monaco, and the territories that fly the flag of Norway, France, Australia or the United States. Those territories are never the hidden flag. The next closest pair, the Netherlands and Paraguay, shares 98.8% and stays apart.
- Notes in the atlas cover recent changes, disputed flags, and territories shown with a local rather than an official flag.

## Credits

- Flag drawings: [Flagpedia](https://flagpedia.net)
- Country facts: adapted from [mledoze/countries](https://github.com/mledoze/countries) under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). `site/places.json` is available under the same license.
- Lettering: Saira and Saira Stencil One, from Google Fonts
