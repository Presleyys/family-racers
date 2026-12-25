// The race itself: driving, jumping, items and results. No networking in here, so it can be tested on its own.
import { MAPS, buildMap } from './maps.js';

// ---- Settings you can safely change ----
const MAX_PEOPLE = 6, MAX_RACERS = 8;
const TOP_SPEED = 460, TURN = 2.2, GRAVITY = 900, JUMP = 380;
const EDGE_HELP = 3;      // how firmly racers are nudged back near the road edge (0 = off)
const DRIFT_HELP = 1.8;   // how strongly a drift follows the bend by itself (0 = off)
const DRIFT_BOOST = [0.6, 1.4]; // seconds of drifting needed for the small and the big boost
const CATCH_UP = 0.16;    // extra speed for someone a long way behind the leader
const COIN_SPEED = 0.008; // extra speed per coin, up to 10 coins
const BUMP = 1;           // how hard karts bounce off each other (0 = they only push apart)
// Steering help. Each person picks their own on their phone: 0 is off, 1 is some, 2 is lots
const HELP = [
  { follow: 0, edges: 1, speed: 1, grass: 0.68, spin: 1.1, weight: 1 },
  { follow: 1.1, edges: 1.6, speed: 0.98, grass: 0.72, spin: 1.1, weight: 1 },
  { lane: 0.42, gentle: true, edges: 1.6, speed: 0.88, grass: 0.78, spin: 0.75, weight: 1.5 },
];
// follow: how strongly the kart leans into bends by itself
// lane:   the kart takes the bends by itself, and steering only moves it across the road, at most this steeply
// edges:  how firm the nudge back from the road edge is
// speed:  top speed, so the help isn't an advantage for good drivers
// grass:  speed off the road
// spin:   seconds of spinning when hit by an item
// weight: how hard it is for others to push you
// gentle: never falls, and trouble on the road is only a nudge that keeps half your speed
const CHOOSE = 0.25;       // with lots of help, how far you steer towards another road to take it
const helpLevel = v => v === true ? 2 : clamp(Math.round(Number(v)) || 0, 0, 2); // true comes from the old kid mode
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1]; // for 1st, 2nd, 3rd...
const CUPS = { single: 1, short: 3, full: 5, mystery: 1 }; // how many maps each race type visits
const TEAM_SIZE = 4;
const TIME_LIMIT = 100;   // seconds everyone else has to finish after the first person does
// How likely each item is: [for the leader, for last place]
const ITEM_ODDS = { boost: [1, 4], ball: [3, 2], slick: [4, 0.5], shield: [3, 1], paint: [0.7, 2], giant: [0, 2.5], pie: [0, 2] };

// Mystery races: one of these is picked at random, along with a random map
const TWISTS = {
  giants: ['🦣', 'Giant karts', 'Everyone is huge. Mind your elbows!'], moon: ['🌙', 'Moon gravity', 'Every jump goes on and on'],
  pies: ['🥧', 'Pie fight', 'Every present is a pie for whoever is in front of you'], turbo: ['🔥', 'Turbo', 'Everyone is faster'],
  frenzy: ['🎁', 'Item frenzy', 'Two items from every present'], bumper: ['💥', 'Bumper karts', 'Super bouncy bumps'],
  havoc: ['🚧', 'Hazard havoc', 'Twice as many things in the way'], fog: ['🌫️', 'Pea soup', 'Thick fog. Stay on the road!'],
};
// Things that move about on the road: how wide each is, and what it says when it gets you
const FEELS = [undefined, 'box', 'land', 'trick', 'wall', 'bump', 'shield', 'crash', 'hit', 'fall']; // weakest to strongest; how each one buzzes is in phone.html
const HAZARDS = { crab: [24, 'Nipped by a crab!'], beachball: [42, 'Bowled over!'], boulder: [44, 'Flattened by a boulder!'], rockfall: [34, 'Rockfall!'], gumdrop: [28, 'Boing! A gumdrop!'], lollipop: [30, 'Lollipopped!'],
  gobstopper: [42, 'Gobstoppered!'], meteor: [36, 'Meteor strike!'], ufo: [32, 'Zapped by aliens!'], snowball: [44, 'Snowballed!'], snowfigure: [24, 'Snow way!'], bauble: [30, 'Baubled!'],
  suitcase: [26, 'Lost luggage!'], duck: [30, 'Quack!'], log: [38, 'Timber!'], hedgehog: [22, 'Prickly!'], raincloud: [38, 'Soaked!'], teacup: [36, 'Tea time!'], bouncer: [34, 'Boing!'],
  tug: [44, 'Beep beep!'], trolley: [30, 'Runaway trolley!'] };
// Silly awards: [picture, name, what it counts, smallest number that earns it, a typical winning number, how to say it]
const METRES = 25, AWARDS = [
  ['💥', 'Crash Magnet', 'crashes', 6, 45, n => `${n} crashes`], ['🌀', 'Drift King', 'drift', 5, 15, n => `${Math.round(n)} seconds of drifting`], ['🦘', 'Longest Jump', 'jump', 12, 30, n => `${Math.round(n)} metres through the air`],
  ['🥧', 'Pie Face', 'pied', 1, 1.2, n => n > 1 ? `Hit by ${n} pies` : 'Took a pie in the face'], ['🪙', 'Coin Goblin', 'coins', 12, 55, n => `${n} coins grabbed`], ['🎯', 'Sharp Shooter', 'landed', 1, 2, n => n > 1 ? `Hit people ${n} times` : 'Bullseye!'],
  ['😵', 'Dizziest Driver', 'spins', 3, 7, n => `Spun round ${n} times`], ['🕳️', 'Gravity Tester', 'falls', 1, 1.2, n => n > 1 ? `Fell off ${n} times` : 'Fell off, just to check'], ['🌿', 'Lawnmower', 'grass', 5, 25, n => `${Math.round(n)} seconds off the road`],
  ['🗺️', 'Explorer', 'routes', 2, 4.5, n => `Took ${n} other routes`], ['🎁', 'Best Shopper', 'items', 3, 7, n => `Used ${n} items`], ['🧲', 'Tailgater', 'slips', 3, 11, n => `Slipstreamed ${n} times`], ['🎪', 'Show Off', 'tricks', 2, 11, n => `${n} tricks`],
  ['🦀', 'Danger Finder', 'dangers', 2, 6, n => `Found ${n} hazards the hard way`], ['👑', 'Front Runner', 'lead', 10, 65, n => `${Math.round(n)} seconds in the lead`], ['🐌', 'Scenic Route', 'last', 15, 100, n => `${Math.round(n)} seconds enjoying the view from the back`],
], SPARE_AWARDS = [['😎', 'Cool Cucumber', 'Stayed calm the whole way'], ['✨', 'Tidiest Driver', 'Not a hair out of place'], ['🍀', 'Lucky Socks', 'Nothing went wrong. Suspicious'], ['📣', 'Best Engine Noises', 'We all heard you'], ['🧃', 'Pit Stop Champion', 'Snacks were eaten'], ['🌟', 'Good Sport', 'A pleasure to race with']];

