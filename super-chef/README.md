# Super Chef

A restaurant management game for the phone browser. You own the restaurant; your staff do the cooking and serving. This is a playable mockup.

It shares no code with Brain Games, so the folder can move to its own repo later. There is no build step and nothing to install.

## Run it

```
npx serve super-chef      # any static file server works
cd super-chef
npm test                  # checks the game's rules over many simulated days
npm run balance           # a bot plays 30 games of 30 days and prints the averages
npm run staffing          # compares team sizes early, mid and late in the game
```

## Files

- `js/config.js`: every number worth tuning
- `js/sim.js`: the whole game with no drawing. State is plain JSON
- `js/view.js`: draws the floor from the state
- `js/main.js`: shops, input, sound and saving. `clock.speed` sets the game speed

Every push to `main` deploys it to `/memory-game/super-chef/` alongside Brain Games.
