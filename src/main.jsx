import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { io } from 'socket.io-client';
import './style.css';

const socket = io(import.meta.env.VITE_SERVER_URL || undefined, { autoConnect: false });
const empty = { players: [], coins: [], obstacles: [], events: [], size: 2400, capacity: 50, totalKnockouts: 0, now: 0 };
const upgradeSpecs = [ { type: 'speed', icon: '↯', name: 'Quick feet', detail: '+25 movement speed', cost: 30 }, { type: 'health', icon: '+', name: 'Thick skin', detail: '+25 max health', cost: 40 }, { type: 'damage', icon: '✳', name: 'Heavy hitter', detail: '+6 attack damage', cost: 50 } ];

function ArenaCanvas({ stateRef, idRef, inputRef }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current, ctx = canvas.getContext('2d');
    let raf, width = 0, height = 0, camera = { x: 1200, y: 1200 }, last = performance.now();
    const positions = new Map();
    const observer = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width; height = entry.contentRect.height;
      const dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = width * dpr; canvas.height = height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }); observer.observe(canvas);
    const draw = time => {
      const dt = Math.min((time - last) / 1000, .05); last = time;
      const state = stateRef.current, me = state.players.find(p => p.id === idRef.current);
      const serverNow = state.now + (performance.now() - (state.receivedAt || performance.now()));
      const scale = me ? (width < 600 ? .72 : .95) : Math.max(width / 1800, height / 1600);
      const target = me || { x: 1180 + Math.sin(time / 24000) * 90, y: 1180 + Math.cos(time / 28000) * 90 };
      const blend = 1 - Math.exp(-dt * 9);
      camera.x += (target.x - camera.x) * blend; camera.y += (target.y - camera.y) * blend;
      ctx.clearRect(0, 0, width, height); ctx.fillStyle = '#1b211c'; ctx.fillRect(0, 0, width, height);
      ctx.save(); ctx.translate(width / 2, height / 2); ctx.scale(scale, scale); ctx.translate(-camera.x, -camera.y);
      ctx.fillStyle = '#202820'; ctx.fillRect(0, 0, state.size, state.size);
      ctx.strokeStyle = '#2c352b'; ctx.lineWidth = 1;
      ctx.beginPath(); for (let i = 0; i <= state.size; i += 80) { ctx.moveTo(i, 0); ctx.lineTo(i, state.size); ctx.moveTo(0, i); ctx.lineTo(state.size, i); } ctx.stroke();
      ctx.strokeStyle = '#657447'; ctx.lineWidth = 8; ctx.strokeRect(0, 0, state.size, state.size);
      ctx.save(); ctx.translate(1200, 1400); ctx.fillStyle = '#2c362a'; ctx.textAlign = 'center'; ctx.font = '900 190px Arial'; ctx.fillText('MOB', 0, 0); ctx.font = '600 19px monospace'; ctx.fillText('NO TEAMS. NO MERCY.', 0, 45); ctx.restore();
      for (const o of state.obstacles) {
        ctx.fillStyle = '#121a13'; ctx.fillRect(o.x + 7, o.y + 9, o.w, o.h);
        ctx.fillStyle = '#344130'; ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.fillStyle = '#42503a'; ctx.fillRect(o.x, o.y, o.w, 5);
        ctx.strokeStyle = '#506045'; ctx.lineWidth = 1; ctx.strokeRect(o.x, o.y, o.w, o.h);
        ctx.fillStyle = '#536044'; for (const [x, y] of [[o.x + 10, o.y + 10], [o.x + o.w - 14, o.y + o.h - 14]]) ctx.fillRect(x, y, 4, 4);
      }
      for (const c of state.coins) {
        const pulse = 1 + Math.sin(time / 400 + c.x) * .12;
        ctx.beginPath(); ctx.arc(c.x, c.y, 15 * pulse, 0, Math.PI * 2); ctx.fillStyle = '#d1b85b0b'; ctx.fill();
        ctx.beginPath(); ctx.arc(c.x, c.y, 6, 0, Math.PI * 2); ctx.fillStyle = '#d9bd62'; ctx.fill();
        ctx.fillStyle = '#ffdf8d'; ctx.fillRect(c.x - 1, c.y - 3, 2, 6);
      }
      const live = new Set(state.players.map(p => p.id)); for (const id of positions.keys()) if (!live.has(id)) positions.delete(id);
      for (const p of state.players) {
        let pos = positions.get(p.id); if (!pos || Math.hypot(p.x - pos.x, p.y - pos.y) > 300) { pos = { x: p.x, y: p.y }; positions.set(p.id, pos); }
        pos.x += (p.x - pos.x) * Math.min(1, dt * 20); pos.y += (p.y - pos.y) * Math.min(1, dt * 20);
        if (p.respawnAt) continue;
        const isMe = p.id === idRef.current;
        ctx.save(); ctx.translate(pos.x, pos.y);
        if (p.attackUntil > serverNow) { ctx.beginPath(); ctx.arc(0, 0, 85, 0, Math.PI * 2); ctx.strokeStyle = p.color + '90'; ctx.lineWidth = 5; ctx.stroke(); ctx.fillStyle = p.color + '14'; ctx.fill(); }
        if (p.shieldUntil > serverNow) { ctx.beginPath(); ctx.arc(0, 0, 29, 0, Math.PI * 2); ctx.strokeStyle = '#d8e7d980'; ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]); }
        ctx.beginPath(); ctx.ellipse(2, 8, 21, 19, 0, 0, Math.PI * 2); ctx.fillStyle = '#0006'; ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fillStyle = p.color; ctx.fill(); ctx.strokeStyle = '#ffffff40'; ctx.lineWidth = 2; ctx.stroke();
        ctx.save(); ctx.rotate(p.angle); ctx.fillStyle = '#1d271e'; ctx.beginPath(); ctx.arc(9, -7, 3, 0, Math.PI * 2); ctx.arc(9, 7, 3, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        ctx.textAlign = 'center'; ctx.font = '600 13px Arial'; ctx.fillStyle = isMe ? '#c5f563' : '#e2e8df'; ctx.fillText(p.name + (isMe ? ' · YOU' : ''), 0, -40);
        ctx.fillStyle = '#101610'; ctx.fillRect(-20, -32, 40, 4); ctx.fillStyle = p.hp < 35 ? '#f08f7c' : p.color; ctx.fillRect(-20, -32, 40 * p.hp / p.maxHp, 4);
        if (isMe) { ctx.beginPath(); ctx.moveTo(-4, -55); ctx.lineTo(4, -55); ctx.lineTo(0, -49); ctx.fill(); }
        ctx.restore();
      }
      ctx.restore(); raf = requestAnimationFrame(draw);
    }; raf = requestAnimationFrame(draw);
    const keys = new Set();
    const update = () => { inputRef.current.x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0); inputRef.current.y = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0); inputRef.current.attack = keys.has('Space'); };
    const onKey = down => e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !idRef.current) return; if (['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','Space'].includes(e.code)) { e.preventDefault(); if (down) keys.add(e.code); else keys.delete(e.code); update(); } };
    const kd = onKey(true), ku = onKey(false), reset = () => { keys.clear(); inputRef.current = { x: 0, y: 0, attack: false }; };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', reset); document.addEventListener('visibilitychange', reset);
    return () => { cancelAnimationFrame(raf); observer.disconnect(); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', reset); document.removeEventListener('visibilitychange', reset); };
  }, []);
  return <canvas ref={canvasRef} aria-label="Live multiplayer arena. Move with WASD or arrow keys and press Space to attack." />;
}

