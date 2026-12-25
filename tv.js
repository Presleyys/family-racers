// TV page: splits the screen into one same-sized box per person, and draws the place, laps, items and map over the top.
/* global createView, loadModels, driverPictures, THEMES, Sound */
import { advance, info as gameInfo, joining, keyboard, send } from './host.js';
const $ = id => document.getElementById(id), hud = $('hud'), g = hud.getContext('2d'), card = $('card');
let info, map, view, models, loading, S, shown = '', mapPicture, pictures = {}; const sound = new Sound();
const TEAMS = [['🦁', 'Lions', '#f9a825'], ['🦈', 'Sharks', '#1e88e5']], MODES = { single: 'Single race', short: 'Grand Prix · 3 maps', full: 'Grand Prix · 5 maps', mystery: '🎲 Mystery race' };
const COLOURS = ['#e53935','#1e88e5','#43a047','#fdd835','#8e24aa','#fb8c00','#00acc1','#ec407a'];
const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
const th = n => ['st', 'nd', 'rd'][n - 1] || 'th';
const clockText = s => s === null ? 'Did not finish' : `${Math.floor(s/60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const ICONS = { boost: '🚀', shield: '🛡️', giant: '💪', pie: '🥧', paint: '🎨' };
const icon = item => ICONS[item] || (map.items[item] || ['❔'])[0];

function news(state) { S = state; S.players.forEach(p => p.badge = S.teams ? TEAMS[p.team][0] : ''); menu(); sound.update(S, map); }
const typing = e => e.target.closest && e.target.closest('dialog'); // while the keyboard player types a name, letters are only letters
addEventListener('keydown', e => { if (typing(e)) return; if (e.code === 'Space' && !e.repeat) { e.preventDefault(); send('go', S && S.phase); } if (e.code === 'ArrowRight') send('nextmap'); });

// Sound starts with the first click or key press on this page, because browsers do not allow it before that
const wake = () => { sound.wake(); setTimeout(() => { shown = ''; if (S) menu(); }, 150); }; for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => sound.ready || wake());
const flipSound = () => { if (sound.ready) sound.toggle(); shown = ''; menu(); }; addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !typing(e)) flipSound(); }); // M turns it on and off
function menu() {
  if (S.world !== map.world) return; // the next map is still loading
  const key = JSON.stringify([S.phase, S.results, S.mode, S.teams, S.cup, S.mirror, S.night, S.phase === 'lobby' && S.record, S.awards, sound.on, sound.ready, S.link, S.room, S.typist, (typist() || {}).help, S.phase === 'lobby' && S.players.map(p => [p.name, p.colour, p.help, p.driver, p.team])]);
  if (key === shown) return; shown = key;
  card.style.display = S.phase === 'lobby' || S.phase === 'results' || S.phase === 'awards' || S.phase === 'podium' ? '' : 'none'; $('panel').className = card.className = S.phase;
  if (S.phase === 'lobby') card.innerHTML = lobby();
  if (S.phase === 'results') card.innerHTML = results();
  if (S.phase === 'awards') card.innerHTML = awards();
  if (S.phase === 'podium') card.innerHTML = `<div>${S.board.standings.map((r, i) => `<span class="chip" style="background:${r.colour}">${i + 1}. ${badge(r)}${esc(r.name)} · ${r.points}</span>`).join('')}</div><button class="go" onclick="send('go', 'podium')">Finish</button>`;
}
const badge = r => S.teams ? TEAMS[r.team][0] + ' ' : '', mapOf = id => info.maps.find(m => m.id === id);
const face = r => { const src = pictures[`${r.driver}-${r.colour.slice(1)}`]; return src ? `<img class="face" src="${src}" alt="">` : ''; };
const typist = () => S.players.find(p => p.colour === S.typist);
const helpButton = p => `<button class="pick${p.help ? ' on' : ''}" title="${['You do all the steering', 'Leans into bends a little for you', 'Takes the bends, you choose your side'][p.help]}" onclick="keyboard.nextHelp()">Steering help: ${['off', 'some ⭐', 'lots ⭐⭐'][p.help]}</button>`; // for the keyboard player
function lobby() {
  const tile = p => `<div class="racer" style="background:${p.colour}">${face(p) || '<b>🏎️</b>'}<span>${esc(p.name)}${p.bot ? ' 🤖' : p.help ? ' ' + '⭐'.repeat(p.help) : ''}</span>${S.teams ? `<button onclick="send('swap', '${p.colour}')" title="Swap team">⇄</button>` : ''}</div>`;
  const join = joining(), me = typist(), visits = S.cup ? S.cup.maps : [], on = (yes, extra = '') => `class="${extra}${yes ? ' on' : ''}"`;
  const row = S.teams ? `<div class="teams">${TEAMS.map(([icon, name, colour], n) => `<div style="border-color:${colour}"><h2>${icon}&nbsp; ${name}</h2>${S.players.filter(p => p.team === n).map(tile).join('')}</div>`).join('')}</div>` : S.players.map(tile).join('');
  return `<h1>🏁 Family Racers</h1><div class="cols"><div><img src="${join.picture}" alt="Join code"><p>${S.link === 'open' ? 'Scan to join with a phone' : S.link === 'wait' ? 'Getting ready for phones…' : 'Phones can\'t join right now.<br>Still trying…'}<br>Room code <b>${S.room}</b></p><p class="small where">${esc(join.url)}</p></div>
    <div><div>${info.maps.map((m, k) => { const n = visits.indexOf(m.id); return `${k === 5 ? '<br>' : ''}<button ${on(m.id === map.id, 'map' + (n > 0 ? ' later' : ''))} onclick="send('map', '${m.id}')">${n >= 0 ? `<i>${n + 1}</i>` : ''}<span>${m.icon}</span>${esc(m.name).replace('-8', '\u20118')}</button>`; }).join('')}</div>
    <div>${Object.entries(MODES).map(([id, name]) => `<button ${on(S.mode === id, 'pick')} onclick="send('mode', '${id}')">${name}</button>`).join('')}<button ${on(S.teams, 'pick')} onclick="send('teams')">🦁🦈 Teams: ${S.teams ? 'on' : 'off'}</button></div>
    <div><button ${on(S.mirror, 'pick look')} onclick="send('look', 'mirror')">🪞 Mirror: ${S.mirror ? 'on' : 'off'}</button><button ${on(S.night, 'pick look')} onclick="send('look', 'night')">🌙 Night: ${S.night ? 'on' : 'off'}</button><button class="pick" onclick="flipSound()">${!sound.ready ? '🔇 Click here for sound' : sound.on ? '🔊 Sound: on' : '🔇 Sound: off'}</button></div>
    <p class="best">${S.mode === 'mystery' ? 'A surprise map with a surprise twist!' : bests(S.record)}</p></div></div>
    <div class="racers">${row || '<p>Waiting for racers… up to 6 people, on phones or this keyboard</p>'}</div>
    ${me ? `<div class="typist">⌨️ ${esc(me.name)} <button class="pick" onclick="keyboard.nextDriver()">${esc(info.drivers.find(d => d.id === me.driver).name)} ▸</button>${helpButton(me)}<button class="pick" onclick="askName()">Keys</button><button class="pick" onclick="keyboard.leave()">Leave</button></div>` : ''}
    ${me || S.players.filter(p => !p.bot).length >= 6 ? '' : '<button class="keys" onclick="askName()">⌨️ Play with the keyboard</button>'}<button onclick="send('bot')">+ Computer racer</button><button onclick="send('nobot')">− Computer racer</button>
    <button class="go" onclick="send('go', 'lobby')">Start ${S.cup ? 'Grand Prix' : 'race'}</button>${S.teams ? '<p class="small">Computer racers will even up the teams.</p>' : ''}`;
}
const lapText = s => s.toFixed(2) + 's', holder = r => `${esc(r.name)}${r.help || r.easy ? ' ' + '⭐'.repeat(r.help || 2) : ''}`;
const bests = r => !r.lap && !r.race ? 'No records on this map yet. Go and set one!' : `🏅 Family records &nbsp; ${[r.lap && `Best lap <b>${lapText(r.lap.time)}</b> ${holder(r.lap)}`, r.race && `Best race <b>${clockText(r.race.time)}</b> ${holder(r.race)}`].filter(x => x).join(' &nbsp;·&nbsp; ')}`;
function onward() { // the button that carries on after a race
  const cup = S.cup, last = !cup || cup.race === cup.maps.length - 1, next = cup && !last && mapOf(cup.maps[cup.race + 1]), stop = next ? `<button onclick="send('lobby')">Stop the Grand Prix</button>` : '';
  return `<button class="go" onclick="send('go', '${S.phase}')">${S.phase === 'results' && S.more ? '🎖️ Silly awards' : next ? `Next race: ${next.icon} ${esc(next.name)}` : cup ? '🏆 See the podium' : 'Race again'}</button>${stop}`;
}
function awards() {
  return `<h1>🎖️ Silly awards</h1><div class="awards">${S.awards.map((a, i) => `<div class="award" style="background:${a.colour};animation-delay:${(1.2 + i*0.25).toFixed(2)}s"><b>${a.icon}</b><h2>${a.title}</h2><p>${esc(a.text)}</p><div class="who">${face(a)}${badge(a)}${esc(a.name)}</div></div>`).join('')}</div>${onward()}`;
}
function results() {
  const { teams, standings } = S.board, cup = S.cup, points = cup || teams, medal = i => ['🥇', '🥈', '🥉'][i] || i + 1;
  const who = r => `<td>${face(r)}</td><td><span class="chip" style="background:${r.colour}">${badge(r)}${esc(r.name)}${r.bot ? ' 🤖' : ''}</span></td>`;
  const score = ([a, b]) => `<span style="color:${TEAMS[0][2]}">🦁 ${a}</span> – <span style="color:${TEAMS[1][2]}">${b} 🦈</span>`, name = n => TEAMS[n][0] + ' ' + TEAMS[n][1];
  const race = `<table>${S.results.map((r, i) => `<tr><td>${medal(i)}</td>${who(r)}<td>${clockText(r.time)}${r.raceRecord ? ' <span class="rec">🏅 New record!</span>' : r.lapRecord ? ` <span class="rec">🏅 Best lap ${lapText(r.lap)}</span>` : ''}</td>${points ? `<td>+${r.gained}</td>` : ''}</tr>`).join('')}</table>`;
  const title = teams ? `${name(teams.raceWinner)} win${cup ? ' this race' : ''}! <small>${score(teams.race)}</small>` : cup ? `Race ${cup.race + 1} of ${cup.maps.length}: ${esc(map.name)}` : '🏆 Results';
  return `<h1>${title}</h1><div class="cols"><div>${cup ? '<h2>This race</h2>' : ''}${race}</div>${cup ? `<div><h2>Grand Prix so far${teams ? ` &nbsp; ${score(teams.total)}` : ''}</h2><table>${standings.map((r, i) => `<tr><td>${i + 1}</td>${who(r)}<td>${r.points}</td></tr>`).join('')}</table></div>` : ''}</div>
    ${S.cup ? '' : `<p class="best">${S.twist ? S.twist[0] + ' ' + S.twist[1] + ' on ' + esc(map.name) : bests(S.record)}</p>`}${typist() ? helpButton(typist()) : ''}${onward()}`;
}

// ---- The map from above ----
function drawMapPicture() {
  const c = document.createElement('canvas'); c.width = 1600; c.height = 900;
  const b = c.getContext('2d'), z = map.zoom, T = map.track, N = map.N, half = map.half/z, look = THEMES[map.theme], pit = look.sea || look.sky[0], canyon = map.theme === 'canyon';
  b.fillStyle = canyon ? '#a5502c' : pit; b.fillRect(0, 0, 1600, 900); const k36 = Math.min(1, 3.6/z*1.25); // the race track maps are bigger, so everything on them is drawn smaller
  if (look.land3d === 'field') {
    b.fillStyle = look.land; b.fillRect(0, 0, 1600, 900); for (const w of map.water) { b.beginPath(); w.forEach(([x, y]) => b.lineTo(x/z, y/z)); b.closePath(); b.fillStyle = look.sea; b.strokeStyle = look.shoulder; b.lineWidth = 14; b.stroke(); b.fill(); }
  } else if (look.sea) {
    b.fillStyle = look.sand; b.beginPath(); b.roundRect(10, 6, 1580, 888, 130); b.fill();
    b.fillStyle = look.land; b.beginPath(); b.roundRect(80, 70, 1440, 760, 110); b.fill();
    b.fillStyle = canyon ? '#6e2f1a' : pit; map.paths.flatMap(P => P.id ? P.track.slice(P.a, P.a + P.len) : T).filter(p => p.gap).forEach(p => { b.beginPath(); b.arc(p.x/z, p.y/z, 88, 0, 7); b.fill(); if (p.x/z < 200) b.fillRect(0, p.y/z - 60, 100, 120); });
  } else for (let k = 0; k < 240; k++) { b.fillStyle = k % 9 ? '#ffffffa0' : '#ffe04a'; b.beginPath(); b.arc((k*617) % 1600, (k*k*131 + k*47) % 900, 1.5 + k % 3, 0, 7); b.fill(); }
  if (map.spots && map.spots.runwayA) { // the runway
    const [ax, ay] = map.spots.runwayA, [bx, by] = map.spots.runwayB; b.strokeStyle = '#4b525c'; b.lineWidth = 52; b.beginPath(); b.moveTo(ax/z, ay/z); b.lineTo(bx/z, by/z); b.stroke(); b.strokeStyle = '#fff'; b.lineWidth = 4; b.setLineDash([26, 20]); b.stroke(); b.setLineDash([]);
  }
  // Every bit of road, lowest first, so that bridges go on top. The second roads are drawn as well.
  const bits = map.paths.flatMap(P => { const from = P.id ? P.a : 0, n = P.id ? P.len : N; return Array.from({ length: n }, (_, k) => [P.track[from + k], P.track[(from + k + 1) % P.N]]); }).filter(([p, q]) => !p.gap && !q.gap).sort((x, y) => x[0].h - y[0].h);
  const piece = ([p, q], w, colour) => { b.strokeStyle = colour; b.lineWidth = w; b.lineCap = 'round'; b.beginPath(); b.moveTo(p.x/z, p.y/z); b.lineTo(q.x/z, q.y/z); b.stroke(); }, line = (extra, colour, pick) => bits.filter(pick).forEach(e => piece(e, e[0].half/z*2 + extra, colour(e[0])));
  for (const high of [false, true]) { const pick = e => e[0].bridge === high; line(26*k36, () => high ? look.wood[1] : look.shoulder, pick); line(8*k36, () => '#fff', pick); line(0, p => p.rough ? look.shoulder : high ? look.plank[0] : look.road[1], pick); }
  bits.filter(e => e[0].ramp).forEach(e => piece(e, e[0].half/z*2, '#ffb300')); map.paths.forEach(P => P.pads.forEach(d => { for (let k = 0; k < d.len; k++) piece([P.track[(d.from+k) % P.N], P.track[(d.from+k+1) % P.N]], half, '#00b8ff'); }));
  const s = T[0]; b.save(); b.translate(s.x/z, s.y/z); b.rotate(s.d); for (let k = 0; k < 8; k++) for (let r = 0; r < 2; r++) { b.fillStyle = (k+r) % 2 ? '#111' : '#fff'; b.fillRect(r*9.6 - 9, k*half/4 - half, 9.6, half/4); } b.restore();
  const shed = T.filter(p => p.shed); if (shed.length) { const p = shed[0], q = shed[shed.length - 1]; b.lineCap = 'butt'; for (const [w, c] of map.theme === 'candy' ? [[116, '#fff1d6'], [98, '#ff5fa8']] : map.theme === 'space' ? [[104, '#4b4f7a'], [90, '#dfe4f4']] : [[104, '#2b3038'], [92, '#ff8a2a']]) { b.strokeStyle = c; b.lineWidth = w; b.globalAlpha = 0.85; b.beginPath(); b.moveTo(p.x/z, p.y/z); b.lineTo(q.x/z, q.y/z); b.stroke(); } b.globalAlpha = 1; } // the roof of the hangar, cake or space station
  if (map.rail != null) { const p = T[map.rail]; b.save(); b.translate(p.x/z, p.y/z); b.rotate(p.d + Math.PI/2); b.fillStyle = '#7a5230'; for (let k = -6; k <= 6; k++) b.fillRect(k*11 - 2.5, -11, 5, 22); b.fillStyle = '#3a4150'; for (const q of [-7, 4]) b.fillRect(-72, q, 144, 3.5); b.restore(); } // the railway
  if (map.look.night) { b.globalCompositeOperation = 'multiply'; b.fillStyle = '#6f7fc0'; b.fillRect(0, 0, 1600, 900); }
  return c;
}
const minis = new Map();
function drawMap(x, y, w, h, me) { // fits the map in a space and marks everyone on it
  const s = Math.min(w/1600, h/900), ox = x + (w - 1600*s)/2, oy = y + (h - 900*s)/2, z = map.zoom, big = Math.max(s, 0.3);
  const mw = Math.max(1, Math.round(1600*s)), mh = Math.max(1, Math.round(900*s)); let mini = minis.get(mw); // shrunk once, not in every frame
  if (!mini) { if (minis.size > 6) minis.clear(); mini = document.createElement('canvas'); mini.width = mw; mini.height = mh; const b = mini.getContext('2d'); b.imageSmoothingQuality = 'high'; b.drawImage(mapPicture, 0, 0, mw, mh); minis.set(mw, mini); }
  g.drawImage(mini, ox, oy);
  if (S.phase === 'lobby') return;
  [...S.players].sort((a, b) => (a === me) - (b === me) || b.bot - a.bot || b.place - a.place).forEach(p => { const px = ox + p.x/z*s, py = oy + p.y/z*s, r = (me ? (p === me ? 34 : 17) : p.bot ? 15 : 24)*big;
    g.beginPath(); g.arc(px, py, r, 0, 7); g.fillStyle = p.colour; g.fill(); g.lineWidth = r*0.28; g.strokeStyle = '#fff'; g.stroke();
    if (!p.bot && s > 0.25) { g.font = `800 ${34*big}px system-ui`; text(p.name, px, py - 44*big); } });
}
function text(t, x, y, colour = '#fff') { g.lineJoin = 'round'; g.strokeStyle = '#000b'; g.lineWidth = Math.max(3, parseInt(g.font.match(/([\d.]+)px/)[1])*0.18); g.strokeText(t, x, y); g.fillStyle = colour; g.fillText(t, x, y); }
function pill(x, y, w, h, colour) { g.fillStyle = colour; g.beginPath(); g.roundRect(x, y, w, h, h*0.3); g.fill(); }

function drawOverview(x, y, w, h) { // the spare box: map and running order
  g.fillStyle = '#0b2239'; g.fillRect(x, y, w, h);
  const mh = Math.min(h*0.7, w*9/16), rows = Math.ceil(S.players.length/2), rh = Math.min((h - mh)/(rows + 0.4), h*0.085), fs = rh*0.56;
  drawMap(x, y, w, mh); g.textBaseline = 'middle'; g.font = `700 ${fs}px system-ui`;
  [...S.players].sort((a, b) => a.place - b.place).forEach((p, i) => { const c = Math.floor(i/rows), bx = x + w*(0.015 + c*0.49), by = y + mh + rh*(0.2 + i % rows), bw = w*0.475;
    pill(bx, by, bw, rh*0.88, p.colour); g.textAlign = 'left'; text(`${p.place}. ${p.badge}${p.name}`, bx + fs*0.5, by + rh*0.46);
    g.textAlign = 'right'; text(p.finished !== null ? '🏁 ' + clockText(p.finished) : p.gone ? 'phone lost' : `Lap ${p.lap}/${map.laps}`, bx + bw - fs*0.5, by + rh*0.46); });
  g.textAlign = 'center';
}

// ---- One person's box ----
const extra = new Map(); // per person: message and paint being shown
const teamScore = () => [0, 1].map(n => S.players.reduce((t, p) => t + (p.team === n ? [10, 8, 6, 5, 4, 3, 2, 1][p.place - 1] : 0), 0)); // if the race ended now
function drawBox(p, x, y, w, h, now, roomForMap) {
  const u = Math.min(h/540, w/640), e = extra.get(p.colour) || { notes: p.notes, until: 0, blobs: [], roll: 0 }; extra.set(p.colour, e);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.textBaseline = 'middle'; g.textAlign = 'center';
  if (p.boost || p.slip) { // speed lines
    g.strokeStyle = p.boost ? '#ffffffb0' : '#ffffff60'; g.lineWidth = 3*u; g.beginPath();
    for (let k = 0; k < 26; k++) { const a = Math.random()*6.28, r = 0.62 + Math.random()*0.2; g.moveTo(x + w/2 + Math.cos(a)*w*r*0.75, y + h/2 + Math.sin(a)*h*r*0.75); g.lineTo(x + w/2 + Math.cos(a)*w*0.8, y + h/2 + Math.sin(a)*h*0.8); } g.stroke();
  }
  if (p.paint > 0) { // paint on the screen
    if (!e.blobs.length) for (let k = 0; k < 7; k++) e.blobs.push({ x: 0.12 + Math.random()*0.76, y: 0.08 + Math.random()*0.6, r: 0.07 + Math.random()*0.1, c: ['#ff4f9a', '#7e57ff', '#19c37d', '#ffb300'][k % 4], n: Math.random()*9 });
    g.globalAlpha = Math.min(1, p.paint)*0.93;
    e.blobs.forEach(b => { const bx = x + b.x*w, by = y + b.y*h + (5 - p.paint)*h*0.018, r = b.r*h; g.fillStyle = b.c; g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill();
      for (let k = 0; k < 7; k++) { const a = k*0.9 + b.n; g.beginPath(); g.arc(bx + Math.cos(a)*r*1.05, by + Math.sin(a)*r*1.05, r*(0.2 + 0.12*Math.sin(k*5 + b.n)), 0, 7); g.fill(); } g.fillRect(bx - r*0.12, by, r*0.24, r*1.7); });
    g.globalAlpha = 1;
  } else e.blobs = [];

  g.font = `800 ${24*u}px system-ui`; const label = p.badge ? p.badge + ' ' + p.name : p.name, long = g.measureText(label).width; if (long > 154*u) g.font = `800 ${24*u*154*u/long}px system-ui`; const nw = g.measureText(label).width + 28*u; pill(x + 14*u, y + 14*u, nw, 38*u, p.colour); text(label, x + 14*u + nw/2, y + 34*u);
  if (S.teams && S.phase === 'race') { const [a, b] = teamScore(); g.font = `800 ${22*u}px system-ui`; pill(x + 14*u, y + 58*u, 138*u, 34*u, '#0b2239a8'); text(`🦁 ${a} – ${b} 🦈`, x + 83*u, y + 76*u); }
  if (roomForMap) { const mw = 176*u, mh = mw*9/16; g.globalAlpha = 0.88; drawMap(x + w - mw - 14*u, y + 14*u, mw, mh, p); g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 2.5*u; g.strokeRect(x + w - mw - 14*u, y + 14*u, mw, mh); }
  // item, under the name
  const ix = x + 54*u, iy = y + (S.teams && S.phase === 'race' ? 138 : 98)*u; g.fillStyle = '#0b2239a0'; g.beginPath(); g.arc(ix, iy, 36*u, 0, 7); g.fill(); g.strokeStyle = p.item && !p.roll ? '#ffd23f' : '#ffffffb0'; g.lineWidth = 4*u; g.stroke();
  if (p.item) { const all = ['boost', 'ball', 'slick', 'shield', 'paint', 'giant', 'pie']; g.font = `${40*u}px system-ui`; g.fillStyle = '#fff'; g.fillText(icon(p.roll ? all[Math.floor(now/80) % all.length] : p.item), ix, iy + 2*u);
    if (p.spare) { const sx = ix + 66*u, sy = iy + 12*u; g.fillStyle = '#0b2239a0'; g.beginPath(); g.arc(sx, sy, 22*u, 0, 7); g.fill(); g.strokeStyle = '#ffffffb0'; g.lineWidth = 3*u; g.stroke(); // the reserve
      g.font = `${23*u}px system-ui`; g.fillStyle = '#fff'; g.fillText(icon(p.spareRoll ? all[Math.floor(now/80 + 3) % all.length] : p.spare), sx, sy + 1*u); } }
  // laps and coins, bottom left
  g.font = `800 ${25*u}px system-ui`; g.textAlign = 'left'; pill(x + 14*u, y + h - 54*u, 206*u, 40*u, '#0b2239a8'); text(`🏁 ${p.lap}/${map.laps}`, x + 26*u, y + h - 33*u); text(String(p.coins), x + 164*u, y + h - 33*u);
  g.beginPath(); g.arc(x + 143*u, y + h - 34*u, 13*u, 0, 7); g.fillStyle = '#ffc400'; g.fill(); g.lineWidth = 3*u; g.strokeStyle = '#fff1b0'; g.stroke();
  // place, bottom right
  g.textAlign = 'right'; const pc = ['#ffd23f', '#e3ecf5', '#ffb074'][p.place - 1] || '#ffffff'; g.font = `italic 900 ${46*u}px system-ui`; const tw = g.measureText(th(p.place)).width; text(th(p.place), x + w - 16*u, y + h - 34*u, pc);
  g.font = `italic 900 ${108*u}px system-ui`; text(String(p.place), x + w - 20*u - tw, y + h - 60*u, pc);
  g.textAlign = 'center';
  if (p.warn) { g.font = `900 ${32*u}px system-ui`; if (now % 400 < 260) text('🥧 Pie coming!', x + w/2, y + 70*u, '#ffd23f'); }
  if (p.notes !== e.notes) { e.notes = p.notes; e.until = now + 1700; }
  if (now < e.until && S.phase === 'race' && p.finished === null) { g.font = `900 ${34*u}px system-ui`; text(p.note, x + w/2, y + h*0.36); }
  if (p.finished !== null && S.phase === 'race') { g.font = `900 ${64*u}px system-ui`; text(`${p.place}${th(p.place)}!`, x + w/2, y + h*0.34, pc); g.font = `800 ${34*u}px system-ui`; text(clockText(p.finished), x + w/2, y + h*0.34 + 56*u); }
  if (p.gone && S.phase === 'race') { g.font = `800 ${28*u}px system-ui`; text('Phone lost: driving itself', x + w/2, y + h*0.5); }
  if (S.phase === 'countdown' && S.clock > 3.5) { // say which race this is, or what the mystery is
    const big = S.twist ? S.twist[0] + ' ' + S.twist[1] : map.name, small = S.twist ? '🎲 Mystery race on ' + map.name : `Race ${S.cup.race + 1} of ${S.cup.maps.length}`, note = S.twist ? S.twist[2] : '', wide = (t, size) => { g.font = `900 ${size*u}px system-ui`; return g.measureText(t).width; };
    const tw = Math.min(w*0.96, Math.max(wide(big, 46), wide(small, 26), wide(note, 24)) + 50*u), fitTo = (t, size) => { const k = Math.min(1, (tw - 30*u)/wide(t, size)); g.font = `900 ${size*k*u}px system-ui`; };
    pill(x + (w - tw)/2, y + h*0.3 - 36*u, tw, (note ? 164 : 128)*u, '#0b2239d8'); fitTo(small, 30); text(small, x + w/2, y + h*0.3, '#ffd23f'); fitTo(big, 46); text(big, x + w/2, y + h*0.3 + 50*u); if (note) { fitTo(note, 24); text(note, x + w/2, y + h*0.3 + 98*u, '#d7e6f5'); }
  } else if (S.phase === 'countdown' || (S.phase === 'race' && S.raceTime < 0.9)) { g.font = `900 ${150*u}px system-ui`; text(S.phase === 'race' ? 'GO!' : String(Math.max(1, Math.min(3, Math.ceil(S.clock)))), x + w/2, y + h*0.4, '#ffd23f'); }
  g.restore(); g.strokeStyle = p.colour; g.lineWidth = 6*u; g.strokeRect(x + 3*u, y + 3*u, w - 6*u, h - 6*u);
}

// ---- Every frame ----
let last = performance.now(), quality = 1, width = 0, height = 0, beat = 0;
let showRate = false, rate = 60;
addEventListener('keydown', e => { if (e.code === 'KeyF' && !typing(e)) showRate = !showRate; }); // F shows frames per second
// If races run slowly, the picture gets a little simpler, one step at a time: [sharpness, how far little things are drawn]
const STEPS = [[1, 1], [0.88, 0.8], [0.76, 0.7], [0.65, 0.6], [0.55, 0.5]], pace = { step: 0, time: 0, frames: 0, before: 0, from: 0, tries: 0, done: false };
const setStep = n => { pace.step = n; quality = STEPS[n][0]; };
function adjust(dt) { // looks every 2 seconds of racing. If two steps in a row don't help, the screen is simply a slow one (some TVs only show 30 pictures a second), so it goes back to how it was
  if (pace.done || document.visibilityState !== 'visible' || S.phase !== 'race') { pace.time = pace.frames = 0; return; }
  pace.time += dt; pace.frames++; if (pace.time < 2) return;
  const each = pace.time/pace.frames; pace.time = pace.frames = 0;
  if (pace.before) { if (each < pace.before*0.93) { pace.before = pace.tries = 0; } else if (++pace.tries >= 2) { setStep(pace.from); pace.done = true; return; } }
  if (each < 0.0215) { pace.before = pace.tries = 0; return; }
  if (pace.step === STEPS.length - 1) { pace.done = true; return; }
  if (!pace.before) { pace.before = each; pace.from = pace.step; } setStep(pace.step + 1);
}
function fit() { // sharp enough for a TV, and turns itself down if the Mac struggles
  const w = Math.round(Math.min(innerWidth*devicePixelRatio, 1920) * quality), h = Math.round(w*innerHeight/innerWidth);
  if (w === width && h === height) return false;
  width = w; height = h; view.size(w, h); hud.width = w; hud.height = h; return true;
}
function frame(now) {
  requestAnimationFrame(frame); news(advance()); if (!innerWidth) return;
  if (S.world !== map.world) { loadMap(); return; }
  const dt = Math.min(0.1, (now - last)/1000); last = now; rate += (1/Math.max(dt, 0.001) - rate)*0.05;
  drawScreen(now, dt);
  if (showRate && (beat % 2 === 0 || S.phase !== 'race')) { g.font = `800 ${height*0.03}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; text(`${Math.round(rate)} fps · ${width} x ${height}`, width/2, height*0.97); }
}
function drawScreen(now, dt) {
  adjust(dt);
  const resized = fit(); view.update(S, dt); const redraw = ++beat % 2 === 0 || resized || S.phase !== 'race'; if (redraw) g.clearRect(0, 0, width, height); // names, laps and the map are drawn in every second frame, which is plenty
  const people = S.players.filter(p => !p.bot), n = people.length;
  if (S.phase === 'lobby' || S.phase === 'countdown') view.warm(); // does nothing unless there are new karts
  if (S.phase === 'lobby') return view.orbit(0, 0, width, height);
  if (S.phase === 'podium') return drawPodium(now, dt);
  if (!n) return drawOverview(0, 0, width, height); // only computer racers: just the map
  const cols = n === 1 ? 1 : n <= 4 ? 2 : 3, rows = n <= 2 ? 1 : 2, w = Math.floor(width/cols), h = Math.floor(height/rows), spare = cols*rows > n; view.see([4600, 4000, 3500, 3500, 3000, 3000][n - 1]*STEPS[pace.step][1]);
  people.forEach((p, i) => { const x = (i % cols)*w, y = Math.floor(i/cols)*h; view.behind(p, x, y, w, h, dt); if (redraw) drawBox(p, x, y, w, h, now, !spare); });
  if (!redraw) return;
  if (spare) drawOverview((n % cols)*w, Math.floor(n/cols)*h, w, h);
  if (S.news && S.phase === 'race') { // somebody has beaten the best lap
    if (newsShown.id !== S.news.id) newsShown = { id: S.news.id, until: now + 3500 };
    if (now < newsShown.until) { const u = height/1080, t = `🏅 NEW LAP RECORD! ${S.news.name}: ${lapText(S.news.time)}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${58*u}px system-ui`; const tw = g.measureText(t).width + 90*u; pill((width - tw)/2, height/2 - 56*u, tw, 112*u, S.news.colour); g.strokeStyle = '#ffd23f'; g.lineWidth = 8*u; g.stroke(); text(t, width/2, height/2 + 3*u); }
  }
}
// ---- The keyboard player's name and keys ----
const ask = $('ask');
function askName() { ask.classList.toggle('in', !!S.typist); $('name').value = keyboard.name(); $('help').value = keyboard.help(); ask.showModal(); if (!S.typist) $('name').select(); }
ask.addEventListener('close', () => { const name = $('name').value.trim(); if (ask.returnValue === 'join' && !S.typist) keyboard.join(name || 'Player', Number($('help').value)); ask.returnValue = ''; });
Object.assign(window, { send, flipSound, keyboard, askName }); // for the buttons above

