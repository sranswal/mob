import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createGameServer } from '../server/index.js';

const waitFor = (socket, name, predicate = () => true) => new Promise((resolve, reject) => {
  const timeout = setTimeout(() => { socket.off(name, listener); reject(new Error(`Timeout: ${name}`)); }, 5000);
  const listener = data => { if (predicate(data)) { clearTimeout(timeout); socket.off(name, listener); resolve(data); } }; socket.on(name, listener);
});

test('50 concurrent clients join and receive the shared world; player 51 is rejected', async () => {
  const server = createGameServer(); await new Promise(resolve => server.http.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.http.address().port}`;
  const clients = Array.from({ length: 51 }, () => connect(url, { autoConnect: false, transports: ['websocket'], reconnection: false }));
  try {
    await Promise.all(clients.map(async (client, i) => { const ready = waitFor(client, 'connect'); client.connect(); await ready; if (i < 50) assert.ok((await emit(client, 'join', `Player ${i}`)).id); }));
    const states = await Promise.all(clients.slice(0, 50).map(c => waitFor(c, 'state', s => s.players.length === 50)));
    assert.ok(states.every(s => s.players.length === 50));
    assert.match((await emit(clients[50], 'join', 'Overflow')).error, /full/);
  } finally { clients.forEach(c => c.disconnect()); await server.close(); }
});
const emit = (socket, event, data) => new Promise((resolve, reject) => socket.timeout(3000).emit(event, data, (error, result) => error ? reject(error) : resolve(result)));
test('two clients share one world and leaving revokes identity', async () => {
  const server = createGameServer(); await new Promise(resolve => server.http.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.http.address().port}`;
  const a = connect(url, { autoConnect: false, transports: ['websocket'] }), b = connect(url, { autoConnect: false, transports: ['websocket'] });
  try {
    const ready = Promise.all([waitFor(a, 'connect'), waitFor(b, 'connect')]); a.connect(); b.connect(); await ready;
    const one = await emit(a, 'join', 'Alpha'), two = await emit(b, 'join', 'Beta');
    assert.notEqual(one.id, two.id);
    const state = await waitFor(a, 'state', s => s.players.length === 2); assert.equal(state.players.some(p => p.id === two.id), true);
    assert.ok((await emit(a, 'join', 'duplicate')).error);
    const p = server.arena.players.get(one.id); Object.assign(p, { x: 100, y: 100 });
    a.emit('input', { x: 1, y: 0 });
    await waitFor(b, 'state', s => s.players.some(p => p.id === one.id && p.x > 105));
    assert.ok((await emit(a, 'upgrade', 'damage')).error);
    a.emit('leave'); await waitFor(b, 'state', s => s.players.length === 1);
    const fresh = await emit(a, 'join', 'Alpha'); assert.notEqual(fresh.id, one.id); assert.equal(server.arena.players.get(fresh.id).coins, 0);
    a.disconnect(); await waitFor(b, 'state', s => s.players.length === 1);
    assert.equal(server.arena.players.has(fresh.id), false);
    const health = await fetch(`${url}/health`); assert.equal(health.status, 200);
  } finally { a.disconnect(); b.disconnect(); await server.close(); }
});
