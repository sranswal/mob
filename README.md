# MOB

One room. Everyone against everyone. A mobile-first multiplayer arena built with React, Vite, Canvas, Node.js, and Socket.IO.

## Run locally

Requires Node.js 22.12+ (Node 24 recommended).

```sh
npm install
npm run dev
```

Open http://localhost:5173 in multiple tabs to play together. Vite proxies Socket.IO to port 3107. `npm test` checks gameplay rules and real multiplayer connections. `npm run build` creates the frontend in `dist`.

For phones on the same Wi-Fi, open the dev machine's LAN address on port 5173 and include that exact origin in `CLIENT_ORIGIN` before starting the server. Allow ports 5173 and 3107 through your local firewall if needed.

## Play

- WASD / arrow keys to move; hold Space to attack in a 92-unit radius. Touch devices use the joystick and attack button.
- Walking over a coin collects 2 coins. Knockouts transfer 40% of the victim's balance.
- Buy up to five levels of speed, health, and damage. Each level costs the base price times the new level number.
- Respawn after 3 seconds, keeping upgrades and remaining coins. Spawn protection lasts 3 seconds and ends on attack.
- Up to 50 players in a single continuous arena. The leaderboard ranks current players by coins, then knockouts.
- Nicknames are temporary (16 characters); IDs are server-generated UUIDs. Leaving or disconnecting deletes the identity. Reconnecting requires joining again. Fifteen minutes without gameplay input removes a player.

## Deploy: Railway backend + Vercel frontend

1. Push this repository to your Git provider. Create a Railway service from it. `railway.json` configures `npm start` and the `/health` check. Generate a public backend domain.
2. Import the repository into Vercel as a Vite project. Set `VITE_SERVER_URL` to your Railway HTTPS URL, then deploy. `vercel.json` configures the build and output directory.
3. Set Railway's `CLIENT_ORIGIN` to the exact Vercel frontend origin (no trailing slash). Multiple explicitly allowed origins may be comma-separated. Redeploy the backend. For Vercel preview domains, add the specific preview origin as needed.
4. Open the frontend in two browsers. Join with distinct nicknames and verify both appear, movement is shared, and disconnecting removes a player.

Vite variables are embedded at build time. Set backend variables in Railway; the server does not automatically load `.env` files. `PORT` is supplied by Railway; locally it defaults to 3107. `.env.example` documents the available variables.

## Architecture and boundaries

The server simulates at 30 Hz and broadcasts snapshots at 15 Hz. Clients submit only direction and attack intent; position, collision, cooldowns, health, purchases, and coins are authoritative. Canvas interpolates positions between snapshots. Combat cannot cross walls. Basic per-socket rate limits and a 4 KB message limit constrain input spam.

Run **one backend instance**: state is intentionally in memory and resets on restart. Multiple Railway replicas would create separate worlds. Horizontal scaling requires shared coordination and a deliberate room architecture. Idle spectators may view the world without taking a player slot. This is a playable MVP; 50-client functionality is tested, but production latency and load across regions require measurement after hosting.

No accounts, persistent profiles, analytics, or database. Google Fonts enhances the typography, with local font fallbacks. A production server is not provisioned by this repository.