function TouchControls({ inputRef }) {
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const move = e => { const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, len = Math.max(38, Math.hypot(x, y)); inputRef.current.x = x / len; inputRef.current.y = y / len; setStick({ x: x / len * 30, y: y / len * 30 }); };
  const reset = () => { inputRef.current.x = 0; inputRef.current.y = 0; setStick({ x: 0, y: 0 }); };
  return <div className="touch-controls"><div role="group" aria-label="Movement joystick" className="joystick" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e); }} onPointerUp={reset} onPointerCancel={reset} onLostPointerCapture={reset}><span style={{ transform: `translate(${stick.x}px, ${stick.y}px)` }} /></div><button className="attack-button" aria-label="Attack" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); inputRef.current.attack = true; }} onPointerUp={() => inputRef.current.attack = false} onPointerCancel={() => inputRef.current.attack = false} onLostPointerCapture={() => inputRef.current.attack = false}>✳<small>ATTACK</small></button></div>;
}

function App() {
  const [state, setState] = useState(empty), [id, setId] = useState(null), [nickname, setNickname] = useState(''), [connected, setConnected] = useState(false), [joining, setJoining] = useState(false), [notice, setNotice] = useState(''), [help, setHelp] = useState(false), [mobileShop, setMobileShop] = useState(false);
  const stateRef = useRef(empty), idRef = useRef(null), inputRef = useRef({ x: 0, y: 0, attack: false });
  const me = state.players.find(p => p.id === id), leaders = [...state.players].sort((a, b) => b.coins - a.coins || b.kills - a.kills), rank = leaders.findIndex(p => p.id === id) + 1;
  useEffect(() => {
    const onState = s => { s.receivedAt = performance.now(); stateRef.current = s; setState(s); };
    const connect = () => setConnected(true);
    const disconnect = reason => { setConnected(false); setId(null); idRef.current = null; inputRef.current = { x: 0, y: 0, attack: false }; if (reason === 'io server disconnect') socket.connect(); };
    const removed = message => { setNotice(message); };
    socket.on('state', onState); socket.on('connect', connect); socket.on('disconnect', disconnect); socket.on('removed', removed); socket.connect();
    const interval = setInterval(() => { if (idRef.current && socket.connected) socket.emit('input', inputRef.current); }, 50);
    return () => { clearInterval(interval); socket.off('state', onState); socket.off('connect', connect); socket.off('disconnect', disconnect); socket.off('removed', removed); socket.disconnect(); };
  }, []);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(''), 4500); return () => clearTimeout(t); }, [notice]);
  const join = e => { e.preventDefault(); if (!nickname.trim() || joining || !connected) return; setJoining(true); socket.timeout(5000).emit('join', nickname, (err, result) => { setJoining(false); if (err || result.error) return setNotice(result?.error || 'Connection timed out. Please try again.'); idRef.current = result.id; setId(result.id); document.activeElement?.blur(); }); };
  const leave = () => { socket.emit('leave'); setId(null); idRef.current = null; inputRef.current = { x: 0, y: 0, attack: false }; setMobileShop(false); };
  const share = async () => { try { await navigator.clipboard.writeText(location.href); setNotice('Arena link copied. Bring your rivals.'); } catch { setNotice(`Share this link: ${location.href}`); } };
  const buy = type => socket.timeout(4000).emit('upgrade', type, (err, result) => setNotice(err ? 'Purchase timed out.' : result.error || 'Upgrade equipped. Make it count.'));
  return <div className={`app ${id ? 'playing' : ''}`}>
    <header><a className="wordmark" href="/" aria-label="MOB home">MOB<span>®</span></a><div className="header-rule"/><span className="header-tag">ONE ROOM. EVERYONE AGAINST EVERYONE.</span><div className="header-actions"><span className={`connection ${connected ? 'online' : ''}`}><i/>{connected ? 'SYSTEM ONLINE' : 'CONNECTING'}</span><button className="icon-button" onClick={() => setHelp(true)} aria-label="How to play">?</button><button className="invite" onClick={share}><span>↗</span> Invite friends</button></div></header>
    <main><section className="arena-column"><div className="section-heading"><div><span className="live-pill"><i/> LIVE ARENA</span><span className="arena-name">The playground</span></div><span className="population"><b>{state.players.length}</b> / 50 players</span></div>
      <div className="arena-frame"><ArenaCanvas stateRef={stateRef} idRef={idRef} inputRef={inputRef}/><div className="arena-corner">PUBLIC LOBBY <span>·</span> FREE-FOR-ALL</div><div className="coordinate">2400 × 2400<br/>THE WORLD NEVER STOPS</div>
        {!id && <div className="join-scrim"><form className="join-card" onSubmit={join}><div className="eyebrow"><span/> SMALL WORLD. BIG CHAOS.</div><h1>Nice to meet you.<br/><em>Now run.</em></h1><p>Grab coins. Pick fights. Take the crown.<br/>Everyone here is your competition.</p><label htmlFor="nickname">WHAT SHOULD WE CALL YOU?</label><div className="nickname-field"><span>☺</span><input id="nickname" value={nickname} maxLength={16} autoComplete="off" placeholder="Your nickname" onChange={e => setNickname(e.target.value)} required/><span className="input-count">{nickname.length}/16</span></div><button className="join-button" type="submit" disabled={!connected || joining || !nickname.trim()}>{joining ? 'Joining the arena…' : connected ? 'Enter the chaos' : 'Connecting to arena…'}<span>✳</span></button><div className="join-note"><span>↳</span> {connected ? 'No account. No download. Just jump in.' : 'MOB was resting somewhere on the internet, it is waking and coming to you…'}</div></form></div>}
        {me && <><div className="player-hud"><span className="avatar" style={{ background: me.color }}>☺</span><div><strong>{me.name}</strong><div className="health-bar"><span style={{ width: `${me.hp / me.maxHp * 100}%` }}/></div><small>{me.hp} / {me.maxHp} HP</small></div><div className="hud-coins">◈ {me.coins}<small>COINS</small></div></div><button className="leave-button" onClick={leave}>Leave arena</button>{me.respawnAt > 0 && <div className="respawn"><span>OUT, BUT NOT DONE.</span><h2>Back in {Math.max(1, Math.ceil((me.respawnAt - state.now) / 1000))}</h2><p>You keep your upgrades and 60% of your coins.</p></div>}<TouchControls inputRef={inputRef}/><button className="mobile-shop-toggle" onClick={() => setMobileShop(v => !v)}>Upgrades · {me.coins} ◈</button></>}
        <div className="map-label"><span/> MOB PARK <span className="map-line"/></div><div className="arena-vignette"/>
      </div><div className="arena-bottom"><span><i/> {id ? 'You’re in. Make some trouble.' : 'A little competition never hurt anyone. Probably.'}</span><span>NO ROUNDS. NO WAITING.</span></div>
      <div className="how-strip"><div><span className="step-icon">◈</span><div><strong>Get rich.</strong><p>Walk over coins to collect.</p></div></div><div><span className="step-icon">✳</span><div><strong>Play dirty.</strong><p>Knock out rivals. Steal 40%.</p></div></div><div><span className="step-icon">♛</span><div><strong>Stay on top.</strong><p>Upgrade. Survive. Repeat.</p></div></div></div>
    </section><aside><section className="leaderboard panel"><div className="panel-heading"><h2>The big shots</h2><span>♛</span></div><div className="panel-subtitle">LIVE LEADERBOARD <span>COINS</span></div><div className="leader-list">{leaders.length ? leaders.slice(0, 7).map((p, i) => <div className={`leader ${p.id === id ? 'is-you' : ''}`} key={p.id}><span className={`rank rank-${i}`}>{String(i + 1).padStart(2, '0')}</span><span className="tiny-avatar" style={{ background: p.color }}>··</span><span className="leader-name">{p.name}{p.id === id && <small> YOU</small>}</span><strong>{p.coins.toLocaleString()}</strong></div>) : <div className="empty-leaders"><span>♛</span><strong>The crown is unclaimed.</strong><p>Be the first to make a name.</p></div>}</div><div className="your-rank"><span>{me ? `Your rank #${rank}` : 'Your name belongs up here.'}</span><span>{me ? `${me.coins} ◈` : '–'}</span></div></section>
      <section className={`shop panel ${mobileShop ? 'mobile-open' : ''}`}><div className="panel-heading"><h2>A little unfair advantage</h2><span>↯</span></div><p className="shop-subtitle">Spend coins. Become a problem.</p>{upgradeSpecs.map(u => { const level = me?.upgrades[u.type] || 0, cost = u.cost * (level + 1); return <button key={u.type} className="upgrade" disabled={!me || !!me.respawnAt || level >= 5 || me.coins < cost} onClick={() => buy(u.type)}><span className="upgrade-icon">{u.icon}</span><span className="upgrade-copy"><strong>{u.name} {level > 0 && <small>LV {level}</small>}</strong><small>{u.detail}</small></span><span className="price">{level >= 5 ? 'MAX' : `${cost} ◈`}</span></button>; })}<div className="shop-foot">{me ? 'Upgrades stay with you after respawning.' : 'Join the arena to unlock upgrades.'}</div></section>
      <section className="activity"><div className="activity-heading"><span>ON THE STREETS</span><span className="live-dot"/></div>{state.events.length ? state.events.slice(0, 3).map(e => <p key={e.id}><strong>{e.attacker}</strong><span> ✳ </span>{e.target}</p>) : <p>Quiet for now. You can change that.</p>}</section>
    </aside></main><footer><span><b>MOB.</b> Enter the chaos.</span><div className="desktop-controls"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>move</span><kbd className="space-key">SPACE</kbd><span>attack</span></div><span className="footer-note">GOOD FRIENDS. GREAT ENEMIES.</span></footer>
    {notice && <div className="toast" role="status">{notice}</div>}
    {help && <div className="modal-backdrop" onClick={() => setHelp(false)}><section className="help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={e => e.stopPropagation()}><button autoFocus className="close" aria-label="Close instructions" onClick={() => setHelp(false)}>×</button><span className="eyebrow">WELCOME TO THE NEIGHBORHOOD</span><h2 id="help-title">Rules? Just a few.</h2><p>Move with <b>WASD or arrow keys</b>. Press or hold <b>Space</b> to attack nearby rivals in every direction. On touchscreens, use the joystick and attack button.</p><p>Each coin is worth <b>2</b>. Knock out a rival to take <b>40% of their coins</b>. Spend yours on upgrades, up to five levels each.</p><p>Respawn in <b>3 seconds</b> with your upgrades. Your spawn shield lasts 3 seconds or until you attack.</p><p>Leaving or disconnecting ends your identity. After 15 minutes without movement, attacks, or purchases, you’re removed. One shared world, up to 50 players.</p><button className="join-button" onClick={() => setHelp(false)}>Got it. Let’s play.</button></section></div>}
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
