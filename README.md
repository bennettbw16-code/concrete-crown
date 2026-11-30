# Concrete Crown

Streetball game website with a live, online **King of the Court** mode.

## Run it locally

```bash
npm install
npm start
```

Open http://localhost:3000. Under Game Modes:

- **King of the Court**: live 1v1 against real players online, winner stays on. To try it alone, open the page in two browser windows.
- **City Circuit**: single-player story mode. Create your baller, then beat five CPU rivals court by court to become King of the City. Progress is saved in your browser.
- **The Cage** (click The Cage under Iconic Courts): 1v1 vs CPU under Cage rules. No refs (shove with Q), make-it-take-it, no take-backs, 12-second shot clock, rough rims, first to 9 win by 2. Three opponents, records saved in your browser.
- **Dunk Contest**: side-view dunk game. Run, jump, do tricks in the air, and time the slam. Three judges score Flight, Flair and Finish over three rounds against CPU dunkers. There's also a Practice mode.

## Put it online so anyone can play

Opening `index.html` straight from your computer won't work for multiplayer. The site has to run on a host that supports Node.js and WebSockets, such as Render, Railway or Fly.io. Point the host at this folder, set the start command to `npm start`, and the server reads the `PORT` the host gives it.

## Files

- `server.js`: serves the website and runs online King of the Court (line of players, matches).
- `public/engine.js`: the game rules (movement, shot meter, steals, scoring). Shared by both modes.
- `public/render.js`: draws the court, players and ball. `public/controls.js`: keyboard and touch controls.
- `public/ai.js`: the CPU opponent used in City Circuit.
- `public/index.html`, `styles.css`, `script.js`: the homepage.
- `public/koc.html`, `koc.css`, `koc.js`: King of the Court (online).
- `public/circuit.html`, `circuit.css`, `circuit.js`: City Circuit (story mode).
- `public/cage.html`, `cage.css`, `cage.js`: The Cage. Its rules and opponents are at the top of `cage.js`. The rule switches themselves (`DEFAULT_RULES`) live in `engine.js`.
- `public/dunk.html`, `dunk.css`, `dunk.js`: Dunk Contest. Tricks, props, judging and the CPU dunkers are defined near the top of `dunk.js`.

Game settings (score to win, shot meter timing, court size) are in `CFG` at the top of `public/engine.js`. City Circuit's courts, opponents, their lines and their difficulty are in the `STOPS` list at the top of `public/circuit.js`.
