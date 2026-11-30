# Concrete Crown

Streetball game website with a live, online **King of the Court** mode.

## Run it locally

```bash
npm install
npm start
```

Open http://localhost:3000. Click **King of the Court** under Game Modes. To try multiplayer alone, open the page in two browser windows.

## Put it online so anyone can play

Opening `index.html` straight from your computer won't work for multiplayer. The site has to run on a host that supports Node.js and WebSockets, such as Render, Railway or Fly.io. Point the host at this folder, set the start command to `npm start`, and the server reads the `PORT` the host gives it.

## Files

- `server.js`: serves the website, runs the line of waiting players, and runs every match (movement, shots, steals, scoring).
- `public/index.html`, `styles.css`, `script.js`: the homepage.
- `public/koc.html`, `koc.css`, `koc.js`: the King of the Court loading screen, lobby and court.

Game settings (score to win, shot meter timing, court size) are in `CFG` at the top of `server.js`.
