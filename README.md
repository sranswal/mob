<div align="center">

<img src="public/favicon.svg" alt="MOB" width="64" height="64" />

# MOB

**One room. Everyone against everyone.**  
A mobile-first, real-time multiplayer arcade arena built with React, Vite, HTML5 Canvas, Node.js, and Socket.IO.

[![Live Demo](https://img.shields.io/badge/Live-mob--zone.vercel.app-ff4d4d?style=flat-square)](https://mob-zone.vercel.app)
[![Node.js](https://img.shields.io/badge/Node.js-22.12%2B-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-4.8-010101?style=flat-square&logo=socket.io&logoColor=white)](https://socket.io)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](LICENSE)

</div>

---

## Overview

MOB drops up to **50 players** into a single continuous arena with no teams and no accounts. Collect coins, upgrade speed, health, and damage, and knock out rivals to steal 40% of their balance.

- **Controls:** `WASD` / Arrow keys to move, `Space` (tap or hold) to attack in a 92-unit radius. Touchscreens get an on-screen joystick and attack button.
- **Economy:** Each coin grants `2` coins. Knockouts transfer `40%` of the victim's coins.
- **Upgrades:** Up to 5 levels each for Speed, Health, and Damage (`cost = basePrice × nextLevel`).
- **Session:** Temporary nicknames (up to 16 chars) with server-generated UUIDs. Leaving, disconnecting, or 15 minutes of inactivity removes the player.

---

## Architecture & Real-Time Flow

The server is authoritative: clients only send movement direction and attack intent, while the server simulates physics, collisions, combat, and economy at **30 Hz** and broadcasts world snapshots at **15 Hz**.

```mermaid
flowchart LR
    C["Client (React + Canvas)<br/>mob-zone.vercel.app"] -->|"join / input (dir, attack) / upgrade"| S["Authoritative Server (Node.js + Socket.IO)<br/>30 Hz Simulation · 15 Hz Snapshot"]
    S -->|"world state · leaderboard · events"| C
    C -->|"Canvas interpolation"| R["60 FPS Render"]
```

### Combat & Respawn Loop

```mermaid
stateDiagram-v2
    [*] --> Spawned: Join with nickname (3s Spawn Shield)
    Spawned --> Active: Shield expires or player attacks
    Active --> Active: Collect coins / Buy upgrades
    Active --> KnockedOut: HP reaches 0 (40% coins stolen)
    KnockedOut --> Spawned: Respawn after 3s (keep upgrades + 60% coins)
```

---

## Run Locally

Requires **Node.js 22.12+** (Node 24 recommended).

```sh
npm install
npm run dev
```

Open `http://localhost:5173` in multiple tabs to play together. Vite proxies Socket.IO to port `3107`.

- `npm test` — runs gameplay rule and 50-client multiplayer integration tests.
- `npm run build` — builds the production frontend into `dist/`.

> For phones on the same Wi-Fi, open your machine's LAN IP on port `5173` and add that exact origin to `CLIENT_ORIGIN` before starting the server.

---

## Deploy: Render Backend + Vercel Frontend

1. **Backend (Render):** Create a Web Service connected to this repo:
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/health`
2. **Frontend (Vercel):** Import the repo as a Vite project (`vercel.json` is pre-configured). Set `VITE_SERVER_URL` to your Render HTTPS URL and deploy.
3. **CORS:** Set Render's `CLIENT_ORIGIN` environment variable to `https://mob-zone.vercel.app` (no trailing slash). Multiple origins can be comma-separated.

> On Render's free tier, the backend sleeps after 15 minutes of inactivity. While it wakes up, the frontend displays a wake-up notice until the Socket.IO connection is ready.

---

## Technical Boundaries

- **Single backend instance:** World state lives in memory and resets on restart.
- **Rate & payload limits:** Per-socket rate limiting and a 4 KB message cap prevent input spam.
- **Zero persistence:** No database, analytics, or user accounts.

---

## License

MIT © 2026 Shubham Ranswal — see [LICENSE](LICENSE).
