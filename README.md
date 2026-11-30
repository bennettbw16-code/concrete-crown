# Concrete Crown

Streetball game website with a live, online **King of the Court** mode.

## Run it locally

```bash
npm install
npm start
```

Open http://localhost:3000. Under Game Modes:

- **King of the Court**: live 1v1 against real players online, winner stays on. To try it alone, open the page in two browser windows.
- **21**: every baller for themselves against 2 or 3 CPUs. 2s and 3s, up to 3 free throws after every make, first to exactly 21; go over and you drop to 11; at 20 you have to win it at the line. Three levels: Chill, Hooper, Legend.
- **City Circuit**: single-player story mode. Create your baller, then beat five CPU rivals court by court to become King of the City. Progress is saved in your browser.
- **The Cage** (click The Cage under Iconic Courts): 1v1 vs CPU under Cage rules. No refs (shove with Q), make-it-take-it, no take-backs, 12-second shot clock, rough rims, first to 9 win by 2. Three opponents, records saved in your browser.
- **Rooftop 9** (click Rooftop 9 under Iconic Courts): 1v1 vs CPU nine stories up. Wind shifts the green zone on your shot meter, bends shots and carries loose balls; a ball that rolls off the roof is a turnover. First to 11.
- **Pier Park** (click Pier Park under Iconic Courts): 1v1 vs CPU by the water. Play until the sun sets (about 3 minutes of live ball), most points wins; tied at sundown = next bucket wins. Make 3 in a row and the boardwalk crowd widens your green zone until you miss. 15-second shot clock.
- **Dunk Contest**: side-view dunk game. Run, jump, do tricks in the air, and time the slam. Three judges score Flight, Flair and Finish over three rounds against CPU dunkers. There's also a Practice mode.

## Coins, the Locker Room and the roster

- **Coins** are earned in every mode (more for wins and harder opponents), plus a daily login bonus that grows for 7 days in a row. The coin counter in every header opens the Locker Room.
- **Locker Room** (`locker.html`): customize your own baller (hairstyles, hair colors, jerseys, shoes, headbands, wristbands, goggles, chain) and train their stats with coins; browse 96 original ballers in 16 crews, unlock them with coins and play as any of them. Stats give a small edge in the solo modes; online King of the Court uses looks only.
- **Rewarded ads**: free coins (10 a day), a mystery chest every 4 hours, and "double your coins" after every game. The reward is only given when the ad is watched to the end.
  To show real ads, get approved for Google's H5 Games Ads (Ad Placement API) and put your publisher ID in `AD_CLIENT` at the top of `public/ads.js`. Until then a clearly labelled TEST AD stands in.
- **Buy coins with real money** (Locker Room → Coins): five packs from $0.99 (500) to $19.99 (15,000), paid through Stripe Checkout. See "Turning on the coin store" below.
- Coins are saved in the player's browser. Bought coins can be restored on any device with the player's recovery code (shown under the coin packs). A determined player could still edit their own coin count, since spending happens in the browser; accounts with a server-side wallet would close that gap.

## Turning on the coin store (Stripe)

1. Create a free account at stripe.com.
2. In the Stripe dashboard, under Developers → API keys, copy the **secret key**. Start with the test key (`sk_test_…`).
3. On your host (e.g. Render → your service → Environment), add:
   - `STRIPE_SECRET_KEY` = your secret key
   - `PUBLIC_URL` = your site's address, e.g. `https://concrete-crown.onrender.com`
   - optional `STORE_CURRENCY` = e.g. `usd` (default), `eur`, `gbp`
4. Redeploy. The "Buy coins" section appears in the Locker Room. In test mode, pay with card 4242 4242 4242 4242, any future date, any CVC.
5. When you're ready for real money: finish Stripe's account activation, swap in the live key (`sk_live_…`), and add Terms of Service, a privacy policy and a refund policy to the site.

Pack sizes and prices are in `store.js` (`PACKS`). Stripe's records are the purchase history, so no database is needed. Refunds you give in the Stripe dashboard aren't restored to a player's coins.

## Put it online so anyone can play

Opening `index.html` straight from your computer won't work for multiplayer. The site has to run on a host that supports Node.js and WebSockets, such as Render, Railway or Fly.io. Point the host at this folder, set the start command to `npm start`, and the server reads the `PORT` the host gives it.

## Files

- `server.js`: serves the website and runs online King of the Court (line of players, matches).
- `store.js`: the coin store's server side (coin packs, Stripe Checkout, confirming and restoring purchases).
- `public/engine.js`: the game rules (movement, shot meter, steals, scoring, free throws, house-rule switches). Handles 1v1 and free-for-alls; shared by every mode except the Dunk Contest.
- `public/render.js`: draws the court, players and ball. `public/controls.js`: keyboard and touch controls.
- `public/ai.js`: the CPU opponent used in City Circuit.
- `public/index.html`, `styles.css`, `script.js`: the homepage.
- `public/koc.html`, `koc.css`, `koc.js`: King of the Court (online).
- `public/circuit.html`, `circuit.css`, `circuit.js`: City Circuit (story mode).
- `public/twentyone.html`, `twentyone.css`, `twentyone.js`: 21. Its rules, opponent roster and levels are at the top of `twentyone.js`.
- `public/cage.html`, `cage.css`, `cage.js`: The Cage. Its rules and opponents are at the top of `cage.js`. The rule switches themselves (`DEFAULT_RULES`) live in `engine.js`.
- `public/rooftop.html`, `rooftop.css`, `rooftop.js`: Rooftop 9. Opponents are at the top of `rooftop.js`; the wind and edge rules live in `engine.js`.
- `public/pier.html`, `pier.css`, `pier.js`: Pier Park. Opponents and the game length are at the top of `pier.js`; the sunset clock and crowd rules live in `engine.js`.
- `public/profile.js`: coins, owned items, your baller, who you're playing as, daily bonus, ad rewards, and the shop catalog (prices).
- `public/roster.js`: the 16 crews and 96 ballers (names, stats, looks, unlock prices).
- `public/ads.js`: rewarded ads (Google H5 Games Ads, or the test ad).
- `public/locker.html`, `locker.css`, `locker.js`: the Locker Room.
- `public/music.js`: original background music, synthesized live in the browser (no audio files). A different song per page (hip-hop anthem, drill, west-coast bounce, phonk, future bass, dancehall, jersey club, stadium electro), each a full arrangement with intro, build-ups and drops, plus a ♪ on/off button in every header. Songs are defined at the top of the file.
- `public/dunk.html`, `dunk.css`, `dunk.js`: Dunk Contest. Tricks, props, judging and the CPU dunkers are defined near the top of `dunk.js`.

Game settings (score to win, shot meter timing, court size) are in `CFG` at the top of `public/engine.js`. City Circuit's courts, opponents, their lines and their difficulty are in the `STOPS` list at the top of `public/circuit.js`.
