# Run Typefighter

Use Node.js 22.18+ or 24+ with npm. The server and tests use Node’s built-in TypeScript support.

## Play on two devices

Run these commands on one computer.

```sh
npm ci
npm run build
npm start
```

1. Open `http://localhost:4173` on that computer. On the second device on the same network, use the host computer’s LAN address, for example `http://192.168.1.12:4173`.
2. Both players open **Multiplayer**. Click **Find random match** to join the queue on this server. For a private match, use different names. One clicks **Create room** and shares the six-character code. The other enters the code and clicks **Join room**. Waiting rooms expire in five minutes.
3. Both players get the same words after a three-second countdown. Press Space to submit each word. Every exact match scores one hit. Ten hits end the match immediately. After 60 seconds, the player with more hits wins. Equal scores are a draw.
4. **Leaderboard** shows the best 50 match wins, registered players ranked by wins, and recent solo tests. Leaving a match cancels it. Draws count on profiles.

## Accounts and store

Use **Sign in → Create account**. Save your password in a password manager. Password reset and email verification are not implemented. Guest history stays in this browser. Signed-in solo tests, multiplayer records, inventory, equipped items and balances follow your account on this server. New players get 250 Typucks. Select a cosmetic in **Store**, preview it, then choose **Buy & equip**. You can remove and re-equip owned items for free.

See [Razorpay setup](PAYMENTS.md) before enabling real-money purchases. Leave checkout disabled for LAN play and use HTTPS for real accounts.

## Hosting

`npm start` serves the compiled site and WebSockets from one Node process. Rebuild and restart after changes. Set `PORT` to change the default port or `HOST=127.0.0.1` to limit access to this machine. For remote play, use a Node host with HTTPS and WebSocket support. Forward the original Host header and WebSocket upgrades on `/duel`. A static upload of `dist` alone supports solo play only.

Keep one running instance. Rooms are in memory and restarting cancels active matches. The default scoreboard file is `~/.typefighter-leaderboard.json`. Set `TYPEFIGHTER_BOARD` to a writable file on persistent storage outside the site directory to keep scores across redeployments. The server checks submitted words, ordering and deadlines. Guest names are unverified and automated typing is possible, so the ranking is intended for casual play.

Account data is in SQLite at `~/.typefighter.sqlite`. Set `TYPEFIGHTER_DB` to a persistent absolute path outside the site. Create its parent directory first. Back up both this database and the match scoreboard. Use SQLite’s online backup or stop the server before copying the database and its WAL files. Set `PUBLIC_ORIGIN` to your exact HTTPS origin for Internet play. Forward `/api/*` to the same server as `/duel`. All players need to visit that same deployment for random matchmaking. Local development and production should use separate data files.

## Development

- `npm run dev` starts Vite with multiplayer support.
- `npm run typecheck` checks the browser and server code.
- `npm test` runs the combat and multiplayer tests.
- `npm run preview` serves a local preview of the build.
