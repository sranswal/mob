import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { pathToFileURL } from 'node:url';
import { Arena } from './game.js';

export function createGameServer({ origins = process.env.CLIENT_ORIGIN?.split(',').map(s => s.trim()) } = {}) {
  const arena = new Arena();
  const http = createServer((req, res) => {
    res.writeHead(req.url === '/health' ? 200 : 404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(req.url === '/health' ? { status: 'ok', players: arena.players.size } : { error: 'Not found' }));
  });
  const io = new Server(http, { cors: { origin: origins || ['http://localhost:5173', 'http://127.0.0.1:5173'] }, maxHttpBufferSize: 4096,
    allowRequest: (req, done) => done(null, !req.headers.origin || (origins || ['http://localhost:5173', 'http://127.0.0.1:5173']).includes(req.headers.origin)) });
  io.on('connection', socket => {
    let playerId = null, windowStart = Date.now(), count = 0;
    const allowed = () => { if (Date.now() - windowStart > 1000) { count = 0; windowStart = Date.now(); } return ++count <= 90; };
    socket.emit('state', arena.snapshot());
    socket.on('join', (name, ack) => {
      if (!allowed() || typeof ack !== 'function') return;
      if (playerId) return ack({ error: 'You are already in the arena.' });
      try { const p = arena.join(name); playerId = p.id; socket.data.playerId = p.id; ack({ id: p.id }); }
      catch (e) { ack({ error: e.message }); }
    });
    socket.on('input', input => { if (allowed()) arena.input(playerId, input); });
    socket.on('upgrade', (type, ack) => { if (allowed() && typeof ack === 'function') ack(arena.buy(playerId, type)); });
    const leave = () => { if (playerId) arena.players.delete(playerId); playerId = null; socket.data.playerId = null; };
    socket.on('leave', leave); socket.on('disconnect', leave);
  });
  let previous = Date.now(), tick = 0;
  const timer = setInterval(() => {
    const now = Date.now(); const expired = arena.tick((now - previous) / 1000, now); previous = now;
    for (const socket of io.sockets.sockets.values()) if (expired.includes(socket.data.playerId)) { socket.emit('removed', 'You were removed after 15 minutes of inactivity.'); socket.disconnect(true); }
    if (++tick % 2 === 0) io.emit('state', arena.snapshot(now));
  }, 1000 / 30);
  return { arena, io, http, close: () => new Promise(resolve => { clearInterval(timer); io.close(resolve); }) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createGameServer();
  server.http.listen(Number(process.env.PORT) || 3107, '0.0.0.0', () => console.log(`MOB server listening on ${Number(process.env.PORT) || 3107}`));
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, async () => { await server.close(); process.exit(0); });
}
