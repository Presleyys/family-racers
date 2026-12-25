// Runs the race inside the TV page, and looks after the phones and the keyboard. There is no server.
// Driving and items are in game.js, tracks are in maps.js, and the connections to phones are in link.js.
/* global DRIVERS, MODELS, Link, QRCore */
import { Game, TWISTS } from './game.js';
import { MAPS } from './maps.js';

const store = (area, k, v) => { try { if (v === undefined) return area.getItem(k); area.setItem(k, v); } catch { /* private browsing: carry on without saving */ } return null; };
const game = new Game('beach'); game.drivers = DRIVERS.map(d => d.id);

// ---- Records, kept in this browser ----
try { game.records = JSON.parse(store(localStorage, 'family-racers-records')) || {}; } catch { game.records = {}; }
game.onRecord = records => store(localStorage, 'family-racers-records', JSON.stringify(records));

// ---- The room that phones join. It stays the same if this page is reloaded ----
const room = store(sessionStorage, 'family-racers-room') || Link.code(6); let link = 'wait'; // link: 'wait', 'open' or 'lost'
store(sessionStorage, 'family-racers-room', room);
const joinUrl = () => new URL('join.html#' + room, location.href).href;
function joinCode(text) { // the square code, as a picture
  const { size, data } = QRCore.create(text, {}).modules, k = 10, c = document.createElement('canvas'); c.width = c.height = (size + 2)*k;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[y*size + x]) g.fillRect((x + 1)*k, (y + 1)*k, k, k);
  return c.toDataURL('image/png');
}
let qr = null;
const plain = o => JSON.parse(JSON.stringify(o)); // a copy, so the picture can't change the race
export const info = () => ({ map: plain(game.map), models: MODELS, drivers: DRIVERS, maps: Object.entries(MAPS).map(([id, m]) => ({ id, name: m.name, icon: m.icon })) });
export const joining = () => { if (!qr) qr = { picture: joinCode(joinUrl()), url: joinUrl().replace(/^https?:\/\//, '').replace(/#.*/, '') }; return { ...qr, link }; };

// ---- Choices that anyone can make, on the TV page or on a phone ----
function choose(m) {
  if (m.t === 'nextmap') game.nextMap();
  else if (m.t === 'nextmode') game.nextMode();
  else if (m.t === 'teams') game.setTeams(!game.teams);
  else if (m.t === 'look') game.setLook(m.id);
  else if (m.t === 'go') game.go(m.id);
  else return false;
  return true;
}
export function send(t, id) { // from the TV page
  if (choose({ t, id })) return;
  if (t === 'map' && Object.hasOwn(MAPS, id)) game.chooseMap(id);
  if (t === 'mode') game.setMode(String(id));
  if (t === 'swap') { const p = game.players.find(p => p.colour === id); if (p) game.swapTeam(p); }
  if (t === 'lobby') game.toLobby();
  if (t === 'bot' && game.phase === 'lobby') game.addBot();
  if (t === 'nobot' && game.phase === 'lobby') game.removeBot();
}

// ---- Phones ----
const phones = new Map(); // player -> connection
const tell = (ws, m) => ws.readyState === 1 && ws.bufferedAmount < 60000 && ws.send(JSON.stringify(m));
function arrive(ws) {
  let me = null;
  ws.onmessage = e => {
    if (typeof e.data !== 'string' || e.data.length > 2048) return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (!m || me && choose(m)) return;
    if (m.t === 'join' && typeof m.id === 'string') {
      me = game.players.find(p => p.id === m.id && !p.bot);
      if (!me) {
        if (game.phase !== 'lobby') return tell(ws, { t: 'wait', why: game.cup ? 'A Grand Prix is on. You will join when it ends.' : 'A race is on. You will join the next one.' });
        me = game.addPlayer(m.id, String(m.name || 'Player').slice(0, 10), false, m.help === undefined ? m.easy : m.help); // m.easy: a phone still showing the page from before steering help
        if (!me) return tell(ws, { t: 'wait', why: 'The race is full (6 people).' });
        game.pickDriver(me, m.driver);
      }
      phones.set(me, ws); me.online = true;
    }
    if (!me || !game.players.includes(me)) return;
    if (m.t === 'input') { me.input.steer = Math.max(-1, Math.min(1, Number(m.steer) || 0)); me.input.brake = !!m.brake; }
    if (m.t === 'action') game.action(me, !!m.down);
    if (m.t === 'item') game.useItem(me);
    if (m.t === 'help') game.setHelp(me, m.level);
    if (m.t === 'driver') game.pickDriver(me, m.id);
    if (m.t === 'swap') game.swapTeam(me);
  };
  ws.onclose = () => {
    if (!me || phones.get(me) !== ws) return;
    phones.delete(me); me.online = false; me.input = {};
    if (game.phase === 'lobby') game.removePlayer(me);
  };
}
function tellPhones() {
  phones.forEach((ws, p) => tell(ws, { t: 'me', map: `${game.map.icon} ${game.map.name}`, phase: game.phase, name: p.name, colour: p.colour, place: p.place, lap: game.lap(p), laps: game.map.laps,
    item: p.item, itemName: game.map.items[p.item], roll: p.roll > 0, spare: p.spareRoll > 0 ? '?' : p.spare, spareName: game.map.items[p.spare], feel: p.feel, air: p.air && p.fall <= 0, charge: p.drift ? game.charged(p) : 0, finished: p.finished, driver: p.driver, mode: game.mode, teams: game.teams, team: p.team, gained: p.gained, points: p.points,
    mirror: game.mirror, night: game.night, twist: TWISTS[game.twist] || null, more: !!game.awards, award: game.phase === 'awards' ? game.awards.find(a => a.colour === p.colour) : null, record: game.results ? game.results.find(r => r.colour === p.colour).raceRecord : false,
    cup: game.cup && { race: game.cup.race + 1, of: game.cup.maps.length, next: game.lastRace() ? null : MAPS[game.cup.maps[game.cup.race + 1]].name },
    rank: game.phase === 'podium' ? game.standings().indexOf(p) + 1 : 0, taken: game.phase === 'lobby' ? Object.fromEntries(game.players.filter(q => q !== p && !q.bot).map(q => [q.driver, q.name])) : null }) !== false && (p.feel = undefined));
}

// ---- One person on the keyboard ----
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'brake', KeyS: 'brake', Space: 'drift', Enter: 'item', KeyE: 'item' };
const STEER_IN = 5, STEER_OUT = 10; // how quickly a held key turns the wheel, and how quickly it straightens (full turns a second)
let typist = null, wheel = 0; const held = new Set(); // held: the keys that are down now
const pressed = what => [...held].some(code => KEYS[code] === what), racing = () => typist && ['countdown', 'race'].includes(game.phase);
export const keyboard = {
  name: () => store(localStorage, 'sleigh-name') || '', help: () => store(localStorage, 'racer-help') || (store(localStorage, 'sleigh-easy') === '1' ? '2' : '0'), // sleigh-easy: the old kid mode
  full: () => game.players.filter(p => !p.bot).length >= 6,
  join(name, help) {
    if (typist || game.phase !== 'lobby') return;
    typist = game.addPlayer(Link.code(20), name.slice(0, 10), false, help); if (!typist) return;
    store(localStorage, 'sleigh-name', name); store(localStorage, 'racer-help', String(help)); game.pickDriver(typist, store(localStorage, 'racer-driver'));
  },
  leave() { if (typist && game.phase === 'lobby') { game.removePlayer(typist); typist = null; } },
  nextHelp() { if (typist) { game.setHelp(typist, (typist.help + 1) % 3); store(localStorage, 'racer-help', String(typist.help)); } },
  nextDriver() { // the next one that no other person has
    if (!typist) return; const all = game.drivers, free = d => !game.players.some(p => p !== typist && !p.bot && p.driver === d), at = all.indexOf(typist.driver);
    for (let k = 1; k < all.length; k++) { const d = all[(at + k) % all.length]; if (free(d)) { game.pickDriver(typist, d); store(localStorage, 'racer-driver', d); return; } }
  },
};
addEventListener('keydown', e => {
  if (!racing() || !KEYS[e.code] || e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); if (e.repeat) return;
  const was = pressed('drift'); held.add(e.code);
  if (KEYS[e.code] === 'item') game.useItem(typist);
  if (KEYS[e.code] === 'drift' && !was) game.action(typist, true);
});
const release = code => { if (!held.delete(code)) return; if (typist && KEYS[code] === 'drift' && !pressed('drift')) game.action(typist, false); };
addEventListener('keyup', e => release(e.code)); addEventListener('blur', () => [...held].forEach(release));
function drive(dt) { // turns the wheel gradually, so that a tap is a small correction
  if (!typist) return; const want = pressed('right') - pressed('left'), by = (want && want*wheel >= 0 ? STEER_IN : STEER_OUT)*dt;
  wheel += Math.max(-by, Math.min(by, want - wheel)); typist.input.steer = wheel; typist.input.brake = pressed('brake');
}

// ---- Time. The TV page calls advance() for each picture it draws, so the race and the picture always match ----
let last = performance.now(), since = 0;
export function advance() {
  const now = performance.now(); let dt = Math.min(0.1, (now - last)/1000); last = now; since += dt; drive(dt);
  for (; dt > 0; dt -= 0.02) game.step(Math.min(dt, 0.02));
  if (since >= 1/16) { since = 0; tellPhones(); }
  return { ...plain(game.snapshot()), link, room, typist: typist && typist.colour };
}
setInterval(() => { if (performance.now() - last > 400) tellPhones(); }, 250); // behind another tab the race waits, but phones can still join
Link.host(room, arrive, working => { link = working ? 'open' : 'lost'; });