const COLOURS = ['#e53935','#1e88e5','#43a047','#fdd835','#8e24aa','#fb8c00','#00acc1','#ec407a'];
const BOTS = ['Ziggy','Sprout','Turbo','Pudding','Biscuit','Jingle','Nutmeg','Rocket'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const angle = a => Math.atan2(Math.sin(a), Math.cos(a)); // wrap to -PI..PI

class Game {
  constructor(mapId = 'beach', notify = () => {}) {
    this.notify = (p, text) => { p.note = text; p.notes = (p.notes || 0) + 1; notify(p, text); }; // a short message for one person
    this.players = []; this.phase = 'lobby'; this.clock = 0; this.raceTime = 0; this.results = null;
    this.mode = 'single'; this.teams = false; this.cup = null; this.board = null; this.since = 0; this.drivers = [];
    this.mirror = false; this.night = false; this.twist = null; this.records = {}; this.onRecord = () => {}; this.news = null; this.awards = null;
    this.setMap(mapId);
  }
  setMap(id, look = { mirror: this.mirror, night: this.night }) { this.map = buildMap(id, look); this.clearTrack(); this.lineUp(); }
  setLook(key) { if (this.phase !== 'lobby' || !['mirror', 'night'].includes(key)) return; this[key] = !this[key]; this.setMap(this.map.id); }
  clearTrack() {
    const fresh = o => ({ ...o, off: 0 });
    this.boxes = this.map.boxes.map(fresh); this.coins = this.map.coins.map(fresh);
    this.slicks = []; this.balls = []; this.pies = []; this.firstFinish = null; this.raceTime = 0;
    this.hazards = this.map.hazards.flatMap(h => { const n = (h.n || 1) * (this.twist === 'havoc' ? 2 : 1); return Array.from({ length: n }, (_, i) => ({ ...h, i, n })); }); this.moveHazards();
    this.bumps = []; this.touching = new Map(); // crashes to show on the TV, and who has just touched whom
  }

  // ---- People and computer racers ----
  addPlayer(id, name, bot, help) {
    if (this.players.length >= MAX_RACERS) { // real people take a computer racer's place
      if (bot || !this.removeBot()) return null;
    }
    if (!bot && this.players.filter(p => !p.bot).length >= MAX_PEOPLE) return null;
    const p = { id, name, bot, help: helpLevel(help), colour: COLOURS.find(c => !this.players.some(q => q.colour === c)), input: {}, online: true, skill: 0.88 + Math.random()*0.09, points: 0, wins: 0, gained: 0 };
    p.team = this.smallerTeam(); p.driver = this.freeDriver();
    this.players.push(p); this.lineUp();
    return p;
  }
  addBot() { const name = BOTS.find(n => !this.players.some(p => p.name === n)); return this.addPlayer('bot-' + name, name, true); }
  setHelp(p, level) { p.help = helpLevel(level); }
  removeBot() { const i = this.players.map(p => p.bot).lastIndexOf(true); if (i < 0) return false; this.players.splice(i, 1); this.lineUp(); return true; }
  removePlayer(p) { this.players = this.players.filter(q => q !== p); this.lineUp(); }

  // ---- Drivers: nobody shares one, and people can take a computer racer's driver ----
  freeDriver() { return this.drivers.find(d => !this.players.some(p => p.driver === d)) || this.drivers[0] || null; }
  pickDriver(p, driver) {
    if (this.phase !== 'lobby' || !this.drivers.includes(driver) || p.driver === driver) return;
    const other = this.players.find(q => q !== p && q.driver === driver);
    if (other && !other.bot) return;
    if (other) other.driver = p.driver;
    p.driver = driver;
  }

  // ---- Teams: 0 is the Lions, 1 is the Sharks ----
  team(n) { return this.players.filter(p => p.team === n); }
  smallerTeam() { const [a, b] = [this.team(0), this.team(1)], people = t => t.filter(p => !p.bot).length; return a.length !== b.length ? +(b.length < a.length) : +(people(b) < people(a)); }
  mates(a, b) { return this.teams && a !== b && a.team === b.team; }
  setTeams(on) {
    if (this.phase !== 'lobby') return;
    this.teams = !!on; if (!on) return;
    [...this.players].sort((a, b) => a.bot - b.bot).forEach((p, i) => p.team = i % 2); // share people out first, then computer racers
  }
  swapTeam(p) { // into a full team only works by trading places with a computer racer
    if (this.phase !== 'lobby' || !this.teams) return;
    const to = 1 - p.team;
    if (this.team(to).length >= TEAM_SIZE) { const bot = this.team(to).find(q => q.bot); if (!bot) return; bot.team = p.team; }
    p.team = to;
  }
  evenTeams() { // computer racers fill the smaller team, so points are fair
    while (this.team(0).length !== this.team(1).length && this.players.length < MAX_RACERS) this.addBot();
  }

  // ---- Race type ----
  setMode(mode) { if (this.phase === 'lobby' && Object.hasOwn(CUPS, mode)) this.mode = mode; }
  nextMode() { const all = Object.keys(CUPS); this.setMode(all[(all.indexOf(this.mode) + 1) % all.length]); }
  cupMaps() { const ids = Object.keys(MAPS), i = ids.indexOf(this.map.id); return ids.map((_, k) => ids[(i + k) % ids.length]).slice(0, CUPS[this.mode]); }

  lineUp(order = this.players) {
    order.forEach((p, i) => {
      const back = 5 + Math.floor(i / 2)*5 + (i % 2)*2, idx = this.map.mod(-back), off = (i % 2 ? 0.4 : -0.4) * this.map.half, at = this.map.place(idx, off);
      Object.assign(p, { x: at.x, y: at.y, h: at.h, g: at.h, a: this.map.track[idx].d, path: this.map.paths[0], ring: -back, idx,
        lapsDone: 0, lapAt: 0, bestLap: null, auto: false, hopped: null, seen: 0, used: null, uses: 0, stats: Object.fromEntries(AWARDS.map(a => [a[2], 0])), f: 0, prog: -back, off, v: 0, vh: 0, kx: 0, ky: 0, turn: 0, steer: 0, air: false, trick: false, fall: 0,
        drift: 0, charge: 0, boost: 0, spin: 0, safe: 0, slip: 0, coins: 0, item: null, roll: 0, spare: null, spareRoll: 0, gap: 0, shield: 0, giant: 0, paint: 0, finished: null, place: i + 1, wait: 0, walled: -9, sent: null, feel: undefined });
    });
  }
  start() {
    if (this.phase !== 'lobby' || !this.players.length) return;
    if (this.teams) this.evenTeams();
    this.players.forEach(p => { p.points = p.wins = p.gained = 0; });
    this.cup = CUPS[this.mode] === 1 ? null : { maps: this.cupMaps(), race: 0 };
    if (this.mode === 'mystery') this.mystery();
    this.begin([...this.players].sort(() => Math.random() - 0.5));
  }
  mystery(twist, id) { // a random map, maybe mirrored or at night, and one odd rule
    const any = list => list[Math.floor(Math.random()*list.length)], ids = Object.keys(MAPS);
    this.chosen = this.map.id; this.twist = twist || any(Object.keys(TWISTS).filter(t => t !== this.lastTwist)); this.lastTwist = this.twist;
    this.setMap(id || any(ids), { mirror: Math.random() < 0.5, night: Math.random() < 0.4, fog: this.twist === 'fog' });
  }
  begin(order) {
    this.clearTrack(); this.lineUp(order); this.results = this.board = this.awards = this.news = null;
    this.clock = this.twist ? 8 : this.cup ? 6 : 3.5; this.setPhase('countdown'); // a Grand Prix shows the name of the map first
  }
  setPhase(phase) { this.phase = phase; this.since = 0; }
  lastRace() { return !this.cup || this.cup.race >= this.cup.maps.length - 1; }
  // The one "carry on" button. from is the screen it was pressed on, so two people pressing together do not skip one.
  go(from) {
    if (from !== this.phase || this.phase !== 'lobby' && this.since < 1) return;
    if (this.phase === 'lobby') this.start();
    else if (this.phase === 'results' && this.awards) this.setPhase('awards'); // the silly awards come before whatever is next
    else if (['results', 'awards'].includes(this.phase) && !this.lastRace()) {
      const order = this.standings().reverse(); // last place starts at the front
      this.setMap(this.cup.maps[++this.cup.race]); this.begin(order);
    }
    else if (['results', 'awards'].includes(this.phase) && this.cup) this.setPhase('podium');
    else if (['results', 'awards', 'podium'].includes(this.phase)) this.toLobby();
  }
  toLobby() {
    this.players = this.players.filter(p => p.bot || p.online); // forget phones that have gone
    const next = this.cup && this.phase === 'podium'; this.cup = null; this.board = null; this.results = null; this.awards = null; this.news = null; this.setPhase('lobby');
    if (this.twist) { this.twist = null; this.setMap(this.chosen); }
    if (next) this.nextMap(); // so the next Grand Prix starts somewhere new
    this.clearTrack(); this.lineUp();
  }

  // ---- The road ----
  // Height of whatever is under a spot. blocked is set when it is inside the side of a raised platform.
  ground(path, idx, f, off, h) {
    const { track, mod, decks } = path, a = track[idx], b = track[mod(idx + 1)];
    if (a.gap) return { h: -Infinity };
    let g = lerp(a.h, b.gap || a.ramp && !b.ramp ? a.h : b.h, f);
    for (const d of decks) {
      const k = mod(idx - d.from) + f; if (k > d.len) continue;
      const top = g + d.rise * Math.min(1, k / d.ramp);
      if (off > d.lo - 14 && off < d.hi + 14 && h < top - 24) return { h: g, blocked: d };
      if (off > d.lo && off < d.hi) g = top;
    }
    return { h: g };
  }
  // How far round the race a place on a path is, in main road samples. ring counts every sample passed on that path.
  progress(path, ring) { return Math.floor(ring/path.N)*this.map.N + path.main[path.mod(ring)]; }
  moveTo(o, path, idx) { o.ring = Math.floor(o.ring/o.path.N)*path.N + idx; o.path = path; } // the same lap on another path
  settle(p) { // work out where across the road someone is
    const q = p.path.track[p.idx]; p.f = clamp(((p.x-q.x)*Math.cos(q.d) + (p.y-q.y)*Math.sin(q.d)) / this.map.step, 0, 0.999);
    p.off = -(p.x-q.x)*Math.sin(q.d) + (p.y-q.y)*Math.cos(q.d); p.prog = this.progress(p.path, p.ring);
  }
  locate(p) { // find the nearest bit of road, looking only near the last spot so nobody can cut across the grass
    const { step } = this.map, { track, mod } = p.path; let best = 0, bd = Infinity;
    for (let k = -8; k <= 8; k++) { const q = track[mod(p.idx + k)], d = (p.x-q.x)**2 + (p.y-q.y)**2; if (d < bd) { bd = d; best = k; } }
    const along = k => { const q = track[mod(p.idx + k)]; return ((p.x-q.x)*Math.cos(q.d) + (p.y-q.y)*Math.sin(q.d)) / step; };
    if (along(best) < 0) best--;
    p.ring += best; p.idx = mod(p.ring); this.settle(p); this.pickRoad(p);
  }
  // Where a second road leaves or joins, the two are side by side at the same height. You are on whichever one you are nearer the middle of.
  pickRoad(p) {
    const main = this.map.paths[0], go = (path, idx) => { this.moveTo(p, path, idx); p.idx = idx; this.settle(p); };
    if (p.path.id && (p.idx <= p.path.a || p.idx >= p.path.a + p.path.len)) return go(main, main.mod(p.path.main[p.idx]));
    const r = p.path.id ? p.path : this.map.paths.find(r => r.id && p.idx > r.a && p.idx < r.b && (p.idx <= r.a + r.zone[0] + 14 || p.idx >= r.b - r.zone[1] - 14)); if (!r) return;
    const inside = p.path.id ? p.idx - r.a : null, leaving = p.path.id ? inside <= r.zone[0] + 2 : p.idx <= r.a + r.zone[0] + 14;
    if (p.path.id && !leaving && inside < r.len - r.zone[1] - 2) { if (p.seen !== r.id && inside > (r.zone[0] + r.len - r.zone[1])/2) { p.seen = r.id; p.stats.routes++; } return; }
    p.seen = 0; let must = null; // the road you have to take when a barrier has shut the other one. It is settled as you reach the fork, so nobody is cut off halfway
    if (leaving && r.gate) { if (p.idx - r.a < 6) p.sent = this.shut(r)[0]; must = p.sent; if (must !== null && (must ? main : r) === p.path) return; }
    const other = p.path.id ? main : r, [from, to] = p.path.id ? (leaving ? [r.a, r.a + r.zone[0] + 14] : [r.b - r.zone[1] - 14, r.b]) : leaving ? [r.a, r.a + r.zone[0]] : [r.a + r.len - r.zone[1], r.a + r.len];
    let best = from, bd = Infinity; for (let i = from; i <= to; i++) { const q = other.track[other.mod(i)], d = (p.x-q.x)**2 + (p.y-q.y)**2; if (d < bd) { bd = d; best = i; } }
    const q = other.track[other.mod(best)], here = p.path.track[p.idx], along = (p.x-q.x)*Math.cos(q.d) + (p.y-q.y)*Math.sin(q.d);
    if (must !== null && Math.abs(along) < 60) return go(other, other.mod(best - (along < 0 ? 1 : 0)));
    if (Math.abs(along) > 60 || Math.abs(q.h - here.h) > 30) return;
    if (leaving && HELP[p.help].lane) { // with lots of help the thumb decides, not where the kart happens to be
      if (p.steer*r.side*(p.path.id ? -1 : 1) > CHOOSE && Math.abs(-(p.x-q.x)*Math.sin(q.d) + (p.y-q.y)*Math.cos(q.d)) < q.wall) go(other, other.mod(best - (along < 0 ? 1 : 0)));
      return;
    }
    if (Math.abs(-(p.x-q.x)*Math.sin(q.d) + (p.y-q.y)*Math.cos(q.d)) - q.wall < Math.abs(p.off) - here.wall - 6) go(other, other.mod(best - (along < 0 ? 1 : 0)));
  }
  // Which road is shut at a fork with barriers (0 for the main one, or null if there are no barriers), and how long until it changes
  shut(r) { if (!r.gate) return [null, 0]; const { every } = r.gate; return [Math.floor(this.raceTime/every) % 2 ? 0 : r.id, every - this.raceTime % every]; }
  shiftTo(p, off) { const d = p.path.track[p.idx].d, by = off - p.off; p.x -= Math.sin(d)*by; p.y += Math.cos(d)*by; p.off = off; }
  ranking() { return [...this.players].sort((a, b) => (a.finished ?? 1e9) - (b.finished ?? 1e9) || (b.prog + b.f) - (a.prog + a.f)); }

  // ---- Items ----
  anyItem(behind) { // behind: 0 for the leader, 1 for last place
    const odds = Object.entries(ITEM_ODDS).map(([k, [first, last]]) => [k, lerp(first, last, behind)]);
    let r = Math.random() * odds.reduce((t, o) => t + o[1], 0);
    return odds.find(o => (r -= o[1]) <= 0)?.[0] || 'boost';
  }
  pickItem(p, behind) {
    let item = this.anyItem(behind); p.gap = 1.5; // one box from each row
    if (this.twist === 'pies') item = behind > 0 ? 'pie' : 'ball';
    if (this.twist === 'frenzy') { p.gap = 0.6; if (!p.item) { p.spare = this.anyItem(behind); p.spareRoll = 1.4; } else if (!p.spare) { p.spare = item; p.spareRoll = 1.1; return; } p.item = p.item || item; p.roll = Math.max(p.roll, 1.1); p.wait = 2 + Math.random()*4; return; }
    if (p.item) { p.spare = item; p.spareRoll = 1.1; } else { p.item = item; p.roll = 1.1; p.wait = 2 + Math.random()*7; }
  }
  useItem(p) {
    if (this.phase !== 'race' || !p.item || p.roll > 0 || p.spin > 0 || p.fall > 0 || p.finished !== null) return;
    let item = p.item; p.item = p.spare; p.roll = Math.max(p.spareRoll, p.spare ? 0.35 : 0); p.spare = null; p.spareRoll = 0; p.wait = 2 + Math.random()*7; // the reserve moves up
    if (item === 'pie' && !this.players.some(q => q.finished === null && q.prog > p.prog && !this.mates(p, q))) item = 'boost'; // nobody to chase
    p.stats.items++; p.used = item; p.uses++;
    if (item === 'boost') p.boost = 1.7;
    if (item === 'shield') p.shield = 12;
    if (item === 'giant') { p.giant = 6; p.spin = 0; }
    if (item === 'ball') this.balls.push({ owner: p, path: p.path, ring: p.ring + 3, off: p.off, life: 3, x: p.x, y: p.y, h: p.h });
    if (item === 'slick') this.slicks.push({ x: p.x - Math.cos(p.a)*70, y: p.y - Math.sin(p.a)*70, h: p.g > -1e3 ? p.g : p.h, life: 30 });
    if (item === 'pie') this.pies.push({ owner: p, path: p.path, ring: p.ring + 2, life: 25, off: p.off, x: p.x, y: p.y, h: p.h + 60 });
    if (item === 'paint') for (const q of this.players) if (q !== p && q.finished === null && !this.mates(p, q)) {
      if (q.shield > 0) { q.shield = 0; this.notify(q, 'Shield blocked the paint!'); } else { q.paint = 5; this.notify(q, `${p.name} threw paint!`); }
    }
  }
  // What a phone should buzz for. Only the strongest thing since the last message to the phone is kept.
  feel(p, kind) { if (!p.bot && FEELS.indexOf(kind) > FEELS.indexOf(p.feel)) p.feel = kind; }
  dropCoins(p, n) { p.coins = Math.max(0, p.coins - n); }
  hit(p, text, beatsShield) {
    if (p.giant > 0 || p.safe > 0 || p.fall > 0 || p.finished !== null) return false;
    if (p.shield > 0 && !beatsShield) { p.shield = 0; p.safe = 0.8; this.feel(p, 'shield'); this.notify(p, 'Shield saved you!'); return true; }
    Object.assign(p, { spin: HELP[p.help].spin, safe: 2.6, shield: 0, boost: 0, drift: 0, charge: 0, v: p.v * 0.35 }); p.stats.spins++; this.feel(p, 'hit');
    this.dropCoins(p, 3); this.notify(p, text); return true;
  }

  // ---- Driving ----
  steerBot(p, dt) {
    // Computer racers take a different mix of roads each lap
    const { paths, step } = this.map, r = !p.path.id && paths.find(r => r.id && p.idx > r.a - 14 && p.idx < r.a + r.zone[0] + 14), shut = r ? r.gate && p.idx > r.a ? p.sent : this.shut(r)[0] : null, path = r && (shut === null ? Math.abs(Math.sin(p.skill*9973 + this.lap(p)*37 + r.id*11)) > 0.6 : shut === 0) ? r : p.path;
    let lane = Math.sin(p.skill*997 + p.prog/70) * 0.55 * path.track[path.mod(p.idx + 10)].half;
    for (const z of this.hazards) if (z.live && z.path === path.id) { const gap = path.mod(z.idx - p.idx); if (gap > 1 && gap < 16 && Math.abs(z.off - lane) < z.r + 38) lane = z.off + (z.off > 0 ? -1 : 1)*(z.r + 48); } // steer round trouble
    const at = this.map.place(p.idx + 10, lane, path);
    p.input = { steer: clamp(angle(Math.atan2(at.y - p.y, at.x - p.x) - p.a) * 2.5, -1, 1) };
    if (p.item && p.roll <= 0 && (p.wait -= dt) <= 0) this.useItem(p);
    if (p.air && !p.trick && Math.random() < dt) this.action(p, true);
  }
  // The drift button: in the air it does a trick, on the road it starts and ends a drift
  action(p, down) {
    if (down && p.air && !p.trick && p.fall <= 0 && p.h - p.g > 4) { p.trick = true; p.stats.tricks++; return; }
    p.input.drift = down;
  }
  drifting(p, dt) {
    const want = p.input.drift && !p.air && p.spin <= 0 && p.v > TOP_SPEED*0.5;
    if (!p.drift && want && Math.abs(p.steer) > 0.15) { p.drift = Math.sign(p.steer); p.charge = 0; }
    if (p.drift && want) p.stats.drift += dt;
    if (p.drift && want) p.charge += dt * (0.7 + 0.5*Math.max(0, p.steer*p.drift));
    if (p.drift && !want && !p.air) { // let go: the longer the drift, the bigger the boost
      if (!p.input.drift && p.spin <= 0) p.boost = Math.max(p.boost, [0, 0.7, 1.3][this.charged(p)]);
      p.drift = 0; p.charge = 0;
    }
  }
  charged(p) { return p.charge > DRIFT_BOOST[1] ? 2 : p.charge > DRIFT_BOOST[0] ? 1 : 0; }
  turnRate(p) {
    const { track, mod } = p.path, { half, open, d } = track[p.idx], s = p.steer, help = HELP[p.help], free = open && Math.sign(p.off) === open; // free: another road joins on this side
    let turn = s * Math.abs(s)**0.6 * TURN;
    if (help.lane && !p.drift) { // hold the bend, and point across the road by as much as they steer
      const slope = clamp(Math.abs(p.off)/half, 0, 1.4), side = Math.sign(p.off), fork = open || track[mod(p.idx + 12)].open, stay = fork && s*fork < CHOOSE; // stay: not steering for the other road, so keep clear of it
      const bend = angle(track[mod(p.idx + 3)].d - track[mod(p.idx - 1)].d) / (4*this.map.step) * p.v, near = s*side > 0 && !free ? clamp((slope - 0.3) / 0.5, 0, 1) : 0; // near an edge, steering towards it does less
      let to = s*help.lane*(1 - near); if (stay) to -= fork*0.3*clamp((p.off*fork/half + 0.05) / 0.3, 0, 1); else if (!free) to -= side*0.3*clamp((slope - 0.8) / 0.4, 0, 1);
      return (bend + clamp(angle(track[mod(p.idx + 1)].d + to - p.a), -0.8, 0.8)*4) * Math.min(1, Math.abs(p.v)/150) * (p.air ? 0.35 : 1);
    }
    if (p.drift) { // a drift holds the bend by itself, and steering moves you to the inside or the outside of it
      const ahead = angle(track[mod(p.idx + 5)].d - p.a), bend = angle(track[mod(p.idx + 5)].d - track[mod(p.idx - 1)].d) / (6*this.map.step) * p.v;
      const near = s*p.off > 0 && !free ? clamp((Math.abs(p.off)/half - 0.25) / 0.6, 0, 1) : 0; // steering fades as it takes you towards an edge
      turn = bend + clamp(ahead, -0.6, 0.6)*DRIFT_HELP + s*TURN*0.45*(1 - 0.9*near);
    }
    const edge = free ? 0 : clamp((Math.abs(p.off)/half - 0.4) / 0.6, 0, 1), need = angle(d - Math.sign(p.off)*0.25*edge - p.a);
    if (need*p.off < 0 && p.v > 0) turn += clamp(need, -0.6, 0.6) * EDGE_HELP * edge * help.edges;
    if (help.follow) turn += clamp(angle(track[mod(p.idx + 6)].d - p.a), -0.8, 0.8) * help.follow; // leans into bends a little by itself
    return turn * Math.min(1, Math.abs(p.v)/150) * (p.air ? 0.35 : 1);
  }
  drive(p, dt, leadProg) {
    const { step, laps, N } = this.map, gravity = GRAVITY*this.map.gravity*(this.twist === 'moon' ? 0.5 : 1); let { track, mod, ramps, pads } = p.path, half = track[p.idx].half;
    for (const k of ['boost','spin','safe','shield','giant','paint','roll','spareRoll','gap']) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
    if (p.fall > 0) { // missed the jump: drop, then get put back past the gap
      p.fall -= dt; p.vh -= gravity*dt; p.h += p.vh*dt; p.v *= 1 - 2*dt; p.x += Math.cos(p.a)*p.v*dt; p.y += Math.sin(p.a)*p.v*dt;
      if (p.fall <= 0) {
        let k = 1; while (track[mod(p.idx + k)].gap) k++;
        p.ring += k + 3; p.idx = mod(p.ring); p.f = 0; p.prog = this.progress(p.path, p.ring); half = track[p.idx].half; p.off = clamp(p.off, -0.6*half, 0.6*half);
        const at = this.map.place(p.idx, p.off, p.path);
        Object.assign(p, { x: at.x, y: at.y, h: at.h + 70, g: at.h, a: track[p.idx].d, v: 150, vh: 0, kx: 0, ky: 0, air: true, trick: false, fall: 0, safe: 2 });
      }
      return;
    }
    let max = TOP_SPEED * (p.bot ? p.skill : 1) * (1 + COIN_SPEED*p.coins) * (1 + CATCH_UP * clamp((leadProg - p.prog)*step/2000, 0, 1));
    const here = track[p.idx], grass = Math.abs(p.off) > half && !(here.open && Math.sign(p.off) === here.open);
    if (this.twist === 'turbo') max *= 1.16;
    max *= HELP[p.help].speed;
    if (grass && !p.air) p.stats.grass += dt;
    if (grass && !p.air && p.giant <= 0) max *= HELP[p.help].grass;
    else if (here.rough && !p.air && p.giant <= 0) max *= here.rough; // bumpy shortcuts are slow, unless you boost
    if (p.giant > 0) max *= 1.08;
    if (p.bot && p.paint > 0) max *= 0.9;
    if (p.boost > 0) max = Math.max(max, TOP_SPEED*1.45);
    if (p.spin > 0) max = 60;
    if (p.input.brake) max = -90;
    if (!p.air) p.v += clamp(max - p.v, -500*dt, (p.boost > 0 ? 900 : 330)*dt);
    p.steer += (clamp(p.input.steer || 0, -1, 1) - p.steer) * Math.min(1, 14*dt); // smooth out jerky thumbs
    this.drifting(p, dt);
    p.turn = p.spin > 0 ? 0 : this.turnRate(p);
    p.a += p.turn*dt; p.x += (Math.cos(p.a)*p.v + p.kx)*dt; p.y += (Math.sin(p.a)*p.v + p.ky)*dt;
    const fade = Math.exp(-4*dt); p.kx *= fade; p.ky *= fade;

    const before = p.idx, was = p.path, wasProg = p.prog;
    this.locate(p);
    ({ track, mod, ramps, pads } = p.path); half = track[p.idx].half; // they may have changed roads
    const wall = track[p.idx].wall;
    if (Math.abs(p.off) > wall) { // bumper: push back, and turn gently along the road
      if (this.raceTime - p.walled > 2 && Math.abs(p.v*Math.sin(p.a - track[p.idx].d)) > 110) { p.walled = this.raceTime; this.feel(p, 'wall'); } // only proper knocks, and not over and over
      this.shiftTo(p, Math.sign(p.off)*wall); p.kx = p.ky = 0; p.v *= 1 - 1.2*dt; p.a += angle(track[p.idx].d - p.a) * Math.min(1, 4*dt);
    }

    // Up and down
    let g = this.ground(p.path, p.idx, p.f, p.off, p.h);
    if (g.blocked) { // slide along the side of the raised platform
      const d = g.blocked, lo = d.lo - 15, hi = d.hi + 15;
      this.shiftTo(p, lo < -half || p.off - lo > hi - p.off ? hi : lo); g = this.ground(p.path, p.idx, p.f, p.off, p.h);
    }
    const inGap = g.h === -Infinity;
    if (!p.air && g.h < p.h - 12) { // the ground has dropped away
      const ramp = ramps.find(r => mod(p.idx - r.lip) <= 3 || was === p.path && mod(before - r.lip) <= 1);
      p.air = true; p.trick = false; p.hopped = [p.x, p.y]; p.vh = ramp ? JUMP * clamp(p.v/(TOP_SPEED*0.6), 0.3, 1) : 140;
    }
    if (p.air) {
      p.vh -= gravity*dt; p.h += p.vh*dt;
      const r = inGap && ramps.find(q => q.gap && mod(p.idx - q.lip) <= q.gap + 1), level = r ? track[mod(r.lip + r.gap + 1)].h : 0, gentle = HELP[p.help].gentle;
      if (inGap && gentle && p.h < level + 8) { p.h = level + 8; p.vh = 0; p.v = Math.max(p.v, 300); } // the most helped never fall
      else if (gentle && !inGap && p.h < g.h) { if (p.vh < -150) this.feel(p, 'land'); p.h = g.h; p.vh = 0; p.air = false; p.trick = false; }
      else if (inGap && p.h < level - 30 || !inGap && p.h < g.h - 30) { p.fall = 1.4; p.drift = 0; p.boost = 0; p.stats.falls++; p.hopped = null; this.feel(p, 'fall'); this.dropCoins(p, 3); this.notify(p, this.map.fallText); }
      else if (!inGap && p.h <= g.h && p.vh <= 0) {
        if (p.vh < -150) this.feel(p, p.trick ? 'trick' : 'land');
        p.h = g.h; p.air = false; p.vh = 0;
        if (p.hopped) p.stats.jump = Math.max(p.stats.jump, Math.hypot(p.x - p.hopped[0], p.y - p.hopped[1]) / METRES);
        if (p.trick) { p.boost = Math.max(p.boost, 0.7); p.trick = false; }
      }
    } else p.h = g.h;
    p.g = inGap ? -1e4 : g.h;

    if (p.finished !== null) return;
    if (!p.air) for (const d of pads) if (mod(p.idx - d.from) < d.len && p.off > d.lo && p.off < d.hi) p.boost = Math.max(p.boost, 0.8);
    if (p.prog >= (p.lapsDone + 1)*N && p.prog < (p.lapsDone + 2)*N) this.lapDone(p, this.raceTime - dt * clamp((p.prog + p.f - (p.lapsDone + 1)*N) / Math.max(0.01, p.prog + p.f - wasProg), 0, 1));
    if (p.prog >= laps*N) {
      p.finished = this.raceTime - dt * clamp((p.prog + p.f - laps*N) / Math.max(0.01, p.prog + p.f - wasProg), 0, 1);
      this.firstFinish ??= p.finished;
    }
  }

  // ---- Family records: the best lap and the best race on each map ----
  recordKey() { return this.map.id + (this.map.look.mirror ? '-mirror' : ''); }
  record() { const r = this.records[this.recordKey()], { N, laps } = this.map; return r && r.size === N*laps ? r : { size: N*laps, lap: null, race: null }; } // if a map changes length, its old records no longer count
  counts(p) { return !p.bot && !p.auto && !this.twist; } // not for computer racers, lost phones or mystery races
  setRecord(kind, p, time) {
    const r = { ...this.record() }, old = r[kind]; if (old && old.time <= time) return false;
    r[kind] = { time, name: p.name, driver: p.driver, help: p.help }; this.records[this.recordKey()] = r; this.onRecord(this.records); return true;
  }
  lapDone(p, at) {
    const time = at - p.lapAt; p.lapsDone++; p.lapAt = at; p.bestLap = Math.min(p.bestLap ?? Infinity, time); if (!this.counts(p)) return;
    const first = !this.record().lap || this.fresh; if (!this.record().lap) this.fresh = true; // the very first race on a map does not shout about every lap
    if (this.setRecord('lap', p, time)) { this.lapRecord = p; if (!first) { this.notify(p, 'New lap record!'); this.news = { id: this.newsId = (this.newsId || 0) + 1, name: p.name, colour: p.colour, time }; } }
  }

  // ---- Silly awards: everyone gets one, and nobody gets the same as anyone else ----
  giveAwards() {
    const people = this.players.filter(p => !p.bot); if (!people.length) return null;
    const given = [], left = new Set(people), unused = new Set(AWARDS);
    const chances = AWARDS.flatMap(a => { const top = Math.max(...people.map(p => p.stats[a[2]])); return people.filter(p => p.stats[a[2]] >= a[3]).map(p => ({ a, p, top: p.stats[a[2]] === top, score: p.stats[a[2]]/a[4]*(0.75 + Math.random()*0.5) })); });
    chances.sort((x, y) => y.top - x.top || y.score - x.score); // whoever did it most comes first
    for (const { a, p, top } of chances) if (top && left.has(p) && unused.has(a)) { left.delete(p); unused.delete(a); given.push([p, a[0], a[1], a[5](p.stats[a[2]])]); }
    const spare = [...SPARE_AWARDS].sort(() => Math.random() - 0.5); for (const p of left) given.push([p, ...spare.pop()]);
    return given.map(([p, icon, title, text]) => ({ name: p.name, colour: p.colour, driver: p.driver, team: p.team, icon, title, text })).sort((a, b) => a.name < b.name ? -1 : 1);
  }

  // ---- Moving hazards. Where each one is depends only on the race clock ----
  moveHazards() {
    const t = this.raceTime, { paths, step } = this.map, hash = n => { const v = Math.sin(n*127.1 + 11.7)*43758.5453; return v - Math.floor(v); };
    for (const z of this.hazards) {
      const path = paths[z.path], T = path.track; z.r = HAZARDS[z.kind][0]; let i = z.at, off = 0, up = 0; z.size = 1; z.turn = 0; z.warn = 0; z.live = true;
      if (z.move === 'cross') { // from side to side
        const a = (t/z.time + z.i/z.n*0.8)*Math.PI*2; i += z.i*(z.n > 3 ? 5 : 9); off = Math.sin(a)*(T[path.mod(i)].half + 12); z.turn = Math.cos(a) > 0 ? 1 : -1; if (z.hop) up = Math.abs(Math.sin(t*4.2 + z.i))*z.hop;
      } else if (z.move === 'roll') { // along the road, towards everyone
        const all = z.time + 2.5, u = ((t/all + z.i/z.n) % 1)*all/z.time, far = path.mod(z.to - z.at + path.N/2) - path.N/2;
        z.size = u >= 1 ? 0 : clamp(Math.min(u, 1 - u)*9, 0, 1); z.live = z.size > 0.7; i += far*Math.min(1, u); off = Math.sin(t*0.9 + z.i*2.4)*T[path.mod(Math.floor(i))].half*0.62; if (z.hop) up = Math.abs(Math.sin(t*3.4 + z.i))*z.hop; z.turn = far*Math.min(1, u)*step/z.r;
      } else if (z.move === 'swing') { // hangs from a frame over the road
        z.i && (i += z.i*8); const a = 1.05*Math.sin(t/z.time*Math.PI*2 + z.i*1.3); off = Math.sin(a)*150; up = 8 + (1 - Math.cos(a))*150; z.turn = a;
      } else { // falls out of the sky, onto its own shadow
        const all = t/z.time + z.i/z.n, round = Math.floor(all), u = (all - round)*z.time, spot = hash(round*3.7 + z.i*17.3); i += Math.floor(spot*z.len); off = (hash(round*9.1 + z.i*5.9) - 0.5)*1.5*T[path.mod(i)].half;
        up = u < 1.6 ? 900*(1 - (u/1.6)**2) : 0; z.warn = clamp(u/1.6, 0, 1); z.live = u > 1.5 && u < 2.7; z.size = u < 2.6 ? 1 : clamp(1 - (u - 2.6)*3, 0, 1); if (!z.size) z.warn = 0; z.turn = Math.min(u, 1.6)*5;
      }
      const k = Math.floor(i), f = i - k, p = T[path.mod(k)], q = T[path.mod(k + 1)];
      Object.assign(z, { idx: path.mod(k), off, ground: lerp(p.h, q.h, f), x: lerp(p.x, q.x, f) - Math.sin(p.d)*off, y: lerp(p.y, q.y, f) + Math.cos(p.d)*off }); z.h = z.ground + up;
    }
  }
  meetHazards(p) {
    if (p.safe > 0 || p.giant > 0 || p.spin > 0) return;
    for (const z of this.hazards) {
      if (!z.live || p.h > z.h + z.r*1.7 || p.h + 40 < z.h || Math.hypot(p.x - z.x, p.y - z.y) > z.r + 20) continue;
      const d = Math.hypot(p.x - z.x, p.y - z.y) || 1, push = 130; p.stats.dangers++;
      if (HELP[p.help].gentle) { p.v *= 0.5; p.safe = 1.6; this.feel(p, 'bump'); this.notify(p, 'Oops! Mind out!'); } else this.hit(p, HAZARDS[z.kind][1]); // or only a nudge, with lots of help
      p.kx += (p.x - z.x)/d*push; p.ky += (p.y - z.y)/d*push; return;
    }
  }

  step(dt) {
    this.since += dt;
    if (this.phase === 'countdown') { this.clock -= dt; if (this.clock <= 0) this.setPhase('race'); return; }
    if (this.raceTime === 0) { this.fresh = false; this.lapRecord = null; }
    if (this.phase !== 'race') return;
    this.raceTime += dt;
    const { players, map } = this, ranked = this.ranking(), racing = ranked.filter(p => p.finished === null), lead = Math.max(...players.map(p => p.prog));
    this.moveHazards(); ranked[0].stats.lead += dt; if (ranked.length > 1 && ranked[ranked.length - 1].finished === null) ranked[ranked.length - 1].stats.last += dt;
    const apart = (p, o) => Math.hypot(p.x - o.x, p.y - o.y);
    for (const p of players) {
      if (!p.online && p.finished === null) p.auto = true;
      if (p.bot || !p.online || p.finished !== null) this.steerBot(p, dt); // lost phones drive themselves
      this.drive(p, dt, lead);
      if (p.finished !== null || p.fall > 0) continue;
      this.meetHazards(p);
      const reach = p.giant > 0 ? 80 : this.twist === 'giants' ? 66 : 48;
      for (const b of this.boxes) if (b.off <= 0 && !p.spare && p.gap <= 0 && apart(p, b) < reach && Math.abs(p.h - b.h) < 60) {
        this.feel(p, 'box'); this.pickItem(p, ranked.indexOf(p) / Math.max(1, players.length - 1)); b.off = this.twist === 'frenzy' ? 1 : 2.5;
      }
      for (const c of this.coins) if (c.off <= 0 && apart(p, c) < reach && Math.abs(p.h - c.h) < 60) { p.coins = Math.min(10, p.coins + 1); p.stats.coins++; c.off = 8; }
      for (const s of this.slicks) if (s.life > 0 && apart(p, s) < 42 && Math.abs(p.h - s.h) < 25) if (p.giant > 0 || this.hit(p, 'You slipped!')) s.life = 0;
      // Slipstream: stay close behind someone for a moment
      const s = p.prog + p.f, tow = players.some(q => { const gap = (q.prog + q.f - s)*map.step; return q !== p && q.path === p.path && q.fall <= 0 && gap > 50 && gap < 340 && Math.abs(q.off - p.off) < 45 && Math.abs(q.h - p.h) < 40; });
      p.slip = tow && p.v > 300 && p.boost <= 0 ? p.slip + dt : Math.max(0, p.slip - 2*dt);
      if (p.slip > 1.2) { p.slip = 0; p.boost = 0.9; p.stats.slips++; }
    }
    for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) this.bump(players[i], players[j]);
    this.bumps = this.bumps.filter(b => this.raceTime - b.at < 0.4);
    this.moveItems(dt, racing);
    for (const o of [...this.boxes, ...this.coins]) o.off -= dt;
    this.ranking().forEach((p, i) => p.place = i + 1);

    const people = players.filter(p => !p.bot && p.online), wait = people.length ? people : players;
    if (wait.every(p => p.finished !== null) || (this.firstFinish !== null && this.raceTime - this.firstFinish > TIME_LIMIT)) this.finish();
  }
  // Karts bounce off each other. Each one is two circles, nose and tail, which together make the shape you see.
  bump(a, b) {
    if (a.fall > 0 || b.fall > 0 || Math.abs(a.h - b.h) > 40 || Math.hypot(b.x - a.x, b.y - a.y) > 160) return;
    const big = p => p.giant > 0 ? 2.1 : this.twist === 'giants' ? 1.6 : 1, BOUNCE = BUMP*(this.twist === 'bumper' ? 2 : 1); let deep = 0, nx = 0, ny = 0, cx = 0, cy = 0;
    for (const i of [-8, 8]) for (const j of [-8, 8]) {
      const ax = a.x + Math.cos(a.a)*i*big(a), ay = a.y + Math.sin(a.a)*i*big(a), dx = b.x + Math.cos(b.a)*j*big(b) - ax, dy = b.y + Math.sin(b.a)*j*big(b) - ay;
      const d = Math.hypot(dx, dy) || 1, over = 23*(big(a) + big(b)) - d;
      if (over > deep) { deep = over; [nx, ny] = dx || dy ? [dx/d, dy/d] : [-Math.sin(a.a), Math.cos(a.a)]; cx = ax + nx*23*big(a); cy = ay + ny*23*big(a); } // n points from a to b
    }
    if (!deep) return;
    if (a.giant > 0 && b.giant <= 0 && !this.mates(a, b)) this.hit(b, `${a.name} squashed you!`);
    if (b.giant > 0 && a.giant <= 0 && !this.mates(a, b)) this.hit(a, `${b.name} squashed you!`);
    // Giants are hard to move, people who are spinning are easy to move, and people with lots of help are knocked about a little less
    const weight = p => p.giant > 0 ? 5 : p.spin > 0 ? 0.6 : HELP[p.help].weight, wa = weight(b)/(weight(a) + weight(b)), wb = 1 - wa;
    const apart = Math.min(deep, 9); a.x -= nx*apart*wa; a.y -= ny*apart*wa; b.x += nx*apart*wb; b.y += ny*apart*wb;

    const speed = p => [Math.cos(p.a)*p.v + p.kx, Math.sin(p.a)*p.v + p.ky], [ax, ay] = speed(a), [bx, by] = speed(b), closing = (ax - bx)*nx + (ay - by)*ny;
    if (closing <= 5 || !BOUNCE) return; // already moving apart
    const side = Math.abs(ny*Math.cos(a.a) - nx*Math.sin(a.a)), back = clamp(closing*0.5, Math.min(1, closing/60)*(70 + 110*side), 240)*BOUNCE; // side to side is bouncier than nose to tail
    const knock = (p, by) => { // speed along the road changes p.v, and the rest is a shove that fades away
      const c = Math.cos(p.a), s = Math.sin(p.a), along = (nx*c + ny*s)*by, across = (ny*c - nx*s)*by;
      if (!p.air || along > 0) p.v = clamp(p.v + along, Math.min(p.v, 90), Math.max(p.v, TOP_SPEED*1.45)); // no slowing down in mid-air, or people would miss jumps
      p.kx -= s*across; p.ky += c*across;
    };
    knock(a, -(closing + back)*wa); knock(b, (closing + back)*wb);
    const pair = a.colour + b.colour;
    if (closing > 30 && this.raceTime - (this.touching.get(pair) ?? -1) > 0.6) { // one flash for each crash, not one for every moment they touch
      this.touching.set(pair, this.raceTime); if (closing > 70) for (const p of [a, b]) { this.feel(p, closing > 170 ? 'crash' : 'bump'); p.stats.crashes++; }
      this.bumps.push({ id: this.nextBump = (this.nextBump || 0) + 1, x: cx, y: cy, h: (a.h + b.h)/2, power: clamp(closing/250, 0.25, 1), a: a.colour, b: b.colour, at: this.raceTime });
    }
  }
  moveItems(dt, racing) {
    const { map, players } = this, where = o => this.progress(o.path, Math.floor(o.ring)), follow = (o, target) => { // takes the same road as whoever it is after
      if (target && !o.path.id && target.path.id && o.path.mod(Math.floor(o.ring)) <= target.path.a && target.prog - where(o) < map.N/2) { const f = o.ring % 1, i = o.path.mod(Math.floor(o.ring)); this.moveTo(o, target.path, i); o.ring += f; }
    };
    const fly = (o, speed, up) => {
      o.ring += speed/map.step*dt; const i = Math.floor(o.ring), p = o.path.track[o.path.mod(i)], q = o.path.track[o.path.mod(i + 1)], f = o.ring - i;
      o.x = lerp(p.x, q.x, f) - Math.sin(p.d)*o.off; o.y = lerp(p.y, q.y, f) + Math.cos(p.d)*o.off; o.h = Math.max(lerp(p.h, q.h, f) + up, o.h - 300*dt);
    };
    for (const b of this.balls) {
      b.life -= dt; const at = where(b);
      const next = players.filter(p => p !== b.owner && !this.mates(p, b.owner) && p.finished === null && p.prog >= at - 1 && p.prog < at + 25).sort((p, q) => p.prog - q.prog)[0];
      follow(b, next || players.filter(p => p !== b.owner && !this.mates(p, b.owner) && p.finished === null && p.prog >= at && p.prog < at + 60).sort((p, q) => p.prog - q.prog)[0]);
      b.off += ((next ? next.off : b.off) - b.off) * Math.min(1, 3*dt); // curves towards whoever is just ahead
      fly(b, 900, 16);
      const hit = players.find(p => p !== b.owner && !this.mates(p, b.owner) && Math.hypot(p.x-b.x, p.y-b.y) < (p.giant > 0 ? 70 : 42) && Math.abs(p.h - b.h) < 60 && p.finished === null && p.fall <= 0);
      if (hit) { if (this.hit(hit, `${b.owner.name} hit you!`)) b.owner.stats.landed++; b.life = 0; }
    }
    players.forEach(p => p.warn = false);
    for (const b of this.pies) {
      const at = where(b), foes = racing.filter(p => p !== b.owner && !this.mates(p, b.owner) && p.finished === null);
      const target = this.twist === 'pies' ? b.target || (b.target = foes.filter(p => p.prog > b.owner.prog).pop()) : foes[0]; // in a pie fight it goes for the next person in front
      if ((b.life -= dt) < 0 || !target || target.finished !== null || target.prog < at - 6) { b.done = true; continue; }
      target.warn = true; follow(b, target);
      if (!b.dive && target.prog - at < 9) b.dive = true;
      if (!b.dive) { b.off += (target.off - b.off) * Math.min(1, 3*dt); fly(b, 1100, 70); continue; }
      const d = Math.hypot(target.x - b.x, target.y - b.y), go = Math.min(1, 1100*dt/Math.max(1, d)); b.x += (target.x - b.x)*go; b.y += (target.y - b.y)*go; b.h += (target.h + 30 - b.h)*Math.min(1, 6*dt); b.ring = Math.max(b.ring, target.path === b.path ? target.ring - 6 : b.ring); // straight for them
      if (d < 45) { b.done = true; if (this.hit(target, `Pie from ${b.owner.name}!`, true)) { target.stats.pied++; b.owner.stats.landed++; } } // shields don't stop pies
    }
    for (const s of this.slicks) s.life -= dt;
    this.balls = this.balls.filter(b => b.life > 0); this.slicks = this.slicks.filter(s => s.life > 0); this.pies = this.pies.filter(b => !b.done);
  }
  finish() {
    // Computer racers still on the road get a time worked out from how far they have got
    const { laps, N } = this.map;
    const rows = this.ranking().map(p => ({ p, time: p.finished ?? (p.bot ? this.raceTime * laps*N / Math.max(1, p.prog + p.f) : null) })).sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9));
    rows.forEach(({ p }, i) => { p.place = i + 1; p.gained = POINTS[i] || 0; p.points += p.gained; if (!i) p.wins++; });
    const best = rows.find(({ p }) => p.finished !== null && this.counts(p)), won = best && this.setRecord('race', best.p, best.p.finished) ? best.p : null;
    this.results = rows.map(({ p, time }) => ({ name: p.name, colour: p.colour, bot: p.bot, driver: p.driver, team: p.team, gained: p.gained, time, lap: p.bestLap, raceRecord: p === won, lapRecord: p === this.lapRecord }));
    this.awards = this.giveAwards();
    const order = this.standings(), sum = key => [0, 1].map(n => this.team(n).reduce((t, p) => t + p[key], 0));
    const winner = ([a, b], best) => a === b ? best.team : +(b > a); // a draw goes to the team with the best racer
    const race = sum('gained'), total = sum('points');
    this.board = { standings: order.map(p => ({ name: p.name, colour: p.colour, bot: p.bot, driver: p.driver, team: p.team, points: p.points })),
      teams: this.teams ? { race, total, raceWinner: winner(race, rows[0].p), winner: winner(total, order[0]) } : null };
    this.setPhase('results');
  }
  standings() { return [...this.players].sort((a, b) => b.points - a.points || b.wins - a.wins || a.place - b.place); }
  lap(p) { return clamp(Math.floor(p.prog / this.map.N) + 1, 1, this.map.laps); }
  // Used by the map picker
  chooseMap(id) { if (this.phase === 'lobby' && MAPS[id] && id !== this.map.id) this.setMap(id); }
  nextMap() { const ids = Object.keys(MAPS); this.chooseMap(ids[(ids.indexOf(this.map.id) + 1) % ids.length]); }
  snapshot() {
    const r = v => Math.round(v*10)/10, spot = o => [r(o.x), r(o.y), r(o.h)], taken = list => list.flatMap((o, i) => o.off > 0 ? [i] : []);
    return { map: this.map.id, phase: this.phase, clock: this.clock, raceTime: this.raceTime, results: this.results, board: this.board,
      world: this.map.world, mirror: this.mirror, night: this.night, twist: this.twist && TWISTS[this.twist], record: this.record(), news: this.news, awards: this.phase === 'awards' ? this.awards : null, more: !!this.awards,
      gates: this.map.paths.filter(q => q.gate).map(q => { const [shut, left] = this.shut(q); return [q.id, shut, r(left), left < q.gate.warn]; }),
      hazards: this.hazards.map(z => [r(z.x), r(z.y), r(z.h), Math.round(z.turn*100)/100, Math.round(z.size*100)/100, Math.round(z.warn*100)/100, r(z.ground)]),
      mode: this.mode, teams: this.teams, cup: this.cup || (CUPS[this.mode] === 1 ? null : { maps: this.cupMaps(), race: -1 }),
      players: this.players.map(p => ({ name: p.name, colour: p.colour, bot: p.bot, driver: p.driver, team: p.team, points: p.points, help: p.help, gone: !p.online, x: r(p.x), y: r(p.y), h: r(p.h), g: r(p.g), a: Math.round(p.a*1000)/1000, v: r(p.v), vh: r(p.vh), off: r(p.off), kx: r(p.kx), ky: r(p.ky), turn: r(p.turn),
        steer: r(p.steer), idx: p.idx, path: p.path.id, size: p.giant > 0 ? 2.2 : this.twist === 'giants' ? 1.6 : 1, used: p.used, uses: p.uses, best: p.bestLap, air: p.air, trick: p.trick, fall: p.fall > 0, drift: p.drift, charge: this.charged(p), boost: p.boost > 0, spin: r(p.spin), slip: p.slip > 0.3,
        coins: p.coins, note: p.note, notes: p.notes, item: p.item, roll: p.roll > 0, spare: p.spare, spareRoll: p.spareRoll > 0, shield: p.shield > 0, giant: p.giant > 0, paint: r(p.paint), warn: !!p.warn, finished: p.finished, place: p.place, lap: this.lap(p) })),
      boxesOff: taken(this.boxes), coinsOff: taken(this.coins), slicks: this.slicks.map(spot), balls: this.balls.map(spot), pies: this.pies.map(spot),
      bumps: this.bumps.map(b => ({ id: b.id, at: spot(b), power: r(b.power), a: b.a, b: b.b })) };
  }
}
export { Game, TWISTS, HAZARDS, MAX_PEOPLE, MAX_RACERS };
