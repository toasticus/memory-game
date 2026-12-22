# Memory Game

A personal morning workout for remembering people: put a name to a face fast, and recall a name from what you know about someone. It's an installable web app (PWA) that works offline, with all progress stored on the phone.

## Run it

```
npm install
npm run dev        # local dev server
npm test           # unit tests and the identity-bank rule checker
npm run build      # production build in dist/
```

Every push to `main` builds and deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## What's in the first playable

- Today's menu with checkmarks and labels, the Party meter and lifetime points
- Meet: face, name, job and where you met, a region picker (USA, Philippines) and an emoji memory hook
- Face to Name Sprint (10 faces, typed answers, misspellings forgiven, last-name bonus)
- Facts to Name (clues one at a time, the face as the last clue, fewer clues = more points)
- Rewards: color schemes and background patterns unlocked by lifetime points
- The menu-to-activity transition from the approved mock-ups
- Stats: a daily scoreboard per activity, with the day's best run and the five latest runs
- People: everyone you have met in a grid of faces, filtered by region, with a page per person (facts, your clue, your record)

Lifetime stats and the Party arrive in later phases.

## Content

- `tools/identities/` builds the people bank: `npm run content` writes `public/content/bank.json` (200 people per region, six facts each, social circles, relationships) and `tools/faces/specs.json` (one face prompt per person). A rule checker rejects any relationship that doesn't fit the people's ages and genders.
- `tools/faces/` generates the faces on a local NVIDIA GPU with Z-Image-Turbo. See `tools/faces/README.md`.

The data model supports several pictures per face (headshot plus variants); the first build uses headshots only.
