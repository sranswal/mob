import { randomUUID } from 'node:crypto';

export const SIZE = 2400;
export const CAPACITY = 50;
export const IDLE_MS = 15 * 60 * 1000;
export const UPGRADES = { speed: { cost: 30, max: 5 }, health: { cost: 40, max: 5 }, damage: { cost: 50, max: 5 } };
export const OBSTACLES = [
  { x: 380, y: 340, w: 290, h: 100 }, { x: 1020, y: 380, w: 110, h: 310 },
  { x: 1600, y: 300, w: 340, h: 100 }, { x: 1900, y: 900, w: 100, h: 300 },
  { x: 400, y: 1020, w: 100, h: 320 }, { x: 1020, y: 1100, w: 350, h: 110 },
  { x: 650, y: 1740, w: 300, h: 100 }, { x: 1500, y: 1650, w: 100, h: 330 },
  { x: 1900, y: 2000, w: 220, h: 100 }
];
const COLORS = ['#c5f563', '#ae9cff', '#ff9d76', '#6ed6cf', '#f2b8dc', '#8fbaff'];
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function blocked(x, y, radius = 19) {
  return OBSTACLES.some(o => x + radius > o.x && x - radius < o.x + o.w && y + radius > o.y && y - radius < o.y + o.h);
}
export class Arena {
  constructor() { this.players = new Map(); this.coins = []; this.events = []; this.totalKnockouts = 0; this.refill(); }
  spot() {
    for (let i = 0; i < 500; i++) {
      const p = { x: 60 + Math.random() * (SIZE - 120), y: 60 + Math.random() * (SIZE - 120) };
      if (!blocked(p.x, p.y, 35)) return p;
    }
    return { x: 120, y: 120 };
  }
  refill() { while (this.coins.length < 150) this.coins.push({ id: randomUUID(), ...this.spot(), value: 2 }); }
  join(nickname, now = Date.now()) {
    if (this.players.size >= CAPACITY) throw new Error('The arena is full. Try again in a moment.');
    if (typeof nickname !== 'string') throw new Error('Choose a nickname first.');
    const name = nickname.trim().replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, 16);
    if (!name) throw new Error('Choose a nickname first.');
    const p = { id: randomUUID(), name, ...this.spot(), color: COLORS[this.players.size % COLORS.length], hp: 100, maxHp: 100, coins: 0, kills: 0, upgrades: { speed: 0, health: 0, damage: 0 }, input: { x: 0, y: 0, attack: false }, lastActive: now, lastAttack: 0, attackUntil: 0, respawnAt: 0, shieldUntil: now + 3000, angle: 0 };
    this.players.set(p.id, p); return p;
  }
  input(id, input, now = Date.now()) {
    const p = this.players.get(id);
    if (!p || !input || typeof input !== 'object') return;
    const x = Number.isFinite(input.x) ? clamp(input.x, -1, 1) : 0;
    const y = Number.isFinite(input.y) ? clamp(input.y, -1, 1) : 0;
    p.input = { x, y, attack: input.attack === true };
    if (x || y || p.input.attack) p.lastActive = now;
  }
  buy(id, type, now = Date.now()) {
    const p = this.players.get(id), spec = Object.hasOwn(UPGRADES, type ?? '') ? UPGRADES[type] : null;
    if (!p || !spec || p.respawnAt) return { error: 'Upgrade unavailable.' };
    const level = p.upgrades[type], cost = spec.cost * (level + 1);
    if (level >= spec.max) return { error: 'Already at maximum level.' };
    if (p.coins < cost) return { error: `You need ${cost} coins.` };
    p.coins -= cost; p.upgrades[type]++; p.lastActive = now;
    if (type === 'health') { p.maxHp += 25; p.hp = Math.min(p.maxHp, p.hp + 25); }
    return { ok: true };
  }
  tick(dt, now = Date.now()) {
    const expired = [];
    for (const p of this.players.values()) {
      if (now - p.lastActive >= IDLE_MS) { expired.push(p.id); this.players.delete(p.id); continue; }
      if (p.respawnAt) {
        if (now >= p.respawnAt) { Object.assign(p, this.spot()); p.hp = p.maxHp; p.respawnAt = 0; p.shieldUntil = now + 3000; }
        else continue;
      }
      const { x, y, attack } = p.input, length = Math.max(1, Math.hypot(x, y));
      const speed = (230 + p.upgrades.speed * 25) * Math.min(dt, 0.1);
      const nx = clamp(p.x + x / length * speed, 20, SIZE - 20), ny = clamp(p.y + y / length * speed, 20, SIZE - 20);
      if (!blocked(nx, p.y)) p.x = nx;
      if (!blocked(p.x, ny)) p.y = ny;
      if (x || y) p.angle = Math.atan2(y, x);
      this.coins = this.coins.filter(c => { if (distance(p, c) < 32) { p.coins += c.value; return false; } return true; });
      if (attack && now - p.lastAttack >= 450) {
        p.lastAttack = now; p.attackUntil = now + 170; p.shieldUntil = 0;
        for (const target of this.players.values()) {
          if (target.id === p.id || target.respawnAt || target.shieldUntil > now || distance(p, target) > 92) continue;
          // A wall between the two players blocks melee damage.
          if ([0.25, 0.5, 0.75].some(t => blocked(p.x + (target.x - p.x) * t, p.y + (target.y - p.y) * t, 0))) continue;
          target.hp = Math.max(0, target.hp - (22 + p.upgrades.damage * 6));
          if (target.hp === 0) {
            const stolen = Math.floor(target.coins * 0.4);
            target.coins -= stolen; p.coins += stolen; p.kills++; this.totalKnockouts++;
            target.respawnAt = now + 3000; target.input = { x: 0, y: 0, attack: false };
            this.events.unshift({ id: randomUUID(), attacker: p.name, target: target.name, at: now }); this.events = this.events.slice(0, 5);
          }
        }
      }
    }
    this.refill(); return expired;
  }
  snapshot(now = Date.now()) {
    return { now, size: SIZE, capacity: CAPACITY, obstacles: OBSTACLES, coins: this.coins, events: this.events, totalKnockouts: this.totalKnockouts,
      players: [...this.players.values()].map(({ input, lastActive, lastAttack, ...p }) => p) };
  }
}