let confetti = [], newsShown = { id: 0, until: 0 };
function drawPodium(now, dt) {
  const { standings, teams } = S.board, won = teams && standings.filter(r => r.team === teams.winner), order = won ? [...won, ...standings.filter(r => r.team !== teams.winner)] : standings;
  view.podium(order, won ? won.length : 0, 0, 0, width, height);
  if (!confetti.length) confetti = Array.from({ length: 160 }, () => ({ x: Math.random(), y: -Math.random()*1.2, s: 0.5 + Math.random(), c: COLOURS[Math.floor(Math.random()*8)], a: Math.random()*6 }));
  const u = height/1080; confetti.forEach(c => { c.y += dt*0.16*(0.6 + c.s); if (c.y > 1.05) c.y = -0.05; c.a += dt*4*c.s; g.save(); g.translate((c.x + Math.sin(c.a*0.5)*0.012)*width, c.y*height); g.rotate(c.a); g.fillStyle = c.c; g.fillRect(-9*u, -5*u*Math.cos(c.a), 18*u, 10*u*Math.cos(c.a)); g.restore(); });
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${84*u}px system-ui`; text(won ? `${TEAMS[teams.winner][0]} ${TEAMS[teams.winner][1]} win the Grand Prix!` : `🏆 ${order[0].name} wins the Grand Prix!`, width/2, 90*u, '#ffd23f');
  if (won) { g.font = `800 ${50*u}px system-ui`; text(`🦁 ${teams.total[0]} – ${teams.total[1]} 🦈`, width/2, 170*u); }
}
async function loadMap() { // also runs again whenever somebody picks another map
  if (loading) return; loading = true;
  try {
    info = gameInfo(); models = models || await loadModels(info.models); map = info.map; mapPicture = drawMapPicture();
    if (view) view.dispose();
    const c = document.createElement('canvas'); $('gl').replaceWith(c); c.id = 'gl';
    view = createView(c, map, models); view.hearJets(what => sound[what] && sound[what]()); width = height = 0; shown = ''; extra.clear(); minis.clear(); pace.done = false; pace.before = pace.tries = 0; if (S) menu();
  } finally { loading = false; }
}
loadMap().then(() => {
  requestAnimationFrame(frame);
  if (!Object.keys(models.chars).length) return;
  pictures = driverPictures(models.chars, COLOURS); shown = ''; if (S) menu();
}).catch(e => { console.error(e); card.innerHTML = '<h1>🏁 Family Racers</h1><p>Sorry, the game could not start in this browser. It needs 3D graphics (WebGL).<br>Try a recent Chrome, Edge, Safari or Firefox on a computer.</p>'; });
