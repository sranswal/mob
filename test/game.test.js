import test from 'node:test';
import assert from 'node:assert/strict';
import { Arena, CAPACITY, IDLE_MS, OBSTACLES } from '../server/game.js';

test('temporary identities, validated nicknames, and 50-player cap', () => {
  const arena = new Arena();
  assert.throws(() => arena.join('   '));
  const first = arena.join('  Same name  '), second = arena.join('Same name');
  assert.notEqual(first.id, second.id); assert.equal(first.name, 'Same name');
  for (let i = 2; i < CAPACITY; i++) arena.join(`Player ${i}`);
  assert.throws(() => arena.join('Overflow'), /full/);
});
test('movement is normalized, bounded, and walls block players', () => {
  const arena = new Arena(), p = arena.join('runner', 0);
  Object.assign(p, { x: 100, y: 100 }); arena.input(p.id, { x: 1, y: 1 }, 10); arena.tick(.1, 100);
  assert.ok(Math.abs(Math.hypot(p.x - 100, p.y - 100) - 23) < .001);
  Object.assign(p, { x: 20, y: 20 }); arena.input(p.id, { x: -100, y: -100 }, 100); arena.tick(.1, 200);
  assert.equal(p.x, 20); assert.equal(p.y, 20);
  const wall = OBSTACLES[0]; Object.assign(p, { x: wall.x - 20, y: wall.y + 50 }); arena.input(p.id, { x: 1, y: 0 }, 200); arena.tick(.1, 300);
  assert.equal(p.x, wall.x - 20);
});
test('coins are collected only once and upgrades charge authoritative costs', () => {
  const arena = new Arena(), p = arena.join('buyer', 0);
  Object.assign(p, { x: 100, y: 100 }); arena.coins = [{ id: 'coin', x: 100, y: 100, value: 2 }];
  arena.tick(0, 100); assert.equal(p.coins, 2);
  assert.ok(arena.buy(p.id, 'speed').error); assert.ok(arena.buy(p.id, '__proto__').error);
  p.coins = 200; assert.ok(arena.buy(p.id, 'speed').ok); assert.equal(p.coins, 170);
  assert.ok(arena.buy(p.id, 'speed').ok); assert.equal(p.coins, 110);
  assert.ok(arena.buy(p.id, 'health').ok); assert.equal(p.maxHp, 125); assert.equal(p.hp, 125);
});
test('combat enforces cooldown and spawn shields, steals 40%, and respawns', () => {
  const arena = new Arena(), a = arena.join('attacker', 0), b = arena.join('target', 0);
  Object.assign(a, { x: 100, y: 100 }); Object.assign(b, { x: 150, y: 100, coins: 100 }); arena.coins = [];
  arena.input(a.id, { attack: true }, 500); arena.tick(0, 500); assert.equal(b.hp, 100);
  arena.tick(0, 3100); assert.equal(b.hp, 78);
  arena.tick(0, 3200); assert.equal(b.hp, 78);
  for (const now of [3600, 4100, 4600, 5100]) arena.tick(0, now);
  assert.equal(b.hp, 0); assert.equal(a.kills, 1); assert.equal(a.coins, 40); assert.equal(b.coins, 60);
  arena.tick(0, 8100); assert.equal(b.respawnAt, 0); assert.equal(b.hp, 100); assert.equal(b.shieldUntil, 11100);
});
test('idle traffic does not extend a session; real input does', () => {
  const arena = new Arena(), a = arena.join('idle', 0), b = arena.join('active', 0);
  arena.input(a.id, { x: 0, y: 0, attack: false }, IDLE_MS - 1);
  arena.input(b.id, { x: 1, y: 0 }, IDLE_MS - 1);
  assert.deepEqual(arena.tick(0, IDLE_MS), [a.id]); assert.equal(arena.players.has(b.id), true);
});
