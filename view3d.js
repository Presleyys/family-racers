// The 3D world for the TV. createView() builds it once; render() draws it from behind each person.
/* global THREE */
const C = (r, g, b) => new THREE.Color(r, g, b), hex = h => new THREE.Color(h);
const mixC = (a, b, t) => a.clone().lerp(b, Math.max(0, Math.min(1, t)));
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t*t*(3 - 2*t); };
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

const still = o => { o.updateMatrix(); o.matrixAutoUpdate = false; return o; }; // for things that never move, so their place isn't worked out again in every frame

// Collects lots of simple coloured shapes into one mesh, which is much faster to draw
class Batch {
  constructor() { this.pos = []; this.col = []; }
  tri(a, b, c, colour) { for (const p of [a, b, c]) { this.pos.push(p[0], p[1], p[2]); this.col.push(colour.r, colour.g, colour.b); } }
  quad(a, b, c, d, colour) { this.tri(a, b, c, colour); this.tri(a, c, d, colour); }
  add(geo, colour, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, s = [1, 1, 1], parent } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(...s));
    g.applyMatrix4(parent ? parent.clone().multiply(m) : m);
    const p = g.attributes.position.array; for (let i = 0; i < p.length; i++) this.pos.push(p[i]);
    for (let i = 0; i < p.length / 3; i++) this.col.push(colour.r, colour.g, colour.b);
  }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    this.pos = []; this.col = []; // the lists are only needed while building, and keeping them slows the browser down
    g.computeVertexNormals(); return new THREE.Mesh(g, material);
  }
  spread(material, size = 1500) { // the same, but as one mesh for each area of the map, so that a view only draws the areas it can see
    const areas = new Map(), P = this.pos, C = this.col;
    for (let i = 0; i < P.length; i += 9) { const key = Math.floor((P[i] + P[i+3] + P[i+6])/3/size) + ',' + Math.floor((P[i+2] + P[i+5] + P[i+8])/3/size); let b = areas.get(key); if (!b) areas.set(key, b = new Batch()); for (let k = i; k < i + 9; k++) { b.pos.push(P[k]); b.col.push(C[k]); } }
    this.pos = []; this.col = []; return [...areas.values()].map(b => still(b.mesh(material)));
  }
}
const box = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.IcosahedronGeometry(1, 1), blob = new THREE.IcosahedronGeometry(1, 2), tube = new THREE.CylinderGeometry(1, 1, 1, 10), cone = new THREE.ConeGeometry(1, 1, 8);

// How each map looks. level is the height of the sea (or canyon floor), and pit is how deep a gap goes.
// near and far are what gets scattered beside the road and further away: [name, how common]. Names match the files in MODELS.md.
const THEMES = {
  beach: { land3d: 'island', level: -26, pit: -75, sky: ['#2f9be8', '#bfe8ff'], fog: '#c4e9fb', sea: '#19a7c9', shallow: '#6fdcd8', sand: '#f3dca0', land: '#79c257', road: ['#8b95a3', '#7f8997'], kerb: ['#ff5a4e', '#ffffff'],
    plank: ['#c98d4f', '#b67a40'], wood: ['#c98d4f', '#a8703a'], shoulder: '#ecd08d', rail: '#f7f2e6', cloud: '#ffffff', light: ['#ffffff', '#b8a888', 0.75, '#fff3d6', 0.65],
    near: [['palm', 9], ['umbrella', 7], ['rock-a', 4]], far: [['palm', 10], ['bush', 7], ['rock-a', 3]], count: 210, slick: ['#ffd9ec', '#ff9ecb'], ball: ['#ff5a4e', '#ffd23f', '#3fa7ff', '#ffffff'],
    landmarks: [['beach-hut', 660, 803, -280], ['beach-hut', 1290, 780, 280], ['beach-hut', 1000, 803, -280]],
    sky3d: { birds: [{ at: [1000,800], n: 7, high: 230, round: 420, colour: '#ffffff', tip: '#8b96a4' }, { at: [150,480], n: 6, high: 200, round: 380, colour: '#ffffff', tip: '#8b96a4' }], banner: { words: '🌴  FAMILY RACERS  🌴', at: [800,460], round: [2050,980], high: 480, colour: '#ff5a4e' } } },
  canyon: { land3d: 'canyon', level: -190, pit: -260, sky: ['#e8743b', '#ffe3ad'], fog: '#ffcf96', sea: '#3f9fb0', shallow: '#c9763f', sand: '#e09a58', land: '#d07c40', road: ['#a8755a', '#9b6a50'], kerb: ['#fff3dc', '#b5432a'],
    plank: ['#c07a3e', '#a96a34'], wood: ['#b06c36', '#8a5228'], shoulder: '#e3a565', rail: '#7a4524', cloud: '#fff0d8', light: ['#fff2e0', '#c07a50', 0.78, '#ffd9a0', 0.6],
    near: [['cactus', 8], ['rock-b', 8], ['lantern-post', 3], ['bush-dry', 5]], far: [['mesa', 6], ['cactus', 7], ['rock-b', 5], ['bush-dry', 5]], count: 190, slick: ['#1c1a22', '#38323f'], ball: ['#a5623a', '#8f5230', '#b87247', '#9a5a35'],
    landmarks: [['rock-arch', 1440, 230, 0], ['rock-arch', 115, 330, 0], ['rock-arch', 1105, 615, 0], ['lantern-post', 1482, 470, -235], ['lantern-post', 1482, 470, 235]],
    sky3d: { birds: [{ at: [420,250], n: 4, high: 215, round: 520, colour: '#6b4226', tip: '#3a2417', size: 2, speed: 0.17 }, { at: [1230,420], n: 4, high: 200, round: 420, colour: '#6b4226', tip: '#3a2417', size: 2, speed: 0.19 }] } },
  candy: { land3d: 'island', level: -26, pit: -75, sky: ['#ff8fcb', '#fff1cf'], fog: '#ffdbe6', sea: '#a5683f', shallow: '#7d4a2a', sand: '#fff2dc', land: '#ff9fcf', road: ['#d9a066', '#cf9459'], kerb: ['#ff4f9a', '#ffffff'],
    plank: ['#f2b8d2', '#e3a9c6'], wood: ['#8a4f2a', '#6b3a1e'], shoulder: '#ffe6f1', rail: '#ff5fa8', cloud: '#fff7fb', light: ['#ffffff', '#e8b0c8', 0.7, '#fff0d8', 0.48],
    near: [['gumdrop', 9], ['candy-cane', 6], ['lollipop', 5]], far: [['lollipop', 8], ['cupcake', 5], ['gumdrop', 6], ['candy-cane', 3]], count: 210, slick: ['#c9781a', '#ffb52e'], ball: ['#ff4f9a', '#5fd3ff', '#ffe04a', '#8be36b'],
    landmarks: [['cupcake', 1490, 560, -320], ['cupcake', 1488, 430, -330], ['lollipop', 1482, 480, 250], ['lollipop', 1482, 540, 250]] },
  space: { land3d: 'none', level: -1200, pit: -1200, sky: ['#070620', '#43206f'], fog: '#2a1650', sea: null, shallow: null, sand: '#1b1440', land: '#1b1440', road: ['#5a4fc4', '#4d43b0'], kerb: ['#29f0ff', '#ff4fd8'],
    plank: ['#6a3fd0', '#5a34b8'], wood: ['#3a2f86', '#2c2468'], shoulder: '#3d3494', rail: '#29f0ff', cloud: null, light: ['#ffffff', '#8a78e0', 0.95, '#cfd8ff', 0.4],
    near: [], far: [['asteroid', 9], ['star', 7], ['satellite', 2], ['ringed-planet', 1]], count: 150, slick: ['#3ddc5a', '#8dff7a'], ball: ['#ff7a2e', '#ffb13d', '#c9421a', '#ff7a2e'],
    landmarks: [['satellite', 700, 90, 330], ['ringed-planet', 1020, 90, -520], ['satellite', 1480, 330, -420]],
    sky3d: { ufos: { n: 4, at: [800,480], round: [2300,1150], high: 520 } } },
  christmas: { land3d: 'island', level: -26, pit: -75, sky: ['#3f7fd0', '#bcdcf6'], fog: '#e2eefa', sea: '#a9dcef', shallow: '#8cc8e4', sand: '#ffffff', land: '#e6f0fa', road: ['#93a4ba', '#8798af'], kerb: ['#e53935', '#ffffff'],
    plank: ['#a8764a', '#97683f'], wood: ['#9a683e', '#7a5230'], shoulder: '#f4f8fd', rail: '#ffffff', cloud: '#ffffff', light: ['#ffffff', '#b8c6e0', 0.78, '#ffe6d0', 0.5], snow: true,
    near: [['snowy-pine', 9], ['snow-figure', 4], ['giant-bauble', 3]], far: [['snowy-pine', 14], ['cabin', 2], ['giant-bauble', 2], ['snow-figure', 2]], count: 220, slick: ['#9fe4ff', '#d8f6ff'], ball: ['#ffffff', '#f1f7ff', '#ffffff', '#e8f2fc'],
    landmarks: [['cabin', 860, 811, 300], ['cabin', 640, 811, 300], ['sleigh', 800, 811, -290], ['cabin', 420, 805, -320], ['snow-figure', 940, 810, 235]],
    sky3d: { sleigh: { at: [800,460], round: [2250,1180], high: 420 } } },
  // The race track maps. land3d "field" is hills all round, and spots are places named in circuits.json: [name, spot]. fans: crowds in the grandstands.
  silverstone: { land3d: 'field', level: -26, pit: -75, sky: ['#3d9bea', '#cfeaff'], fog: '#d6ecf8', sea: '#4fb0dc', shallow: '#4a8f5a', sand: '#8fcf66', land: '#74bd52', road: ['#626b78', '#5a636f'], kerb: ['#e53935', '#ffffff'],
    plank: ['#8b95a3', '#7f8997'], wood: ['#8b95a3', '#6d7683'], shoulder: '#8ed06a', rail: '#ffffff', cloud: '#ffffff', light: ['#ffffff', '#a8b890', 0.78, '#fff3d6', 0.62], lights: true,
    near: [['oak-tree', 5], ['tyre-stack', 7], ['bush', 5]], far: [['oak-tree', 12], ['bush', 5], ['tent', 3], ['cow-chair', 1], ['sheep-chair', 1]], low: 'bush', count: 190, slick: ['#6cc4f2', '#c6ecff'], ball: ['#ffffff', '#23262d', '#ffffff', '#23262d'],
    landmarks: [...[98.2, 0.6, 2.4].map(q => ['grandstand', q, 300]), ...[97.6, 98.2, 98.8, 99.4, 100, 100.6, 101.2, 101.8].map(q => ['pit-garage', q % 100, -262]), ...[[21, -1], [24, -1], [33, 1], [36, 1], [49.5, -1], [52.5, -1], [61, -1], [74, -1], [82.5, -1], [84.5, -1], [86.5, -1], [93, -1]].map(([q, s]) => ['grandstand', q, s*300]),
      ['ice-cream-van', 5.8, -270], ['ice-cream-van', 87.8, -270], ['cow-chair', 77, 235], ['sheep-chair', 77.4, 235], ['cow-chair', 77.8, 235], ['sheep-chair', 90, 235], ['cow-chair', 90.4, 235]],
    spots: [['tent', 'camp'], ['tent', 'camp2'], ['big-wheel', 'wheel'], ['ice-cream-van', 'van'], ['cow-chair', 'farm'], ['sheep-chair', 'farm2'], ['cow-chair', 'farm3']], planes: ['show', 'show2', 'wheel'], balloons: ['balloon', 'balloon2', 'farm'] },
  harbour: { land3d: 'field', level: -26, pit: -75, sky: ['#2690e6', '#d3f0ff'], fog: '#cfeafb', sea: '#1c9ed6', shallow: '#3fc0dd', sand: '#d9d1c4', land: '#b9cf7a', streets: true, road: ['#77808d', '#6d7683'], kerb: ['#e53935', '#ffffff'],
    plank: ['#d9a066', '#cb9258'], wood: ['#d8b48a', '#b98f63'], shoulder: '#e4ddd2', rail: '#ffffff', cloud: '#ffffff', light: ['#ffffff', '#c0b090', 0.78, '#fff0d0', 0.62],
    near: [['palm', 9], ['bush', 4]], far: [['block', 9], ['tower', 4], ['townhouse', 4], ['palm', 5], ['bush', 3]], low: 'palm', count: 230, slick: ['#ffd9ec', '#ff9ecb'], ball: ['#ffe04a', '#ffd21f', '#ffe97a', '#f7c600'],
    landmarks: [['grandstand', 2.5, -300], ['grandstand', 98.6, -300], ['grandstand', 5, -300], ['townhouse', 24.5, 262], ['townhouse', 25.1, 262], ['townhouse', 32, -262], ['townhouse', 32.6, -262], ['townhouse', 34, -262], ['ice-cream-van', 78.5, -270], ['ice-cream-van', 94, 270], ['umbrella', 83, -240], ['umbrella', 83.5, -240], ['umbrella', 84.5, -240]],
    spots: [['grand-hotel', 'hotel'], ...[1, 2, 3, 4, 5, 6, 7, 8].map(k => ['townhouse', 'h' + k]), ...[1, 2, 3, 4, 5].map(k => ['yacht', 'y' + k]), ['big-anchor', 'anchor'], ['whale', 'whale']], boats: 16, balloons: ['light'], sky3d: { birds: [{ at: [700,600], n: 8, high: 260, round: 700, colour: '#ffffff', tip: '#8b96a4', size: 1.3 }] } },
  forest: { land3d: 'field', level: -26, pit: -75, sky: ['#4a9fdc', '#dff3f0'], fog: '#d3e9e2', sea: '#3f9fc4', shallow: '#3c7f6a', sand: '#7fb657', land: '#5a9e48', road: ['#6f7680', '#666d77'], kerb: ['#ffca3a', '#ffffff'],
    plank: ['#b98350', '#a87444'], wood: ['#a9713f', '#7f522c'], shoulder: '#93bf62', rail: '#8a5a30', cloud: '#ffffff', light: ['#ffffff', '#7f9468', 0.76, '#fff0cc', 0.62],
    near: [['pine-tree', 12], ['bush', 4], ['log-pile', 2]], far: [['pine-tree', 20], ['oak-tree', 4], ['log-pile', 1]], low: 'pine-tree', count: 330, slick: ['#6b4a2a', '#8a6238'], ball: ['#7a4522', '#8f5a30', '#6b3a1c', '#8f5a30'],
    landmarks: [['grandstand', 1.6, 300], ['grandstand', 98, -300], ['log-cabin', 8, -300], ['log-pile', 13.2, 250], ['log-pile', 14, -250], ['log-pile', 11, 250], ['grandstand', 18, -300], ['bear-picnic', 31, 250], ['log-cabin', 47, -300], ['bear-picnic', 67, -250], ['log-cabin', 76, -300], ['bear-picnic', 88, 250], ['log-cabin', 92, 300]],
    spots: [['tent', 'camp'], ['tent', 'tent'], ['bear-picnic', 'bear'], ['bear-picnic', 'bear2'], ['log-cabin', 'cabin'], ['log-cabin', 'cabin2'], ['log-cabin', 'cabin3'], ['log-cabin', 'cabin4']], falls: 2, balloons: ['camp'], sky3d: { cables: [[[2, 420], [93, -420]]] } },
  funfair: { land3d: 'field', level: -26, pit: -75, sky: ['#4aa6f0', '#ffe9f2'], fog: '#e6effa', sea: '#4fc0e8', shallow: '#3f9fc4', sand: '#a9dc7c', land: '#8fcf66', road: ['#7f7aa6', '#767199'], kerb: ['#ff4f9a', '#ffe04a'],
    plank: ['#ffb84a', '#ffa62e'], wood: ['#f2f2f7', '#c9cede'], shoulder: '#ffe3a3', rail: '#ff4f6e', cloud: '#ffffff', light: ['#ffffff', '#c4b0b8', 0.78, '#fff0d8', 0.58],
    near: [['oak-tree', 6], ['snack-cart', 3], ['bush', 5]], far: [['oak-tree', 12], ['big-top', 2], ['snack-cart', 3], ['carousel', 1], ['helter-skelter', 1], ['bush', 4]], low: 'snack-cart', count: 210, slick: ['#fff3c4', '#ffe08a'], ball: ['#ff4f6e', '#3fa7ff', '#ffd23f', '#5fd06a'],
    landmarks: [['grandstand', 1.5, -300], ['grandstand', 98.5, -300], ['snack-cart', 5, 240], ['snack-cart', 5.5, 240], ['carousel', 15, -320], ['helter-skelter', 24, -300], ['big-top', 33, -370], ['grandstand', 55, -300], ['snack-cart', 58, -240], ['carousel', 88.5, -320], ['helter-skelter', 93, -300]],
    spots: [['big-wheel', 'wheel'], ['carousel', 'carousel'], ['big-top', 'top'], ['helter-skelter', 'slide'], ['big-top', 'top2'], ['snack-cart', 'cart'], ['big-wheel', 'wheel2'], ['carousel', 'carousel2'], ['helter-skelter', 'slide2']], balloons: ['top', 'cart', 'top2', 'wheel2'] },
  airport: { land3d: 'field', flat: true, level: -40, pit: -75, sky: ['#3a9bef', '#e2f4ff'], fog: '#d9ecf8', sea: '#7cc45c', shallow: '#5da84a', sand: '#cdd2d8', land: '#8ccb66', road: ['#5f6873', '#58616c'], kerb: ['#ffd23f', '#3a414c'],
    plank: ['#b4bcc6', '#a9b2bd'], wood: ['#dfe5ec', '#8b96a4'], shoulder: '#e3e7ec', rail: '#ffffff', cloud: '#ffffff', light: ['#ffffff', '#b4bcb4', 0.78, '#fff0d4', 0.6],
    near: [['oak-tree', 6], ['bush', 6]], far: [['oak-tree', 12], ['bush', 5]], low: 'bush', count: 150, slick: ['#8a5530', '#6b3f22'], ball: ['#2f8fe0', '#ffffff', '#5fd06a', '#2f8fe0'],
    landmarks: [['grandstand', 1090, 798, 300], ['grandstand', 1170, 798, 300]], balloons: [] },
};

// ---- Models made in Blender (see MODELS.md). Anything missing or broken falls back to the simple built-in shapes. ----
async function loadModels(files) {
  const loader = new THREE.GLTFLoader(), out = { chars: {}, props: {} };
  const load = async f => { try { const s = (await loader.loadAsync('models/' + f)).scene; s.updateMatrixWorld(true); return s; } catch (e) { console.warn('Could not load ' + f, e); return null; } };
  if (files.includes('kart.glb')) {
    const k = await load('kart.glb'), missing = ['Body', 'Seat', 'WheelFL', 'WheelFR', 'WheelBL', 'WheelBR'].filter(n => !k || !k.getObjectByName(n));
    if (k && !missing.length) out.kart = k; else if (k) console.warn('kart.glb is missing: ' + missing.join(', '));
  }
  await Promise.all(files.filter(f => f.startsWith('char-')).map(async f => { const c = await load(f); if (c) out.chars[f.slice(5, -4)] = c; })); // drivers
  await Promise.all(files.filter(f => f !== 'kart.glb' && !f.startsWith('char-')).map(async f => { const m = await load(f); if (m) out.props[f.slice(0, -4)] = m; })); // scenery and items
  return out;
}
// How far the legs of an arch are from the middle of the opening
function archGap(model) { let gap = 1e9; const v = new THREE.Vector3(); model.traverse(o => { if (o.isMesh) for (let i = 0; i < o.geometry.attributes.position.count; i++) { v.fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld); if (v.y < 110) gap = Math.min(gap, Math.abs(v.z)); } }); return Math.max(60, gap); }
// Joins parts into one mesh with the colours baked in, and gives the "Paint" material the player's colour
function bake(parts, paint, material, only = null) { // only: a test on the material's name
  const pos = [], nor = [], col = [], idx = [], v = new THREE.Vector3(), nm = new THREE.Matrix3(); // idx: corners shared by several triangles are only worked out once
  for (const { from, at = [0, 0, 0] } of parts) {
    const back = new THREE.Matrix4().copy(from.matrixWorld).invert(), shift = new THREE.Matrix4().makeTranslation(...at);
    from.traverse(o => { if (!o.isMesh || only && !only(o.material.name)) return;
      const m = shift.clone().multiply(back).multiply(o.matrixWorld), g = o.geometry, P = g.attributes.position, Q = g.attributes.normal, base = pos.length/3; nm.getNormalMatrix(m);
      const c = o.material.name.startsWith('Paint') ? paint : o.material.color.clone().convertLinearToSRGB(); // model files store linear colours
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(Q, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
      for (let i = 0, n = g.index ? g.index.count : P.count; i < n; i++) idx.push(base + (g.index ? g.index.getX(i) : i)); });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return new THREE.Mesh(g, material);
}

// Head and shoulders pictures of every driver in every colour, for the TV lobby and the phones
function driverPictures(chars, colours, size = 160) {
  const canvas = document.createElement('canvas'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }), out = {};
  renderer.setSize(size, size, false); const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 1, 500), light = new THREE.DirectionalLight('#fff3d6', 0.6), material = new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#3a3a3a', shininess: 45 });
  light.position.set(1, 1.2, 0.8); scene.add(light, new THREE.HemisphereLight('#ffffff', '#b8a888', 0.8)); camera.position.set(100, 32, 48); camera.lookAt(0, 17, 0);
  for (const [name, model] of Object.entries(chars)) for (const colour of colours) {
    const mesh = bake([{ from: model }], hex(colour), material); scene.add(mesh); renderer.render(scene, camera); out[`${name}-${colour.slice(1)}`] = canvas.toDataURL('image/png'); scene.remove(mesh); mesh.geometry.dispose();
  }
  renderer.dispose(); renderer.forceContextLoss(); return out;
}

// The same colours after dark: a clear, moonlit night. It has to stay easy to see where the road goes, even on a TV that shows dark colours darker than they are
function atNight(t) {
  const space = t.land3d === 'none', [sky, glow] = space ? ['#0a0826', '#3a2272'] : ['#101c4a', '#4a66b4'];
  return { ...t, sky: [sky, glow], fog: '#' + mixC(hex(glow), hex(sky), 0.3).getHexString(), cloud: t.cloud && '#5a72b8', light: ['#b4c6ff', '#5866a4', space ? 0.88 : 0.68, '#cfdcff', 0.36] };
}
function createView(canvas, map, models = { chars: {}, props: {} }) {
  const { night, fog, mirror } = map.look || {}, theme = night ? atNight(THEMES[map.theme]) : THEMES[map.theme], T = map.track, ALL = [...T, ...map.paths.slice(1).flatMap(p => p.track.slice(p.a + 1, p.a + p.len))], N = map.N, HALF = map.half, W = 1600*map.zoom, H = 900*map.zoom, mod = i => ((i % N) + N) % N;
  const at = (i, off, up = 0) => on(map.paths[0], i, off, up), on = (path, i, off, up = 0) => { const p = path.track[((i % path.N) + path.N) % path.N]; return [p.x - Math.sin(p.d)*off, p.h + up, p.y + Math.cos(p.d)*off]; };
  const col = {}; Object.keys(theme).filter(k => /^#/.test([].concat(theme[k])[0])).forEach(k => col[k] = Array.isArray(theme[k]) ? theme[k].filter(c => /^#/.test(c)).map(hex) : hex(theme[k]));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setScissorTest(true); renderer.autoClear = false;
  const scene = new THREE.Scene(); scene.fog = fog ? new THREE.Fog(night ? '#3a4874' : '#cfd6db', 130, 1150) : new THREE.Fog(theme.fog, night ? 1100 : 1400, night ? 4600 : 5200);
  scene.add(new THREE.HemisphereLight(...theme.light.slice(0, 3)));
  const sun = new THREE.DirectionalLight(...theme.light.slice(3)); sun.position.set(0.5, 1, 0.35); scene.add(sun);
  const flat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

  // Sky: a dome that follows each camera. It starts as the haze colour, so there is no line at the horizon
  if (fog) { col.fog = scene.fog.color.clone(); col.sky = [col.fog, col.fog]; }
  const domeGeo = new THREE.SphereGeometry(5000, 24, 60), dc = [];
  for (let i = 0; i < domeGeo.attributes.position.count; i++) { const y = domeGeo.attributes.position.getY(i), c = mixC(mixC(col.fog, col.sky[1], (y - 100) / 900), col.sky[0], (y - 400) / 2600); dc.push(c.r, c.g, c.b); }
  domeGeo.setAttribute('color', new THREE.Float32BufferAttribute(dc, 3));
  const dome = new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); dome.renderOrder = -1; dome.frustumCulled = false; scene.add(dome);

  const small = []; // little things, which are left out when they are too far away to matter
  const TICK = { value: 0 }; // the time, for the parts that the graphics card moves by itself
  const glow = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, fog: false });

  // ---- Land and sea ----
  const strata = ['#b5532c', '#d9824a', '#c4643a', '#e8a066'].map(hex);
  const solid = theme.land3d !== 'none', canyon = theme.land3d === 'canyon', field = theme.land3d === 'field', gapPts = ALL.filter(p => p.gap && !(field && p.bridge)), SEA = theme.level, BASE = canyon ? -20 : SEA;
  const nearRoad = (x, z) => { let best = 1e9, p = null; for (let i = 0; i < ALL.length; i += 2) { const q = ALL[i], d = Math.hypot(q.x - x, q.y - z); if (d < best) { best = d; p = q; } } return [best, p]; };
  // How far inside the water a spot is (less than 0 on dry land)
  const inWater = (x, z) => { let best = -1e9; for (const w of map.water) { let near = 1e9, inside = false; for (let i = 0, j = w.length - 1; i < w.length; j = i++) { const [ax, az] = w[j], [bx, bz] = w[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax)*dx + (z - az)*dz)/(dx*dx + dz*dz))); near = Math.min(near, Math.hypot(ax + dx*t - x, az + dz*t - z)); if ((az > z) !== (bz > z) && x < (bx - ax)*(z - az)/(bz - az) + ax) inside = !inside; } best = Math.max(best, inside ? near : -near); } return best; };
  const landHeight = (x, z) => {
    const rim = Math.min(x, W - x, z, H - z) + 40*Math.sin(x/170) + 40*Math.cos(z/190);
    let h = -70 + 82*smooth(-160, 130, rim) + 22*smooth(300, 700, rim)*(1 + Math.sin(x/260)*Math.cos(z/310)), cap = 1e9;
    if (canyon) h = 4 + 10*Math.sin(x/230)*Math.cos(z/270) + 190*smooth(-60, -190, rim) + 170*smooth(-290, -400, rim); // cliffs all round
    let wet = -1e9; if (field) { wet = map.water.length ? inWater(x, z) : -1e9; h = 16 + 14*Math.sin(x/420)*Math.cos(z/510) + 330*smooth(-60, -1150, rim)*(0.75 + 0.35*Math.sin(x/610 + z/480)); h += (-80 - h)*smooth(-130, 60, wet); }
    if (theme.flat) h = -7 + 300*smooth(-820, -1250, rim); // an airfield: level all over, with hills in the distance
    let best = 1e9, bp = null;
    for (let i = 0; i < ALL.length; i += 2) {
      const q = ALL[i], d = Math.hypot(q.x - x, q.y - z);
      if (d < q.wall + 125) cap = Math.min(cap, q.base - (q.bridge ? 60 : 7));
      if (!q.bridge && !q.gap && d < best) { best = d; bp = q; }
    }
    if (bp) h += (Math.max(bp.base - 7, -7) - h) * (1 - smooth(bp.wall + 70, bp.wall + (map.hills ? 330 + 700*smooth(0, -400, wet) : 330), best));
    h = Math.min(h, cap);
    for (const q of gapPts) { const d = Math.hypot(q.x - x, q.y - z); if (d < 420) h = Math.min(h, theme.pit + (5 - theme.pit)*smooth(230, canyon ? 330 : 420, d)); }
    return h;
  };
  const land = new Batch(), cell = 75, rimW = canyon ? 750 : field ? 1250 : 300, nx = Math.ceil((W + rimW*2)/cell), nz = Math.ceil((H + rimW*2)/cell), grid = [];
  const paved = theme.flat ? ['hangarA', 'hangarB', 'fire', 'tower'].map(k => [...map.spots[k], 430]) : [];
  if (solid) { for (let j = 0; j <= nz; j++) { grid.push([]); for (let i = 0; i <= nx; i++) { const x = i*cell - rimW, z = j*cell - rimW; grid[j].push([x, landHeight(x, z), z]); } }
  const landColour = (h, x, z) => { if (theme.flat) { const [d, p] = nearRoad(x, z), k = Math.max(1 - smooth(p.wall + 130, p.wall + 190, d), z > 2560 && z < 3700 && x > 1300 && x < W - 1300 ? 1 : 0, ...paved.map(([a, b, r]) => 1 - smooth(r, r + 60, Math.hypot(x - a, z - b)))); return mixC(mixC(col.land, C(0, 0, 0), 0.03 + Math.abs(Math.sin(x*0.013)*Math.cos(z*0.017))*0.06), col.sand, k); }
     if (canyon && (h > 40 || h < -30)) return strata[Math.floor(Math.abs(h)/38) % 4]; const [d] = nearRoad(x, z), wild = Math.sin(x*0.013)*Math.cos(z*0.017)*0.12; return mixC(mixC(col.sand, col.land, (theme.streets ? smooth(520, 760, d + wild*300) : smooth(200, 330, d + wild*300))*smooth(2, 14, h)), C(0, 0, 0), 0.03 + Math.abs(wild)*0.35); };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = grid[j][i], b = grid[j][i+1], c = grid[j+1][i+1], d = grid[j+1][i]; if (Math.max(a[1], b[1], c[1], d[1]) < SEA - 25) continue;
    land.quad(a, d, c, b, landColour((a[1]+b[1]+c[1]+d[1])/4, a[0] + cell/2, a[2] + cell/2));
  }
  scene.add(...land.spread(flat)); }
  let sea = null;
  if (solid) {
    sea = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), new THREE.MeshLambertMaterial({ color: theme.sea, transparent: true, opacity: map.theme === 'beach' || map.theme === 'harbour' ? 0.86 : 0.96 })); if (!theme.flat) sea.material.onBeforeCompile = k => { // ripples that drift and catch the light, fading out in the distance
      k.uniforms.uT = TICK; k.uniforms.uShine = { value: hex(night ? '#8fb0ff' : '#ffffff').multiplyScalar(night ? 0.16 : 0.2) }; k.vertexShader = 'varying vec2 vSea;\n' + k.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSea = (modelMatrix*vec4(transformed, 1.0)).xz;');
      k.fragmentShader = 'varying vec2 vSea; uniform float uT; uniform vec3 uShine;\n' + k.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 w = vSea*0.017; float r = sin(w.x + uT*0.7 + sin(w.y*1.3 + uT*0.5)*1.5)*sin(w.y*1.2 - uT*0.6 + sin(w.x*0.8 - uT*0.3)*1.6);
        diffuseColor.rgb += uShine*(smoothstep(0.55, 0.8, r) + 0.5*smoothstep(0.6, 0.7, -r))*exp(-length(vViewPosition)/1700.0);`); };
    sea.rotation.x = -Math.PI/2; sea.position.set(W/2, SEA, H/2); scene.add(sea);
    const deep = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), new THREE.MeshLambertMaterial({ color: theme.shallow })); deep.rotation.x = -Math.PI/2; deep.position.set(W/2, SEA - 45, H/2); scene.add(deep);
  }

  // ---- Road ----
  const pools = []; // light on the ground at night: [x, y, z, how wide, colour, how strong]
  const road = new Batch(), paint = new Batch(), kerbs = night ? new Batch() : road, wood = col.wood, orange = map.theme === 'space' ? [hex('#ffd23f'), hex('#ff7ad9')] : [hex('#ffb300'), hex('#ff7043')], FOOT = solid ? BASE - 40 : null;
  const foot = p => FOOT === null ? p[1] - 45 : canyon ? theme.pit : FOOT;
  const strip = (path, i, a, b, c, d, colour, up = 0, batch = road) => batch.quad(on(path, i, a, up), on(path, i, b, up), on(path, i+1, d, up), on(path, i+1, c, up), colour);
  const white0 = C(0.97, 0.98, 1), navy = hex('#1e5fb0'), black3 = C(0, 0, 0), dirt = canyon ? [hex('#b98a5e'), hex('#ab7c52')] : map.theme === 'christmas' ? [hex('#bfe3f5'), hex('#aed7ee')] : map.theme === 'space' ? [hex('#6f6590'), hex('#625884')] : map.theme === 'candy' ? [hex('#8a5230'), hex('#7c4828')] : map.theme === 'forest' ? [hex('#8d6539'), hex('#805a31')] : map.theme === 'airport' ? [hex('#464e59'), hex('#59626e')] : [hex('#dfc184'), hex('#d3b374')];
  const lamps = new Batch(), lampColour = { beach: ['#ffd98a', '#ff9e5a'], canyon: ['#ffb35a', '#ffd98a'], candy: ['#ff7ac4', '#8fe8ff'], space: ['#29f0ff', '#ff4fd8'], christmas: ['#ff5a4e', '#6dff8a', '#ffd98a'], harbour: ['#ffe7b0'], forest: ['#ffcf7a', '#fff0b8'], funfair: ['#ff4f9a', '#ffe04a', '#5fd3ff', '#8be36b'], silverstone: ['#ff5a4e', '#ffffff'], airport: ['#5fb4ff', '#ffffff'] }[map.theme].map(hex);
  const nearest = (path, key) => { const [x, z] = key; let best = 0, bd = 1e12; path.track.forEach((p, i) => { const d = (p.x - x)**2 + (p.y - z)**2; if (d < bd) { bd = d; best = i; } }); return best; };
  const cargoAt = theme.flat ? nearest(map.paths[3], [(mirror ? 1600 - 1209 : 1209)*map.zoom, 645*map.zoom]) : 0, hall = []; // where the cargo plane stands, and the stretches of baggage hall with a roof
  function layRoad(path, from, to) {
    const T = path.track, mod = i => ((i % path.N) + path.N) % path.N, at = (i, off, up) => on(path, i, off, up);
    const others = path.id ? map.paths[0].track : map.paths.slice(1).flatMap(p => p.track.slice(p.a + 1, p.a + p.len)), clear = (p, e, grow, key = 'half') => field ? !others.some(q => Math.abs(q.h - p.h) < 40 && Math.abs(q.x - e[0]) < 300 && Math.hypot(q.x - e[0], q.y - e[2]) < q[key] + grow) : !p.open || !others.some(q => q.open && Math.hypot(q.x - e[0], q.y - e[2]) < q[key] + grow); // is this spot free of the road that joins here?
    for (let i = from; i < to; i++) {
      const p = T[mod(i)], q = T[mod(i+1)], tracks = !path.id && map.rail != null && Math.abs(i - map.rail) < 5; if (p.gap || p.lift) continue; // a drawbridge is drawn separately
      const cliff = () => { const a = at(i, -p.wall), b = at(i, p.wall); road.quad(a, b, [b[0], foot(b), b[2]], [a[0], foot(a), a[2]], canyon ? strata[2] : wood[1]); };
      if (q.gap) { cliff(); continue; }
      if (T[mod(i-1)].gap) cliff();
      const lipEnd = p.ramp && !q.ramp, joined = path.id && p.open, up = joined ? -0.8 : 0; // a ramp drops straight down at its end
      const k = Math.floor(i/2) % 2, main = p.ramp && q.ramp ? orange[k] : p.rough ? dirt[Math.floor(i/2) % 2] : p.bridge ? (path.rails ? hex(i % 2 ? '#ff5a6e' : '#ffd23f') : col.plank[i % 2]) : col.road[Math.floor(i/3) % 2];
      if (lipEnd) { const a = at(i, -p.wall), b = at(i, p.wall), dh = p.h - p.base; road.quad(a, b, [b[0], b[1]-dh, b[2]], [a[0], a[1]-dh, a[2]], wood[1]);
        road.quad([a[0], a[1]-dh, a[2]], [b[0], b[1]-dh, b[2]], at(i+1, q.wall), at(i+1, -q.wall), main); continue; }
      strip(path, i, -p.half, p.half, -q.half, q.half, main, up);
      for (const s of [-1, 1]) {
        if (clear(p, at(i, s*(p.half+6)), 0) && !p.rough) strip(path, i, s*p.half, s*(p.half+11), s*q.half, s*(q.half+11), col.kerb[k], 1.5, kerbs);
        const lone = p.bridge || q.bridge; if (!lone && (!field || clear(p, at(i, s*(p.half+p.wall)/2), -22))) strip(path, i, s*(p.half + (p.rough ? 0 : 11)), s*p.wall, s*(q.half + (p.rough ? 0 : 11)), s*q.wall, p.ramp ? wood[k] : col.shoulder, (joined ? -2.6 : -1.7) - (field && p.open ? 3 : 0));
        const w = p.bridge ? p.half + 11 : p.wall, v = p.bridge ? q.half + 11 : q.wall, a = at(i, s*w, -1.7), b = at(i+1, s*v, -1.7), low = p.bridge ? 22 : map.hills ? 170 : p.ramp ? 70 : 45;
        road.quad(a, b, [b[0], b[1]-low, b[2]], [a[0], a[1]-low, a[2]], p.bridge || p.ramp ? wood[1] : mixC(col.shoulder, black3, 0.12));
        if (p.bridge) { const e = at(i, s*(p.half+13), 24), f = at(i+1, s*(q.half+13), 24); if (clear(p, e, 4)) { if (i % 3 === 0) road.add(box, col.rail, e[0], e[1]-11, e[2], { s: [6, 30, 6], ry: -p.d }); road.add(box, col.rail, (e[0]+f[0])/2, (e[1]+f[1])/2, (e[2]+f[2])/2, { s: [23, 5, 4], ry: -p.d }); } }
        else if (i % 3 === 0 && !tracks) { const e = at(i, s*(p.wall + 9)); if (clear(p, e, 6, 'wall')) kerbs.add(tube, col.kerb[Math.floor(i/3) % 2], e[0], e[1]+7, e[2], { s: [8, 15, 8] }); }
        if (night && i % 6 === 0 && !tracks) { const e = at(i, s*(p.bridge ? p.half + 13 : p.wall + 9), p.bridge ? 32 : 19); if (clear(p, e, 4, p.bridge ? 'half' : 'wall')) { const c = lampColour[(i/6) % lampColour.length]; lamps.add(ball, c, ...e, { s: [6, 6, 6] }); if (!p.bridge) pools.push([e[0], e[1] - 19, e[2], 52, c, 0.5]); } } // little lights along the edges, each with a glow on the ground
      }
      if (i % 4 < 2 && !p.ramp && !p.rough && !joined) strip(path, i, -3, 3, -3, 3, C(1, 1, 1), 1, paint);
      if (p.rough && !joined && map.theme !== 'airport') for (let n = 0; n < 2; n++) { const v = Math.sin(i*12.9 + n*78.2)*43758.5, o = (v - Math.floor(v))*2 - 1, e = at(i, o*p.half*0.95); road.add(ball, mixC(dirt[0], n ? black3 : C(1, 1, 1), 0.22), e[0], e[1], e[2], { s: [9 + 5*o, 3.5, 8], ry: i }); } // bumps
      if (p.ramp && q.ramp && i % 3 === 0) for (const o of [-60, 0, 60]) { const t = at(i+1.0, o, 2), l = at(i, o-22, 2), r = at(i, o+22, 2); paint.tri(l, r, t, C(1, 1, 1)); }
      if (path.boats && p.bridge && !p.open) { // a yacht under each stretch of deck
        const w = p.half + 16, v = q.half + 16, low = SEA - 6; for (const s of [-1, 1]) { const a = at(i, s*w, -4), b = at(i+1, s*v, -4), f = (e, t) => [e[0], e[1] + (low - e[1])*t, e[2]]; road.quad(a, b, f(b, 0.45), f(a, 0.45), white0); road.quad(f(a, 0.45), f(b, 0.45), f(b, 0.62), f(a, 0.62), navy); road.quad(f(a, 0.62), f(b, 0.62), f(b, 1), f(a, 1), white0); }
        for (const [k, dir] of [[i, T[mod(i-1)].gap || T[mod(i-1)].open], [i+1, T[mod(i+2)].gap || T[mod(i+2)].open]]) if (dir) { const a = at(k, -w, -4), b = at(k, w, -4); road.quad(a, b, [b[0], low, b[2]], [a[0], low, a[2]], white0); }
      }
      if (p.bridge && solid && !path.boats && i % 9 === 0 && !(theme.flat && path.id === 3 && Math.abs(i - cargoAt) < 25)) { // legs, unless they would stand on a road below
        for (const s of [-1, 1]) { const e = at(i, s*p.half*0.8); if (ALL.some(r => r.h < p.h - 60 && Math.hypot(r.x-e[0], r.y-e[2]) < r.wall + 25)) continue; road.add(tube, wood[1], e[0], (e[1]-20 + FOOT)/2, e[2], { s: [8, e[1] - 20 - FOOT, 8] }); }
      }
      if (path.tunnel && !p.open && !p.ramp && T[mod(i-3)].open === 0 && T[mod(i+3)].open === 0) { // a tunnel: ribs, with a roof over most of it
        const ice = map.theme === 'christmas', port = theme.flat, c = ice ? [hex('#a9e2fa'), hex('#d6f3ff')] : port ? [hex('#f1f4f8'), hex('#c9d2dc')] : [hex('#8a5a30'), hex('#74481f')], w = p.wall + (port ? 80 : 10), H0 = 150, rise = 34;
        if (port) { if ([-1, 1].some(s => { const e = at(i, s*(w + 20)); return others.some(q => Math.hypot(q.x - e[0], q.y - e[2]) < q.wall + 24); })) continue; hall.push(i); for (const s of [-1, 1]) { road.quad(at(i, s*w, -8), at(i+1, s*w, -8), at(i+1, s*w, i % 12 < 6 ? 46 : H0), at(i, s*w, i % 12 < 6 ? 46 : H0), hex('#dfe5ec')); // walls with windows, and a moving belt along each one
          const belt = [[hex('#ffd23f'), 14, 34, 14, 34, 30, 30], [hex('#2b3038'), 34, 72, 34, 72, 30, 30], [hex('#8b96a4'), 14, 14, 14, 14, -4, 30]]; for (const [bc, a, b, , , lo, hi] of belt) road.quad(at(i, s*(p.wall + a), hi), at(i+1, s*(p.wall + a), hi), at(i+1, s*(p.wall + b), lo), at(i, s*(p.wall + b), lo), bc); } }
        if (i % 4 === 0) { for (const s of [-1, 1]) { const e = at(i, s*w); road.add(box, c[0], e[0], e[1] + H0/2 - 10, e[2], { s: [14, H0 + 20, 14], ry: -p.d }); const f = at(i, s*w*0.5, H0 + rise/2); road.add(box, c[0], ...f, { s: [14, 14, w*1.06], ry: -p.d, rx: s*Math.atan2(rise, w) }); }
          if (port && i % 8 === 0) road.add(box, hex('#fff3b0'), ...at(i, 0, H0 + 14), { s: [40, 4, 12], ry: -p.d }); else if (!ice || night) { const e = at(i, 0, H0 + rise - 26); lamps.add(ball, hex(ice ? '#bff0ff' : '#ffd76a'), ...e, { s: [6, 8, 6] }); } }
        if (i % 8 < 6) for (const s of [-1, 1]) { road.quad(at(i, 0, H0 + rise + 8), at(i+1, 0, H0 + rise + 8), at(i+1, s*(w+8), H0 + 8), at(i, s*(w+8), H0 + 8), c[Math.floor(i/2) % 2]); if (ice && i % 2) road.add(cone, hex('#e6faff'), ...at(i, s*w*(0.25 + (i*7 % 10)/16), H0 + 4), { s: [6, 26 + i % 5*5, 6], rx: Math.PI }); }
      }
    }
  }
  layRoad(map.paths[0], 0, N); for (const r of map.paths.slice(1)) layRoad(r, r.a, r.a + r.len);
  // ---- The sea tunnel: white ribs, with water and fish all round ----
  const swim = []; { const deepBlue = [hex('#1576b8'), hex('#1a86c8')], glassy = new Batch(), rib = hex('#eaf6ff');
    for (let i = 0; i < N; i++) { const p = T[i], q = T[mod(i+1)]; if (!p.tunnel || !q.tunnel) continue; const w = p.wall + 14, v = q.wall + 14, H0 = 150, out = 105;
      for (const s of [-1, 1]) { road.quad(at(i, s*(w + out), -30), at(i+1, s*(v + out), -30), at(i+1, s*(v + out), H0 + 40), at(i, s*(w + out), H0 + 40), deepBlue[Math.floor(i/5) % 2]); road.quad(at(i, s*(w + out), H0 + 40), at(i+1, s*(v + out), H0 + 40), at(i+1, 0, H0 + 150), at(i, 0, H0 + 150), deepBlue[Math.floor(i/5 + 1) % 2]);
        road.quad(at(i, s*(w + out + 3), H0 + 18), at(i+1, s*(v + out + 3), H0 + 18), at(i+1, s*(v + out + 3), H0 + 44), at(i, s*(w + out + 3), H0 + 44), rib); if (i % 14 < 7) road.quad(at(i, s*(w + out + 3), 60), at(i+1, s*(v + out + 3), 60), at(i+1, s*(v + out + 3), 105), at(i, s*(w + out + 3), 105), hex('#a8e6ff')); // from outside: a big aquarium with windows
        glassy.quad(at(i, s*w, 0), at(i+1, s*v, 0), at(i+1, s*v, H0), at(i, s*w, H0), hex('#a8e6ff')); glassy.quad(at(i, s*w, H0), at(i+1, s*v, H0), at(i+1, 0, H0 + 46), at(i, 0, H0 + 46), hex('#c4efff'));
        if (i % 7 === 0) { road.add(box, rib, ...at(i, s*w, H0/2), { s: [12, H0 + 6, 12], ry: -p.d }); road.add(box, rib, ...at(i, s*w*0.5, H0 + 23), { s: [12, 12, w*1.05], ry: -p.d, rx: s*Math.atan2(46, w) }); lamps.add(ball, hex('#dff6ff'), ...at(i, 0, H0 + 34), { s: [7, 6, 7] }); }
        if (i % 4 === 0) swim.push([i, s, 30 + (i*37 % 95), (i*53) % 100/100, w + 28 + (i*29 % 55)]); }
      if (!T[mod(i-1)].tunnel || !T[mod(i+2)].tunnel) { const k = T[mod(i-1)].tunnel ? i + 1 : i, e = p.wall + 14; for (const s of [-1, 1]) { road.quad(at(k, s*e, -30), at(k, s*(e + out + 14), -30), at(k, s*(e + out + 14), H0 + 60), at(k, s*e, H0 + 10), rib); road.quad(at(k, s*e, H0), at(k, s*(e + out + 14), H0 + 60), at(k, 0, H0 + 170), at(k, 0, H0 + 46), rib); } } }
    if (glassy.pos.length) { const m = glassy.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })); scene.add(m); } }
  // ---- A hangar the road runs through ----
  for (let i = 0; i < N; i++) { const p = T[i], q = T[mod(i+1)]; if (!p.shed || !theme.flat) continue; const R = 340, wallH = 130, dome = 150, arch = k => [-R*Math.cos(k*Math.PI/10), wallH + dome*Math.sin(k*Math.PI/10)], first = !T[mod(i-1)].shed, end = !q.shed, skin = [hex('#e9edf2'), hex('#ff8a2a')], inside = hex('#b9c4d0');
    if (!end) { for (const s of [-1, 1]) { road.quad(at(i, s*R, -12), at(i+1, s*R, -12), at(i+1, s*R, wallH), at(i, s*R, wallH), i % 10 < 5 ? hex('#cfd7e0') : inside); road.quad(at(i, s*(R+4), 60), at(i+1, s*(R+4), 60), at(i+1, s*(R+4), 104), at(i, s*(R+4), 104), hex('#8fd0ee')); }
      for (let k = 0; k < 10; k++) { const [a, h] = arch(k), [b, g] = arch(k + 1), window = (k === 3 || k === 6) && i % 8 < 5; if (!window) { road.quad(at(i, a, h), at(i+1, a, h), at(i+1, b, g), at(i, b, g), inside); road.quad(at(i, a*1.02, h + 5), at(i+1, a*1.02, h + 5), at(i+1, b*1.02, g + 5), at(i, b*1.02, g + 5), skin[k === 4 || k === 5 ? 1 : 0]); } }
      if (i % 8 === 0) for (let k = 0; k < 10; k++) { const [a, h] = arch(k), [b, g] = arch(k + 1); road.add(box, hex('#8b96a4'), ...at(i, (a + b)/2, (h + g)/2 - 6), { s: [8, 9, Math.hypot(b - a, g - h) + 4], ry: -p.d, rx: -Math.atan2(g - h, b - a) }); }
      if (i % 8 === 4) for (const o of [-120, 120]) { const e = at(i, o, 236); road.add(box, hex('#fff3b0'), ...e, { s: [60, 5, 16], ry: -p.d }); if (night) lamps.add(ball, hex('#fff0b8'), e[0], e[1] - 8, e[2], { s: [16, 6, 10] }); } }
    if (first || end) for (let k = -1; k < 11; k++) { const [a, h] = k < 0 ? [-R, -10] : arch(k), [b, g] = k < 0 ? [-R, wallH] : k > 9 ? [R, -10] : arch(k + 1), n = 4; for (let j = 0; j < n; j++) { const m = (j + 0.5)/n, y = h + (g - h)*m, o = a + (b - a)*m; road.add(box, j % 2 ? hex('#ffd23f') : hex('#2b3038'), ...at(i, o*1.02, y + 2), { s: [22, 22, Math.hypot(b - a, g - h)/n + 5], ry: -p.d, rx: -Math.atan2(g - h, b - a) }); } } // striped door frame
  }
  const inShed = T.map((p, i) => p.shed ? i : -1).filter(i => i >= 0), arch = (R, wall, dome, k, n = 10) => [-R*Math.cos(k*Math.PI/n), wall + dome*Math.sin(k*Math.PI/n)];
  const shell3d = new Batch(), panes = new Batch(); // the cake or space station, a little brighter than everything else
  // ---- A giant cake with the road running through it: three tiers, icing, cherries and candles ----
  if (map.theme === 'candy' && inShed.length) { const A = inShed[0], Z = inShed[inShed.length - 1], n = 10, R = 262, sponge = ['#f6d08e', '#ff9ec4', '#f6d08e', '#8a4f2a'].map(hex), top = [[318, -40, 268, 0, '#fff1d6', '#ff5fa8'], [232, 268, 382, 5, '#a6ecd6', '#ffffff'], [142, 382, 482, 10, '#fff2a0', '#ff5fa8']]; // each tier: half its width, bottom, top, how far it is set in, colour, icing
    const base = T[Math.round((A + Z)/2)].h, lift = i => base - T[mod(i)].h, up = (i, o, h) => at(i, o, h + lift(i));
    for (let i = A; i < Z; i++) { for (const s of [-1, 1]) for (let k = 0; k < 4; k++) shell3d.quad(at(i, s*R, -12 + k*31), at(i+1, s*R, -12 + k*31), at(i+1, s*R, 19 + k*31), at(i, s*R, 19 + k*31), sponge[k]); // inside: layers of sponge and jam
      for (let k = 0; k < n; k++) { const [a, h] = arch(R, 112, 116, k), [b, g] = arch(R, 112, 116, k + 1); shell3d.quad(at(i, a, h), at(i+1, a, h), at(i+1, b, g), at(i, b, g), hex(k % 2 ? '#ffc2dc' : '#ffd9ea')); }
      if (i % 2 === 0) { const k = 1 + (i*7 % 8), [a, h] = arch(R - 6, 112, 112, k + 0.5); shell3d.add(ball, hex(['#5fd3ff', '#ffe04a', '#8be36b', '#a56bff', '#ff5a4e'][i/2 % 5]), ...at(i, a, h), { s: [13, 6, 6], ry: i, rz: i }); } // hundreds and thousands
      if ((i - A) % 6 === 3) { const e = at(i, 0, 212); shell3d.add(ball, hex('#e53935'), ...e, { s: [15, 15, 15] }); if (night) lamps.add(ball, hex('#ffd0e4'), e[0], e[1] - 4, e[2], { s: [16, 16, 16] }); } }
    for (const [w, lo, hi, inset, body, icing] of top) { const a = A + inset, z = Z - inset, c = hex(body), d = hex(icing), cut = lo < 0; for (let i = a; i < z; i++) { for (const s of [-1, 1]) { shell3d.quad(up(i, s*w, lo), up(i+1, s*w, lo), up(i+1, s*w, hi), up(i, s*w, hi), c); shell3d.quad(up(i, s*(w+3), hi - 26), up(i+1, s*(w+3), hi - 26), up(i+1, s*(w+3), hi + 2), up(i, s*(w+3), hi + 2), d); if (cut) shell3d.quad(up(i, s*(w+3), 96), up(i+1, s*(w+3), 96), up(i+1, s*(w+3), 120), up(i, s*(w+3), 120), hex('#ff9ec4'));
          shell3d.add(ball, d, ...up(i, s*(w+2), hi - 24 - (i*37 % 26)), { s: [13, 20 + (i*37 % 26)*0.7, 8] }); if (i % 3 === 0) shell3d.add(blob, hex('#ffffff'), ...up(i, s*(w - 18), hi + 8), { s: [21, 17, 21] }); if (i % 6 === 0) shell3d.add(ball, hex('#e53935'), ...up(i, s*(w - 18), hi + 30), { s: [12, 12, 12] }); }
          shell3d.quad(up(i, -w, hi), up(i+1, -w, hi), up(i+1, w, hi), up(i, w, hi), d); }
      for (const [i, q] of [[a, -1], [z, 1]]) { if (cut) { for (const s of [-1, 1]) shell3d.quad(up(i, s*w, lo), up(i, s*R, lo), up(i, s*R, hi), up(i, s*w, hi), c); for (let k = 0; k < n; k++) { const [e, h] = arch(R, 112, 116, k), [b, g] = arch(R, 112, 116, k + 1); shell3d.quad(at(i, e, h), at(i, b, g), up(i, b, hi), up(i, e, hi), c); } }
          else shell3d.quad(up(i, -w, lo), up(i, w, lo), up(i, w, hi), up(i, -w, hi), c);
        for (let o = -w + 12; o < w; o += 26) shell3d.add(ball, d, ...up(i, o, hi - 16 - Math.abs(o*13 % 24)), { s: [9, 18 + Math.abs(o*13 % 24)*0.7, 14], ry: -T[mod(i)].d });
        if (cut) for (let k = 0; k <= 16; k++) { const [e, h] = k < 2 ? [-R, k*56 + 12] : k > 14 ? [R, (16 - k)*56 + 12] : arch(R, 112, 116, k - 2, 12); shell3d.add(blob, hex(k % 2 ? '#ffffff' : '#ff8fc7'), ...at(i, e, h), { s: [24, 24, 24] }); } } } // piped icing round the way in
    for (let k = 0; k < 5; k++) { const i = A + 11 + Math.round(k*(Z - A - 22)/4), o = k % 2 ? 75 : -75, e = up(i, o, 482), c = hex(['#5fd3ff', '#ff5a4e', '#8be36b', '#a56bff', '#ff9d3f'][k]); for (let j = 0; j < 5; j++) shell3d.add(tube, j % 2 ? hex('#ffffff') : c, e[0], e[1] + 11 + j*20, e[2], { s: [10, 20, 10] }); lamps.add(ball, hex('#ffd23f'), e[0], e[1] + 122, e[2], { s: [11, 20, 11] }); lamps.add(ball, hex('#ff8a2a'), e[0], e[1] + 114, e[2], { s: [7, 10, 7] }); } }
  // ---- A space station with the road running through it. The big windows show the stars ----
  if (map.theme === 'space' && inShed.length) { const A = inShed[0], Z = inShed[inShed.length - 1], n = 12, R = 235, W0 = 96, D = 128, shell = [hex('#e8ecf8'), hex('#c3cbe2')], dark = hex('#4b4f7a'), cyan = hex('#29f0ff'), pink = hex('#ff4fd8');
    for (let i = A; i < Z; i++) { const band = Math.floor((i - A)/8), rib = (i - A) % 8 === 0, c = shell[band % 2]; for (const s of [-1, 1]) { shell3d.quad(at(i, s*R, -46), at(i+1, s*R, -46), at(i+1, s*R, rib ? W0 : 34), at(i, s*R, rib ? W0 : 34), c); shell3d.quad(at(i, s*(R - 2), 26), at(i+1, s*(R - 2), 26), at(i+1, s*(R - 2), 32), at(i, s*(R - 2), 32), pink); lamps.quad(at(i, s*(R - 4), 6), at(i+1, s*(R - 4), 6), at(i+1, s*(R - 4), 12), at(i, s*(R - 4), 12), cyan); shell3d.quad(at(i, s*(p0(i) + 8), -8), at(i+1, s*(p0(i+1) + 8), -8), at(i+1, s*R, -8), at(i, s*R, -8), dark); }
      shell3d.quad(at(i, -R, -46), at(i+1, -R, -46), at(i+1, R, -46), at(i, R, -46), dark);
      for (let k = 0; k < n; k++) { const [a, h] = arch(R, W0, D, k, n), [b, g] = arch(R, W0, D, k + 1, n), glass = !rib && (k < 3 || k > 8); (glass ? panes : shell3d).quad(at(i, a, h), at(i+1, a, h), at(i+1, b, g), at(i, b, g), glass ? hex('#8fe8ff') : k === 5 || k === 6 ? dark : c); }
      if (rib) { for (let k = 0; k < n; k++) { const [a, h] = arch(R, W0, D, k, n), [b, g] = arch(R, W0, D, k + 1, n); shell3d.add(box, dark, ...at(i, (a + b)/2, (h + g)/2), { s: [16, 14, Math.hypot(b - a, g - h) + 6], ry: -T[mod(i)].d, rx: -Math.atan2(g - h, b - a) }); } for (const o of [-60, 60]) lamps.add(box, hex('#dff8ff'), ...at(i + 3, o, W0 + D - 16), { s: [70, 4, 12], ry: -T[mod(i)].d }); } }
    for (const i of [A, Z]) { for (let k = -1; k < n + 1; k++) { const [a, h] = k < 0 ? [-R, -46] : arch(R, W0, D, k, n), [b, g] = k < 0 ? [-R, W0] : k >= n ? [R, -46] : arch(R, W0, D, k + 1, n); shell3d.add(box, k % 2 ? hex('#ffd23f') : hex('#2b2d52'), ...at(i, (a + b)/2, (h + g)/2), { s: [30, 26, Math.hypot(b - a, g - h) + 8], ry: -T[mod(i)].d, rx: -Math.atan2(g - h, b - a) }); } }
    const m0 = Math.round((A + Z)/2); for (const s of [-1, 1]) for (const f of [-8, 8]) { shell3d.add(box, dark, ...at(m0 + f, s*(R + 40), 60), { s: [14, 14, 90], ry: -T[mod(m0 + f)].d }); shell3d.add(box, hex('#2f7bff'), ...at(m0 + f, s*(R + 175), 60), { s: [110, 6, 190], ry: -T[mod(m0 + f)].d }); for (let j = 0; j < 4; j++) shell3d.add(box, hex('#bfe0ff'), ...at(m0 + f, s*(R + 95 + j*53), 64), { s: [112, 3, 5], ry: -T[mod(m0 + f)].d }); } // solar panels
    shell3d.add(tube, dark, ...at(m0, 0, W0 + D + 40), { s: [9, 90, 9] }); shell3d.add(cone, hex('#ffffff'), ...at(m0, 0, W0 + D + 106), { s: [62, 40, 62], rx: Math.PI }); lamps.add(ball, hex('#ff5a4e'), ...at(m0, 0, W0 + D + 128), { s: [9, 9, 9] }); }
  if (shell3d.pos.length) scene.add(...shell3d.spread(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: night ? '#1c1420' : map.theme === 'candy' ? '#4c3a44' : '#2c2c40' })));
  if (panes.pos.length) scene.add(panes.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })));
  function p0(i) { return T[mod(i)].half; }
  const sq = HALF*2/12; // start line
  for (let r = 0; r < 2; r++) for (let c = 0; c < 12; c++) { const a = at(0, 0, 1.6), d = T[0].d, f = (u, v) => [a[0] + Math.cos(d)*u - Math.sin(d)*v, a[1], a[2] + Math.sin(d)*u + Math.cos(d)*v]; paint.quad(f(r*sq, c*sq-HALF), f(r*sq, (c+1)*sq-HALF), f((r+1)*sq, (c+1)*sq-HALF), f((r+1)*sq, c*sq-HALF), (r+c) % 2 ? C(0.08,0.08,0.08) : C(1,1,1)); }
  for (const d of map.decks) for (let k = 0; k < d.len; k++) { // raised platforms
    const u = d.rise*Math.min(1, k/d.ramp), v = d.rise*Math.min(1, (k+1)/d.ramp), i = d.from + k, a = at(i, d.lo, u), b = at(i, d.hi, u), c = at(i+1, d.hi, v), e = at(i+1, d.lo, v), drop = (p, h) => [p[0], p[1]-h, p[2]];
    road.quad(a, b, c, e, k < d.ramp ? orange[Math.floor(k/2) % 2] : wood[k % 2]); road.quad(b, c, drop(c, v), drop(b, u), wood[1]); road.quad(a, e, drop(e, v), drop(a, u), wood[1]);
    if (k === d.len - 1) road.quad(c, e, drop(e, v), drop(c, v), wood[1]);
  }
  const shines = c => new THREE.MeshBasicMaterial({ vertexColors: true, color: c, side: THREE.DoubleSide }); // at night the kerbs and lines show up by themselves, like the ones on real roads
  if (night) scene.add(...kerbs.spread(shines('#b9c0dc'), 2600));
  scene.add(...road.spread(flat), ...paint.spread(new THREE[night ? 'MeshBasicMaterial' : 'MeshLambertMaterial']({ vertexColors: true, color: night ? '#cdd6f4' : '#ffffff', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 2600));
  const padBatch = new Batch();
  for (const path of map.paths) for (const d of path.pads) for (let k = 0; k < d.len; k++) { const m = (d.lo+d.hi)/2, w = (d.hi-d.lo)/2; strip(path, d.from+k, d.lo, d.hi, d.lo, d.hi, hex(k % 2 ? '#00c2ff' : '#0091ea'), 1.8, padBatch); padBatch.tri(on(path, d.from+k, m-w*0.6, 2.6), on(path, d.from+k, m+w*0.6, 2.6), on(path, d.from+k+1, m, 2.6), hex('#eaffff')); }
  const padMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); scene.add(padBatch.mesh(padMat));

  if (lamps.pos.length) scene.add(...lamps.spread(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), 2600));

  // ---- Scenery ----
  // Each of these is a simple stand-in. If a Blender file with the same name exists it is used instead.
  const props = new Batch(), rand = seeded(77), pick = a => a[Math.floor(rand()*a.length)], white = C(1, 1, 1), green = [hex('#3fa34d'), hex('#2e8b46'), hex('#58b957')], trunk = hex('#a9793f');
  const lump = (x, y, z, s, c, squash = 0.8) => props.add(ball, c, x, y, z, { s: [s, s*squash, s*0.92], ry: rand()*6 });
  const local = (x, y, z, ry) => ({ parent: new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z) });
  const build = {
    palm(x, y, z, s) {
      const lean = rand()*6.28, dx = Math.cos(lean), dz = Math.sin(lean);
      for (let k = 0; k < 4; k++) props.add(tube, k % 2 ? trunk : hex('#95682f'), x + dx*k*k*3*s, y + (k*34 + 14)*s, z + dz*k*k*3*s, { s: [(9 - k)*s, 38*s, (9 - k)*s] });
      const tx = x + dx*30*s, ty = y + 138*s, tz = z + dz*30*s;
      for (let k = 0; k < 7; k++) { const a = k*0.9 + lean, g = green[k % 3], c = Math.cos(a), n = Math.sin(a), side = 15*s, L = 40*s, M = 82*s;
        const mid = [tx + c*L, ty + 12*s, tz + n*L], tip = [tx + c*M, ty - 26*s, tz + n*M];
        for (const q of [-1, 1]) { const e = [mid[0] - n*side*q, mid[1] - 9*s, mid[2] + c*side*q]; props.tri([tx, ty, tz], mid, e, g); props.tri(mid, tip, e, g); } }
      for (let k = 0; k < 3; k++) props.add(ball, hex('#6d4520'), tx + Math.cos(k*2.1)*8*s, ty - 6*s, tz + Math.sin(k*2.1)*8*s, { s: [6*s, 6*s, 6*s] });
    },
    umbrella(x, y, z) { const c = hex(pick(['#ff5a4e', '#ffd23f', '#3fa7ff', '#ff7eb6'])); props.add(tube, white, x, y+30, z, { s: [2, 62, 2] });
      for (let k = 0; k < 8; k++) { const a = k*Math.PI/4, b = a + Math.PI/4; props.tri([x, y+74, z], [x+Math.cos(a)*42, y+52, z+Math.sin(a)*42], [x+Math.cos(b)*42, y+52, z+Math.sin(b)*42], k % 2 ? white : c); }
      props.add(box, c, x + 34, y + 4, z + 10, { s: [22, 3, 54], ry: rand()*3 }); },
    'rock-a'(x, y, z, s) { lump(x, y, z, 22*s, mixC(hex('#9aa3a8'), hex('#c9b48f'), rand()), 0.7); },
    'rock-b'(x, y, z, s) { lump(x, y, z, 26*s, pick(strata), 0.8); if (rand() < 0.5) lump(x + 24*s, y, z + 10*s, 14*s, pick(strata)); },
    bush(x, y, z, s) { for (let k = 0; k < 3; k++) lump(x + (k-1)*20*s, y + 10*s, z + (k % 2)*12*s, 25*s, green[k]); },
    'bush-dry'(x, y, z, s) { for (let k = 0; k < 3; k++) lump(x + (k-1)*13*s, y + 7*s, z + (k % 2)*9*s, 15*s, hex(['#8a9a4b', '#a39a52', '#74853f'][k])); },
    'beach-hut'(x, y, z, s, ry) { const o = local(x, y, z, ry + Math.PI/2), c = hex(pick(['#ff5a4e', '#3fa7ff', '#ffd23f']));
      props.add(box, hex('#e8c48a'), 0, 32, 0, { ...o, s: [90, 64, 70] }); props.add(box, hex('#5d3a1a'), 0, 40, 36, { ...o, s: [64, 26, 2] }); props.add(box, white, 0, 24, 42, { ...o, s: [80, 5, 16] });
      for (let k = 0; k < 6; k++) props.add(box, k % 2 ? white : c, -40 + k*16, 62, 48, { ...o, s: [16, 3, 34], rx: 0.35 }); props.add(cone, hex('#c79a4b'), 0, 88, 0, { ...o, s: [78, 50, 66], ry: Math.PI/8 }); },
    sailboat(x, y, z, s, ry) { props.add(box, pick([hex('#ff5a4e'), white]), x, y+34, z, { s: [90, 22, 34], ry }); props.add(tube, trunk, x, y+106, z, { s: [3, 140, 3] }); props.tri([x+4, y+171, z], [x+4, y+56, z], [x+62*Math.cos(ry), y+60, z-62*Math.sin(ry)], white); },
    cactus(x, y, z, s) { const g = hex('#4f9a4a'), t = (a, b, c, r, h, o) => props.add(tube, g, x+a*s, y+b*s, z+c*s, { s: [r*s, h*s, r*s], ...o }); t(0, 40, 0, 10, 84); lump(x, y+82*s, z, 10*s, g);
      t(17, 40, 0, 6, 26, { rz: Math.PI/2 }); t(28, 54, 0, 6, 32); t(-16, 52, 0, 6, 22, { rz: Math.PI/2 }); t(-25, 63, 0, 6, 26); lump(x+28*s, y+70*s, z, 6*s, hex('#ff7eb6')); },
    mesa(x, y, z, s) { let r = 120*s, h = 0; const ry = rand()*3; for (let k = 0; k < 5; k++) { const t = (k === 4 ? 26 : 66)*s; props.add(tube, strata[k % 4], x, y + h + t/2 - 8, z, { s: [r, t, r*0.82], ry }); h += t; r *= k === 3 ? 1.06 : 0.86; } },
    'rock-arch'(x, y, z, s, ry) { const o = local(x, y, z, ry); for (const q of [-1, 1]) for (let k = 0; k < 5; k++) props.add(tube, strata[k % 4], q*0, -40 + k*62, q*(262 - k*k*4), { ...o, s: [58 - k*2, 64, 62 - k*3], ry: k });
      for (let k = -3; k <= 3; k++) props.add(box, strata[(k+4) % 4], 0, 272 - k*k*4, k*68, { ...o, s: [104, 62, 72], rx: k*0.09 }); },
    'lantern-post'(x, y, z, s, ry) { const o = local(x, y, z, ry), w = hex('#7a4524'); props.add(box, w, 0, 55, 0, { ...o, s: [8, 112, 8] }); props.add(box, w, 18, 104, 0, { ...o, s: [44, 7, 7] }); props.add(box, hex('#3a2a20'), 34, 84, 0, { ...o, s: [15, 4, 15] }); props.add(box, hex('#ffd76a'), 34, 74, 0, { ...o, s: [12, 18, 12] }); },
    lollipop(x, y, z, s) { const c = hex(pick(['#ff4f9a', '#5fd3ff', '#ffcf3f', '#a56bff', '#6fdc6b'])), ry = rand()*3, o = local(x, y, z, ry); props.add(tube, white, 0, 38*s, 0, { ...o, s: [3.5*s, 80*s, 3.5*s] });
      for (let k = 0; k < 4; k++) props.add(new THREE.CylinderGeometry(1, 1, 1, 18), k % 2 ? white : c, 0, 100*s, 0, { ...o, s: [(34 - k*8.5)*s, (10 + k*2)*s, (34 - k*8.5)*s], rx: Math.PI/2 }); },
    'candy-cane'(x, y, z, s) { const o = local(x, y, z, rand()*6), r = hex('#ff3b5c'); for (let k = 0; k < 8; k++) props.add(tube, k % 2 ? white : r, 0, (k*10.5 + 5)*s, 0, { ...o, s: [6*s, 11*s, 6*s] });
      for (let k = 0; k < 7; k++) { const a = Math.PI - k*0.5; props.add(tube, k % 2 ? r : white, (20 + Math.cos(a)*20)*s, (88 + Math.sin(a)*20)*s, 0, { ...o, s: [6*s, 12*s, 6*s], rz: a }); } },
    cupcake(x, y, z, s) { props.add(new THREE.CylinderGeometry(1, 0.72, 1, 14), hex(pick(['#5fd3ff', '#ffcf3f', '#a56bff'])), x, y+22*s, z, { s: [40*s, 46*s, 40*s] }); const c = pick([white, hex('#ff8fc7'), hex('#fff0b8')]); for (let k = 0; k < 3; k++) props.add(blob, c, x, y + (50 + k*15)*s, z, { s: [(44 - k*12)*s, 15*s, (44 - k*12)*s] }); lump(x, y+92*s, z, 8*s, hex('#e53935'), 1); },
    gumdrop(x, y, z, s) { props.add(blob, hex(pick(['#ff4f9a', '#5fd3ff', '#ffcf3f', '#a56bff', '#6fdc6b', '#ff8a3d'])), x, y+8*s, z, { s: [21*s, 28*s, 21*s] }); },
    asteroid(x, y, z, s) { const c = mixC(hex('#7a6a9a'), hex('#b09ac8'), rand()); lump(x, y, z, 40*s, c, 0.75); lump(x + 18*s, y + 12*s, z, 24*s, c); },
    star(x, y, z, s) { const c = hex(pick(['#ffe04a', '#ffb13d', '#fff6b0'])); props.add(new THREE.OctahedronGeometry(1), c, x, y, z, { s: [12*s, 28*s, 12*s] }); props.add(new THREE.OctahedronGeometry(1), c, x, y, z, { s: [28*s, 12*s, 12*s], ry: 0.4 }); },
    satellite(x, y, z, s, ry) { const o = local(x, y, z, ry); props.add(box, hex('#e6e9f2'), 0, 0, 0, { ...o, s: [34*s, 34*s, 34*s] }); for (const q of [-1, 1]) { props.add(box, hex('#2f7bff'), 0, 0, q*52*s, { ...o, s: [4*s, 30*s, 56*s] }); props.add(box, white, 0, 0, q*22*s, { ...o, s: [4*s, 4*s, 14*s] }); } props.add(cone, hex('#ffd23f'), 24*s, 0, 0, { ...o, s: [18*s, 16*s, 18*s], rz: Math.PI/2 }); },
    'ringed-planet'(x, y, z, s) { const c = hex(pick(['#ff9a5a', '#5fd3ff', '#ff7ad9', '#8be36b'])); props.add(new THREE.SphereGeometry(1, 20, 14), c, x, y, z, { s: [95*s, 95*s, 95*s] }); const ring = new THREE.RingGeometry(1.3, 1.8, 36); props.add(ring, mixC(c, white, 0.6), x, y, z, { s: [95*s, 95*s, 95*s], rx: -1.2, rz: 0.3 }); },
    'snowy-pine'(x, y, z, s) { props.add(tube, hex('#7a5230'), x, y+12*s, z, { s: [8*s, 28*s, 8*s] }); for (let k = 0; k < 3; k++) { const r = (46 - k*12)*s, h = y + (48 + k*34)*s; props.add(cone, hex(['#2f7d4f', '#358a58', '#3c9661'][k]), x, h, z, { s: [r, 54*s, r], ry: k }); props.add(cone, white, x, h + 13*s, z, { s: [r*0.62, 31*s, r*0.62], ry: k }); } },
    'snow-figure'(x, y, z, s, ry) { const o = local(x, y, z, ry); props.add(blob, white, 0, 16*s, 0, { ...o, s: [20*s, 19*s, 20*s] }); props.add(blob, white, 0, 41*s, 0, { ...o, s: [14*s, 13*s, 14*s] }); props.add(blob, white, 0, 59*s, 0, { ...o, s: [10*s, 10*s, 10*s] });
      props.add(cone, hex('#ff8a3d'), 14*s, 59*s, 0, { ...o, s: [2.6*s, 13*s, 2.6*s], rz: -Math.PI/2 }); props.add(tube, hex('#22262b'), 0, 68*s, 0, { ...o, s: [12*s, 2*s, 12*s] }); props.add(tube, hex('#22262b'), 0, 76*s, 0, { ...o, s: [8*s, 15*s, 8*s] }); props.add(tube, hex('#e53935'), 0, 50*s, 0, { ...o, s: [11*s, 4*s, 11*s] }); },
    'giant-bauble'(x, y, z, s) { props.add(blob, hex(pick(['#e53935', '#2e9e4f', '#ffc83d', '#3f7bff'])), x, y+27*s, z, { s: [29*s, 29*s, 29*s] }); props.add(tube, hex('#ffd76a'), x, y+57*s, z, { s: [7*s, 8*s, 7*s] }); },
    cabin(x, y, z, s, ry) { const o = local(x, y, z, ry), w = hex('#9a5f34'); for (let k = 0; k < 5; k++) props.add(box, k % 2 ? w : hex('#87522c'), 0, 7 + k*13, 0, { ...o, s: [92, 13, 112] }); props.add(box, hex('#ffd76a'), 47, 34, 30, { ...o, s: [2, 22, 22] }); props.add(box, hex('#ffd76a'), 47, 34, -34, { ...o, s: [2, 22, 22] }); props.add(box, hex('#c62828'), 47, 26, -2, { ...o, s: [2, 46, 24] });
      for (const q of [-1, 1]) props.add(box, white, q*28, 86, 0, { ...o, s: [78, 9, 132], rz: -q*0.72 }); props.add(box, hex('#8a8f98'), -20, 104, 34, { ...o, s: [16, 44, 16] }); },
    sleigh(x, y, z, s, ry) { const o = local(x, y, z, ry), r = hex('#d32f2f'), g = hex('#ffd76a'); props.add(box, r, 0, 26, 0, { ...o, s: [80, 22, 44] }); props.add(box, r, -36, 46, 0, { ...o, s: [10, 34, 44] }); props.add(box, r, 40, 38, 0, { ...o, s: [10, 20, 44], rz: -0.3 }); for (const q of [-1, 1]) { props.add(box, g, 2, 6, q*20, { ...o, s: [106, 4, 4] }); for (const e of [-24, 24]) props.add(box, g, e, 12, q*20, { ...o, s: [4, 14, 4] }); }
      [['#2e9e4f', -8, 0], ['#3f7bff', 14, 10], ['#ffc83d', 12, -12]].forEach(([c, a, b], k) => props.add(box, hex(c), a, 46 + k*3, b, { ...o, s: [20, 20, 20], ry: k })); },
  };
  build.house = (x, y, z, s, ry) => { const c = hex(pick(['#ffc48a', '#f7b0bd', '#fff0c9', '#a9d8e6', '#ffdf7e'])), o = local(x, y, z, ry); props.add(box, c, 0, 90*s, 0, { ...o, s: [84*s, 180*s, 104*s] }); for (let k = 0; k < 4; k++) props.add(box, hex('#6fb4d6'), 42*s, (50 + k*36)*s, 0, { ...o, s: [2, 18*s, 84*s] }); };
  for (const n of ['block', 'tower', 'townhouse', 'terminal', 'hangar']) build[n] = build.house;
  const road2 = new Batch(), movers = [], fans = []; // things that move by themselves, and where the crowds sit
  const UPWARD = new THREE.Vector3(0, 1, 0), lamps2 = []; // lanterns added after the other lights
  const blender = {}, half = {}, archFit = models.props['rock-arch'] ? 208 / archGap(models.props['rock-arch']) : 1; // blender: name -> where to put each copy
  if (!solid) for (const [n, m] of Object.entries(models.props)) { const b = new THREE.Box3().setFromObject(m); half[n] = (b.min.y + b.max.y)/2; } // so space pieces float around their middle
  const put = (name, x, y, z, s = 1, ry = 0) => {
    const file = models.props[name] ? name : name === 'palm' && models.props['palm-a'] ? (rand() < 0.5 && models.props['palm-b'] ? 'palm-b' : 'palm-a') : ['a', 'b', 'c', 'd', 'e', 'f'].map(k => `${name}-${k}`).filter(n => models.props[n]).sort(() => rand() - 0.5)[0] || null;
    if (name === 'grandstand') fans.push([x, y, z, ry]);
    if (file && name === 'rock-arch') { // widen it until both legs stand clear of the road, and stand them on the ground
      s *= Math.max(1, archFit); y = Math.min(...[-1, 1].map(q => landHeight(x - Math.sin(ry)*q*250*-1, z - Math.cos(ry)*q*250*-1))) - 6;
    }
    if (file) y -= (half[file] || 0)*s;
    if (file) (blender[file] = blender[file] || []).push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s)));
    else (build[name] || build[name.replace(/-[a-f]$/, '')] || build.bush)(x, y, z, s, ry); // no file and no simple version: a bush will do
  };
  const choose = list => { let r = rand()*list.reduce((t, e) => t + e[1], 0); return list.find(e => (r -= e[1]) <= 0)[0]; };
  const marks = theme.landmarks.map(([name, X, pz, side]) => { const round = side === undefined; if (round) side = pz; const px = mirror ? 1600 - X : X, off = mirror ? -side : side; // beside the road (facing it), or over it when off is 0. With only two numbers, the first is how far round the lap
    const i = round ? Math.round(X/100*N) % N : T.reduce((b, p, k) => Math.hypot(p.x - px*map.zoom, p.y - pz*map.zoom) < Math.hypot(T[b].x - px*map.zoom, T[b].y - pz*map.zoom) ? k : b, 0), e = at(i, off), y = off && solid ? landHeight(e[0], e[2]) - 2 : off ? e[1] + 60 : solid ? Math.min(e[1] - 10, landHeight(e[0], e[2]) + 20) : e[1];
    if (off && ALL.some(q => Math.hypot(q.x - e[0], q.y - e[2]) < q.wall + (name === 'grandstand' ? 85 : 60)) || round && y < SEA + 8) return e; // a second road goes here
    put(name, e[0], off ? y : e[1] - 8, e[2], 1, -(T[i].d + (off ? -Math.sign(off)*Math.PI/2 : 0))); return e; });
  if (!theme.flat) for (const i of inShed) if (i % 5 === 0) for (const o of [-440, -300, 300, 440]) marks.push(at(i, o));
  const nudge = (x, z, room) => { for (let k = 0; k < 40; k++) { const [d, p] = nearRoad(x, z); if (d > p.wall + room) break; x += (x - p.x)/(d || 1)*30; z += (z - p.y)/(d || 1)*30; } return [x, z]; };
  const facing = (x, z) => { const [, p] = nearRoad(x, z); return Math.atan2(-(p.y - z), p.x - x); };
  const loose = (name, material) => new THREE.Mesh(bake([{ from: models.props[name] }], white, material).geometry, material), shiny = new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#3a3a3a', shininess: 45 });
  const ROOM = { 'grand-hotel': 170, 'big-wheel': 190, carousel: 130, 'big-top': 160, 'helter-skelter': 100, yacht: 120, whale: 260 };
  for (const [name, key] of theme.spots || []) { // named places on the race track maps
    const [x, z] = nudge(...map.spots[key], ROOM[name] || 100), ry = facing(x, z), wet = name === 'yacht' || name === 'whale', y = wet ? SEA : landHeight(x, z) - 3; marks.push([x, y, z]);
    if (name === 'big-wheel' && models.props['big-wheel'] && models.props['wheel-cabin']) { const S0 = 1.5, turn = loose('big-wheel', shiny), cabins = Array.from({ length: 12 }, () => loose('wheel-cabin', shiny)), hub = y + 160*S0; put('big-wheel-stand', x, y, z, S0, ry); turn.position.set(x, hub, z); turn.scale.setScalar(S0); turn.rotation.order = 'YXZ'; turn.rotation.y = ry; cabins.forEach(c => { c.scale.setScalar(S0); c.rotation.y = ry; }); scene.add(turn, ...cabins);
      movers.push(t => { turn.rotation.x = t*0.25; cabins.forEach((c, k) => { const a = t*0.25 + k*Math.PI/6, r = 128*S0; c.position.set(x + Math.sin(ry)*Math.sin(a)*r, hub + Math.cos(a)*r - 12, z + Math.cos(ry)*Math.sin(a)*r); }); }); }
    else if (['carousel', 'whale', 'yacht'].includes(name) && models.props[name]) { const m = loose(name, shiny), big = name === 'whale' ? 1.9 : name === 'yacht' ? 1.6 : 1.3; m.scale.setScalar(big); m.position.set(x, y, z); m.rotation.order = 'YXZ'; m.rotation.y = ry + (name === 'yacht' ? 1.2 : 0); scene.add(m); movers.push(name === 'carousel' ? t => { m.rotation.y = t*0.6; } : t => { m.position.y = y + Math.sin(t*0.9 + x)*(name === 'whale' ? 16 : 3); m.rotation.x = Math.sin(t*0.7 + x)*0.05; }); }
    else put(name, x, y, z, name === 'grand-hotel' ? 1.25 : 1, ry);
  }
  if (theme.falls) { const P = map.paths[theme.falls], i = P.ramps[0].lip + 6, s = -P.side || 1; if (models.props.waterfall) { const e = on(P, i, s*330), m = loose('waterfall', shiny), y = landHeight(e[0], e[2]); m.position.set(e[0], y - 20, e[2]); m.scale.setScalar(1.35); m.rotation.y = facing(e[0], e[2]); scene.add(m); marks.push(e); } }
  for (const [k, key] of (theme.balloons || []).entries()) if (models.props['hot-air-balloon']) { const m = loose('hot-air-balloon', shiny), [x, z] = map.spots[key]; m.scale.setScalar(1.9); scene.add(m); movers.push(t => m.position.set(x + Math.sin(t*0.05 + k*2)*260, 420 + k*70 + Math.sin(t*0.4 + k)*30, z + Math.cos(t*0.04 + k)*260)); }
  for (const [k, key] of (theme.planes || []).entries()) if (models.props['little-plane']) { const m = loose('little-plane', shiny), [x, z] = map.spots[key]; m.scale.setScalar(1.5); m.rotation.order = 'YXZ'; scene.add(m); // flies in a circle, and does a loop now and then
    movers.push(t => { const u = t*0.42 + k*2.1, r = 620, a = u, up = Math.max(0, (t*0.25 + k*0.4) % 2 - 1)*Math.PI*2, L = 130; m.position.set(x + Math.cos(a)*r - Math.sin(a)*Math.sin(up)*L, 380 + k*60 + (1 - Math.cos(up))*L, z + Math.sin(a)*r + Math.cos(a)*Math.sin(up)*L); m.rotation.set(-0.35, -(a + Math.PI/2), up); }); }
  const textPlane = (text, w, h, font, fg, bg) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, w, h, h*0.3); g.fill(); }
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = h*0.12; g.strokeStyle = '#0009'; g.strokeText(text, w/2, h*0.53); g.fillStyle = fg; g.fillText(text, w/2, h*0.53); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; };
  // ---- The airport ----
  let onJet = null; const keepOff = []; // keepOff: areas where no trees grow, as [x, z, how far]
  if (theme.flat) {
    const z0 = map.zoom, pic = (X, Y) => [(mirror ? 1600 - X : X)*z0, Y*z0], find = (X, Y, path = map.paths[0]) => nearest(path, pic(X, Y)), head = (dx, dz) => Math.atan2(-dz, dx), G = -7, V = (x, y, z) => new THREE.Vector3(x, y, z), has = n => !!models.props[n];
    const inner = i => { const a = at(i, 100), b = at(i, -100), c = pic(780, 440); return Math.hypot(a[0] - c[0], a[2] - c[1]) < Math.hypot(b[0] - c[0], b[2] - c[1]) ? 1 : -1; }; // which side of the road is the middle of the airfield
    const by = (X, Z, ry, s) => (a, b, up = 0) => [X + (Math.cos(ry)*a + Math.sin(ry)*b)*s, G + up*s, Z + (-Math.sin(ry)*a + Math.cos(ry)*b)*s]; // a spot beside something: a is ahead of it and b to its right
    // Runway and taxiways
    const S = map.spots, [ax, az] = S.runwayA, [bx, bz] = S.runwayB, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax)/L, uz = (bz - az)/L, rw = (u, v, up = 0) => [ax + ux*u - uz*v, G + 1.5 + up, az + uz*u + ux*v], strips = new Batch(), tar = hex('#4b525c'), white = C(1, 1, 1), yellow = hex('#ffd23f');
    const patch = (u, v, a, b, c, up = 0) => strips.quad(rw(u, v, up), rw(u, b, up), rw(a, b, up), rw(a, v, up), c);
    patch(-160, -115, L + 160, 115, tar); for (const v of [-106, 100]) patch(-150, v, L + 150, v + 6, white, 0.8); for (let u = 330; u < L - 330; u += 150) patch(u, -4, u + 80, 4, white, 0.8); for (const e of [-120, L + 30]) for (let k = 0; k < 8; k++) patch(e, -92 + k*25, e + 90, -80 + k*25, white, 0.8); for (const e of [240, L - 300]) for (const v of [-60, 36]) patch(e, v, e + 60, v + 24, white, 0.8);
    const doorway = k => { const [x, z] = S[k], t = (x - ax)*ux + (z - az)*uz, v = -(x - ax)*uz + (z - az)*ux; return { x, z, u: t, v, side: Math.sign(v), ry: head(uz*Math.sign(v), -ux*Math.sign(v)) }; }, A = doorway('hangarA'), B = doorway('hangarB');
    for (const D of [A, B]) { patch(D.u - 70, Math.min(D.v, D.side*110), D.u + 70, Math.max(D.v, D.side*110), tar); patch(D.u - 3, Math.min(D.v, 0), D.u + 3, Math.max(D.v, 0), yellow, 0.8); put('hangar', D.x, G, D.z, 1.1, D.ry); for (const q of [-200, 0, 200]) marks.push([D.x + uz*D.side*-200 + ux*q, G, D.z + ux*D.side*200 + uz*q]); }
    scene.add(strips.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    for (let u = -400; u <= L + 400; u += 200) keepOff.push([ax + ux*u, az + uz*u, 420]); keepOff.push([...pic(780, 640), 1250], [...pic(480, 660), 800], [...pic(1050, 640), 700], [...S.tower, 330], [...S.fire, 330], [...S.fuel, 330], [...S.hangarA, 700], [...S.hangarB, 700], [...pic(1203, 652), 700]);
    // The terminal, with people looking out. The rooftop road runs along the top of it, so it stops where the road comes down
    for (let k = 0; k < 5; k++) { const i = find(598, 801) + Math.round((k - 2)*285/20), q = -inner(i), e = at(i, q*339); put('terminal', e[0], G, e[2], 0.95, head(Math.sin(T[mod(i)].d)*q, -Math.cos(T[mod(i)].d)*q)); }
    // Jets at the gates, nose towards the terminal, each with a crew loading bags
    const waving = [], lifts = []; // the suitcases need their own material: tinted copies would turn everything else that shares it black
    [420, 590, 760, 930].forEach((X, n) => { const i = find(X, 801), q = -inner(i), p = T[i], ry = head(-Math.sin(p.d)*q, Math.cos(p.d)*q), s = 1.3, c = at(i, -q*(p.wall + 26 + 262*s)), rel = by(c[0], c[2], ry, s), flip = mirror ? -1 : 1;
      put(['jet-a', 'jet-b', 'jet-c', 'jet-a'][n], c[0], G, c[2], s, ry); for (const a of [-240, -120, 0, 120, 240]) marks.push(rel(a, 0)); for (const b of [-230, 230]) marks.push(rel(-60, b));
      if (n < 3) { const j = i + 4, half = 27, floor = 142; for (const [o1, o2] of [[-(p.wall + 100), 292]]) { const mid = at(j, q*(o1 + o2)/2), len = o2 - o1; road2.add(box, hex('#f1f4f8'), mid[0], G + floor + 27, mid[2], { s: [half*2, 54, len], ry: -T[j].d }); road2.add(box, hex('#2f6fe0'), mid[0], G + floor + 3, mid[2], { s: [half*2 + 3, 8, len + 2], ry: -T[j].d }); road2.add(box, hex('#8fd0ee'), mid[0], G + floor + 34, mid[2], { s: [half*2 + 2, 20, len - 40], ry: -T[j].d }); }
        for (const o of [-(p.wall + 60), p.wall + 60]) { const e = at(j, q*o); road2.add(tube, hex('#8b96a4'), e[0], G + floor/2, e[2], { s: [9, floor, 9] }); } road2.add(box, hex('#ffd23f'), ...at(j, 0, floor - 14), { s: [half*2 + 6, 5, p.wall*2], ry: -T[j].d }); }
      const l = rel(118, 40 + 98/s*1.12), lr = ry + Math.PI/2; put('belt-loader', l[0], G, l[2], 1.12, lr); lifts.push([l, lr, n]); marks.push(l);
      const t = rel(20, 180); put('baggage-train', t[0], G, t[2], 1.1, ry + 2.7); const w = rel(150, 175); put('ramp-agent-b', w[0], G, w[2], 1.25, ry + 2); waving.push([...rel(250, -75), ry - 0.5 + Math.PI/2 + 1.2, n]); const f = rel(60, -190); put(n % 2 ? 'fuel-truck' : 'shuttle-bus', f[0], G, f[2], 1.1, ry + 0.4); });
    if (has('hazard-suitcase')) { const own = shiny.clone(), g = loose('hazard-suitcase', shiny).geometry, im = new THREE.InstancedMesh(g, own, lifts.length*3), m = new THREE.Matrix4(), turn = new THREE.Quaternion(), one = V(1.1, 1.1, 1.1), tint = ['#ffffff', '#8fc3ff', '#ffe08a', '#b6f0b0', '#ffb3d1'].map(hex); im.frustumCulled = false; scene.add(im); for (let k = 0; k < im.count; k++) im.setColorAt(k, tint[k*2 % 5]);
      movers.push(t => { lifts.forEach(([l, lr], n) => { const rel = by(l[0], l[2], lr, 1.12); for (let k = 0; k < 3; k++) { const f = (t*0.16 + k/3 + n*0.2) % 1, e = rel(-66 + 164*f, 0, 31 + 62*f); im.setMatrixAt(n*3 + k, m.compose(V(...e), turn.setFromAxisAngle(V(0, 1, 0), lr + Math.PI/2), one)); } }); im.instanceMatrix.needsUpdate = true; });
      const P1 = map.paths[1]; if (hall.length > 10) { const many = 44, h = new THREE.InstancedMesh(g, own, many); h.frustumCulled = false; scene.add(h); for (let k = 0; k < many; k++) h.setColorAt(k, tint[k*3 % 5]); // and on the belts in the baggage hall
        movers.push(t => { for (let k = 0; k < many; k++) { const s = k % 2 ? 1 : -1, u = ((k/many*hall.length + t*3.2*s) % hall.length + hall.length) % hall.length, a = Math.floor(u), i = hall[a], w = P1.track[i].wall + 53, e = on(P1, i, s*w, 31), f = on(P1, i + 1, s*w, 31), v = u - a; h.setMatrixAt(k, m.compose(V(e[0] + (f[0] - e[0])*v, e[1], e[2] + (f[2] - e[2])*v), turn.setFromAxisAngle(V(0, 1, 0), -P1.track[i].d), one)); } h.instanceMatrix.needsUpdate = true; }); } }
    // The jumbo parked right across the road, just before the hangar: the road goes between its wheels
    { const i = find(1203, 98), p = T[i], q = inner(i), s = 2.6, ry = head(-Math.sin(p.d)*q, Math.cos(p.d)*q), c = at(i, -q*103*s), rel = by(c[0], c[2], ry, s); put('jet-b', c[0], G, c[2], s, ry); for (const a of [-240, -120, 0, 230]) marks.push(rel(a, 0)); waving.push([...rel(246, -34), ry + 1.2, 5]); const f = rel(215, 60); put('fire-truck', f[0], G, f[2], 1.2, ry + 1); }
    // The cargo plane on its stand, with the road running in at the tail and out under the nose
    { const P = map.paths[3], c = on(P, cargoAt, 0); put('cargo-plane', c[0], c[1], c[2], 1, -P.track[cargoAt].d); for (const o of [-500, -300, 300, 500]) marks.push(on(P, cargoAt, o)); for (const [o, b, n] of [[-290, 200, 'container-stack'], [-120, 215, 'container-stack'], [330, 180, 'ramp-agent'], [-290, -200, 'container-stack'], [200, -210, 'fuel-truck']]) { const e = on(P, cargoAt + Math.round(o/20), b); put(n, e[0], G, e[2], n === 'ramp-agent' ? 1.3 : 1.1, -P.track[cargoAt].d + (n === 'ramp-agent' ? 0 : n === 'fuel-truck' ? 0.3 : Math.PI/2)); } }
    // Things in the drive-through hangar, along both walls
    { const inside = T.map((p, i) => p.shed ? i : -1).filter(i => i >= 0), n = inside.length, things = ['fuel-truck', 'ramp-agent', 'baggage-train', 'container-stack', 'fire-truck', 'ramp-agent-b', 'shuttle-bus', 'container-stack']; things.forEach((name, k) => { const i = inside[Math.floor((k + 0.5)*n/things.length)], q = k % 2 ? 1 : -1, person = name.startsWith('ramp'), e = at(i, q*(T[i].wall + (person ? 45 : 92))); put(name, e[0], G, e[2], person ? 1.3 : 1.05, person ? head(-(e[0] - T[i].x), -(e[2] - T[i].y)) : -T[i].d); });
      const e = at(inside[0], 0, 214), sign = new THREE.Mesh(new THREE.PlaneGeometry(250, 48), new THREE.MeshBasicMaterial({ map: textPlane('✈️ HANGAR 1', 640, 124, '900 78px system-ui', '#fff', '#2b3038'), transparent: true })); sign.position.set(e[0] - Math.cos(T[inside[0]].d)*16, e[1], e[2] - Math.sin(T[inside[0]].d)*16); sign.rotation.y = -T[inside[0]].d - Math.PI/2; scene.add(sign);
      if (has('little-plane')) for (const [k, f] of [0.3, 0.7].entries()) { const i = inside[Math.floor(f*n)], m = loose('little-plane', shiny), e = at(i, 0, 192); m.scale.setScalar(1.15); m.position.set(...e); m.rotation.y = -T[i].d + 0.5 - k; scene.add(m); } } // hanging from the roof
    // Tower, fire station, fuel, windsocks
    put('control-tower', S.tower[0], G, S.tower[1], 1.25, head(-uz, ux)); marks.push([S.tower[0], G, S.tower[1]]); for (const k of [-1, 0, 1]) { put('fire-truck', S.fire[0] + k*95, G, S.fire[1], 1.15, head(0, 1)); put('fuel-truck', S.fuel[0] + k*95, G, S.fuel[1], 1.15, head(0, 1)); } marks.push([S.fire[0], G, S.fire[1]], [S.fuel[0], G, S.fuel[1]]); for (const [u, v] of [[-60, 210], [L + 40, -210]]) { const e = rw(u, v); put('windsock', e[0], G, e[2], 1.5, 0.5); }
    // Marshallers waving their wands
    if (has('ramp-agent')) for (const [x, , z, ry, n] of waving) { const m = loose('ramp-agent', shiny); m.scale.setScalar(1.35); m.position.set(x, G, z); m.rotation.order = 'YXZ'; scene.add(m); movers.push(t => { m.rotation.set(0, ry, Math.sin(t*4 + n)*0.14); m.position.y = G + Math.abs(Math.sin(t*4 + n))*5; }); }
    // Bag trains and a bus driving round between the gates and the runway
    for (const [k, name] of ['baggage-train', 'shuttle-bus', 'baggage-train', 'fuel-truck'].entries()) if (has(name)) { const m = loose(name, shiny), [cx, cz] = pic(670, 535); m.scale.setScalar(1.1); scene.add(m); const spot = a => { const c = Math.cos(a), s = Math.sin(a), w = 900; return [cx + (Math.abs(c) > 0.5 ? Math.sign(c)*(w + (Math.abs(c) - 0.5)*110) : c*2*w), cz + Math.sign(s)*Math.min(1, Math.abs(s)*(Math.abs(c) > 0.5 ? 1.15 : 9))*78]; };
      movers.push(t => { const a = (t*0.13 + k*1.6) % (Math.PI*2), [x, z] = spot(a), [x2, z2] = spot(a + 0.02); m.position.set(x, G, z); m.rotation.y = head(x2 - x, z2 - z); }); }
    // One jet takes off and another lands, over and over, passing low over the road at both ends of the runway
    const CYCLE = 30, fly = (name, path) => { if (!has(name)) return; const m = loose(name, shiny); m.rotation.order = 'YXZ'; scene.add(m); let far = null; movers.push(t => { const u = t % CYCLE, a = path(u), b = path(u + 0.06); m.visible = !!a && !!b; if (!a || !b) return; m.position.set(a[0], G + a[1], a[2]); m.scale.setScalar(a[3]); const dx = b[0] - a[0], dz = b[2] - a[2], d = Math.hypot(dx, dz); if (d > 0.5) m.rotation.set(0, head(dx, dz), Math.atan2(b[1] - a[1], d)*1.1 + a[4]); if (far !== a[5]) { if (a[5] && onJet) onJet('jet'); far = a[5]; } }); };
    const curve = (list, f) => { const e = new THREE.CatmullRomCurve3(list.map(([u, v]) => V(...rw(u, v))), false, 'centripetal').getPointAt(Math.max(0, Math.min(1, f))); return [e.x, 0, e.z]; }, SMALL = 0.75, grow = d => SMALL + 0.65*smooth(0, 3200, d);
    const rollOut = [[A.u, A.v + A.side*230], [A.u, A.v + A.side*20], [A.u, A.side*150], [A.u + 90, A.side*30], [A.u + 260, 0], [A.u + 420, 0]], rollIn = [[B.u - 480, 0], [B.u - 260, 0], [B.u - 60, B.side*40], [B.u, B.side*190], [B.u, B.v - B.side*20], [B.u, B.v + B.side*230]];
    fly('jet-c', t => { if (t < 6) { const e = curve(rollOut, smooth(0, 6.6, t)*1.05); return [...e, SMALL, 0, false]; } const k = t - 6, d = A.u + 330 + 60*k + 75*k*k, up = Math.max(0, d - (L - 560)); if (d > L + 7000) return null; const e = rw(d, 0); return [e[0], up*0.115 + up*up*0.00001, e[2], grow(up), smooth(L - 900, L - 500, d)*0.05, d > L - 500]; });
    fly('jet-a', t => { t -= 9; if (t < 0) return null; const touch = 620, d0 = -6400, v = 800; let d = d0 + v*t, k = 0; const land = (touch - d0)/v; if (t > land) { k = t - land; const stop = B.u - 480 - touch, T0 = stop/((v + 130)/2); d = touch + v*Math.min(k, T0) - (v - 130)/T0/2*Math.min(k, T0)**2; if (k > T0) { const f = (k - T0)/6; return f > 1 ? null : [...curve(rollIn, f), SMALL, 0, false]; } } const up = Math.max(0, touch - d), e = rw(d, 0); return [e[0], up*0.12, e[2], grow(up*0.8), up > 0 ? 0.09 : Math.max(0, 0.05 - k*0.05), t > 3.6 && t < land + 0.5]; });
  }
  // ---- Barriers at forks where one way is shut at a time ----
  const barriers = [];
  for (const P of map.paths.filter(q => q.gate)) { const M0 = map.paths[0], side = P.side, zone = P.zone[0], set = shutPath => { // striped posts that rise out of the ground along the edge of whichever road is open
      const open = shutPath ? M0 : P, other = shutPath ? P : M0, s = shutPath ? side : -side, group = new THREE.Group(), b = new Batch(); for (let i = P.a + 6; i <= P.a + zone + 16; i += 2) { const p = open.track[(i + open.N) % open.N], e = on(open, i, s*(p.wall + 14)); if (!other.track.slice(P.a, P.a + zone + 30).some(q => Math.hypot(q.x - e[0], q.y - e[2]) < q.wall - 4)) continue; b.add(box, hex((i - P.a) % 4 ? '#e53935' : '#ffffff'), e[0], e[1] + 14, e[2], { s: [41, 34, 9], ry: -p.d }); b.add(box, hex('#2b3038'), e[0], e[1] + 1, e[2], { s: [41, 8, 16], ry: -p.d }); } if (b.pos.length) group.add(b.mesh(flat)); scene.add(group); return group; };
    const rows = [set(1), set(0)], board = (words, colour) => new THREE.MeshBasicMaterial({ map: textPlane(words, 640, 130, '900 66px system-ui', '#fff', colour), transparent: true, side: THREE.DoubleSide, fog: false });
    const i = P.a - 4, p = M0.track[(i + M0.N) % M0.N], w = p.wall + 24, frame = new Batch(); for (const s of [-1, 1]) frame.add(box, hex('#59626e'), ...on(M0, i, s*w, 100), { s: [14, 216, 14], ry: -p.d }); frame.add(box, hex('#59626e'), ...on(M0, i, 0, 206), { s: [16, 14, w*2 + 14], ry: -p.d }); scene.add(frame.mesh(flat));
    const names = { side: P.icon + ' ' + P.name, main: P.gate.main || '🛣️ Flyover' }, panel = (key, s) => { const go = board('✅ ' + names[key], '#1f9d4d'), stop = board('⛔ ' + names[key], '#c62828'), soon = board('⚠️ ' + names[key], '#e08a00'), m = new THREE.Mesh(new THREE.PlaneGeometry(188, 40), go), e = on(M0, i, s*98, 176); m.position.set(e[0] - Math.cos(p.d)*10, e[1], e[2] - Math.sin(p.d)*10); m.rotation.y = -p.d - Math.PI/2; scene.add(m); return { m, go, stop, soon }; };
    const boards = { side: panel('side', side), main: panel('main', -side) }; barriers.push({ id: P.id, rows, boards, up: [0, 0] }); marks.push(on(M0, i, w), on(M0, i, -w));
  }
  function moveBarriers(gates, dt, clock) { for (const b of barriers) { const g = (gates || []).find(q => q[0] === b.id); if (!g) continue; const [, shut, , warn] = g, flash = warn && Math.floor(clock*4) % 2; b.rows.forEach((row, k) => { const want = (k === 0) === (shut !== 0) ? 1 : 0; b.up[k] += (want - b.up[k])*Math.min(1, dt*6); row.position.y = (b.up[k] - 1)*40; row.visible = b.up[k] > 0.03; });
    for (const [key, closed] of [['side', shut !== 0], ['main', shut === 0]]) { const q = b.boards[key]; q.m.material = flash ? q.soon : closed ? q.stop : q.go; } } }
  // ---- The drawbridge: two halves that rise while its road is shut. It only goes up once everyone who was let through has crossed ----
  for (const P of map.paths.filter(q => q.lift)) { const { from, len } = P.lift, half = P.track[from].half + 13, ends = [on(P, from, 0), on(P, from + len, 0)], mid = on(P, from + len/2, 0), leaves = ends.map((e, k) => {
      const f = new THREE.Vector3(mid[0] - e[0], mid[1] - e[1], mid[2] - e[2]), L = f.length(), b = new Batch(), n = 7; f.normalize(); const side = new THREE.Vector3(-f.z, 0, f.x).normalize(), up = new THREE.Vector3().crossVectors(side, f);
      for (let j = 0; j < n; j++) b.add(box, col.plank[j % 2], (j + 0.5)*L/n, -4, 0, { s: [L/n + 0.4, 8, half*2] }); for (const s of [-1, 1]) { b.add(box, hex('#e53935'), L/2, 18, s*half, { s: [L, 6, 6] }); for (let j = 0; j < 4; j++) b.add(box, hex('#ffffff'), 8 + j*(L - 16)/3, 8, s*half, { s: [6, 26, 6] }); b.add(box, wood[1], L/2, -12, s*half*0.6, { s: [L, 10, 14] }); } b.add(box, hex('#ffd23f'), L - 5, 0.6, 0, { s: [9, 2, half*2] });
      const base = new THREE.Group(), leaf = new THREE.Group(); base.matrixAutoUpdate = false; base.matrix.makeBasis(f, up, side).setPosition(...e); leaf.add(b.mesh(flat)); base.add(leaf); scene.add(base); base.updateMatrixWorld(true);
      for (const s of [-1, 1]) { const o = on(P, from + (k ? len : 0), s*(half + 16)); props.add(box, wood[1], o[0], o[1] + 50, o[2], { s: [22, 190, 22], ry: -P.track[from].d }); props.add(cone, hex('#e53935'), o[0], o[1] + 162, o[2], { s: [24, 36, 24] }); lamps2.push([o[0], o[1] + 128, o[2]]); }
      { const o = on(P, from + (k ? len : 0), 0, 134); props.add(box, wood[0], ...o, { s: [14, 16, half*2 + 40], ry: -P.track[from].d }); }
      return leaf; });
    let angle = 0; movers.push((t, S, dt) => { const g = (S.gates || []).find(q => q[0] === P.id); if (!g) return; const [, shut, left, warn] = g, up = shut === P.id && !warn && left < P.gate.every - 2.5 && !S.players.some(p => p.path === P.id && p.idx > P.a && p.idx < from + len + 5), go = (up ? 1.05 : 0) - angle; angle += Math.sign(go)*Math.min(Math.abs(go), dt*(up ? 0.9 : 1.8)); leaves.forEach(l => { l.rotation.z = angle; }); }); }
  // ---- The toy train. While the main road is shut it puffs across, from one snowy tunnel to the other, once the road is clear ----
  if (map.rail != null) { const i0 = map.rail, P = map.paths.find(q => q.gate), p = T[i0], ry = -p.d, w = p.wall, spot = (off, up = 0, along = 0) => { const e = at(i0, off, up); return [e[0] + Math.cos(p.d)*along, e[1], e[2] + Math.sin(p.d)*along]; }, edge = w + 32, tracks = new Batch(), snow1 = hex('#ffffff'), steel = hex('#6d7887'), brick = hex('#b5532c'), post = hex('#f4f8fd');
    for (let o = -edge; o <= edge; o += 24) tracks.add(box, hex('#7a5230'), ...spot(o, 0.6), { s: [62, 2.4, 11], ry }); for (const q of [-19, 19]) tracks.add(box, steel, ...spot(0, 2.4, q), { s: [4.5, 3, edge*2], ry });
    for (const s of [-1, 1]) { const c = spot(s*(edge + 58), -14); tracks.add(blob, snow1, ...c, { s: [118, 142, 60], ry }); tracks.add(blob, hex('#e2edf8'), ...spot(s*(edge + 62), -20, 92), { s: [70, 84, 50], ry }); tracks.add(blob, hex('#e2edf8'), ...spot(s*(edge + 62), -20, -92), { s: [64, 72, 48], ry });
      tracks.add(box, hex('#23283a'), ...spot(s*(edge - 1), 32), { s: [66, 70, 5], ry }); for (let k = 0; k <= 8; k++) { const a = k*Math.PI/8; tracks.add(box, k % 2 ? brick : hex('#d9824a'), ...spot(s*(edge - 4), 54 + Math.sin(a)*33, Math.cos(a)*42), { s: [18, 18, 14], ry }); } for (const q of [-42, 42]) for (let k = 0; k < 3; k++) tracks.add(box, k % 2 ? brick : hex('#d9824a'), ...spot(s*(edge - 4), 8 + k*18, q), { s: [18, 18, 14], ry }); tracks.add(blob, hex('#23283a'), ...spot(s*(edge + 2), 60), { s: [34, 27, 5], ry });
      for (const o of [60, 110]) marks.push(spot(s*(edge + o))); marks.push(spot(s*(w + 20), 0, -60), spot(s*(w + 20), 0, 60)); }
    const red = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: '#5a1512', fog: false })); for (const [s, along] of [[1, -58], [-1, -58]]) { const o = s*(w + 22); tracks.add(box, post, ...spot(o, 40, along), { s: [7, 92, 7], ry }); for (const q of [-0.7, 0.7]) tracks.add(box, q > 0 ? hex('#e53935') : post, ...spot(o, 92, along - 3), { s: [4, 11, 62], ry, rx: q }); tracks.add(box, hex('#23283a'), ...spot(o, 60, along - 2), { s: [6, 18, 50], ry }); [-14, 14].forEach((q, k) => { const l = new THREE.Mesh(ball, red[k]); l.scale.setScalar(8); l.position.set(...spot(o + q, 60, along - 7)); scene.add(l); }); } // crossing signs with flashing lights
    scene.add(...tracks.spread(flat));
    const car = k => { const b = new Batch(), wheel = (x, r2) => { for (const q of [-1, 1]) b.add(tube, hex('#2b3038'), x, r2 + 3, q*20, { s: [r2, 5, r2], rx: Math.PI/2 }); }; // forwards is along x
      if (!k) { b.add(tube, hex('#e53935'), 12, 34, 0, { s: [17, 50, 17], rz: Math.PI/2 }); b.add(tube, hex('#ffd23f'), 38, 34, 0, { s: [18, 5, 18], rz: Math.PI/2 }); b.add(box, hex('#c62828'), -22, 42, 0, { s: [28, 48, 40] }); b.add(box, hex('#2e9e4f'), -22, 69, 0, { s: [36, 7, 48] }); b.add(box, hex('#bfe3f5'), -22, 50, 0, { s: [18, 16, 41] }); b.add(box, hex('#2b3038'), 2, 14, 0, { s: [74, 8, 34] }); b.add(tube, hex('#2b3038'), 26, 60, 0, { s: [6, 22, 6] }); b.add(cone, hex('#ffd23f'), 26, 74, 0, { s: [12, 14, 12], rx: Math.PI }); b.add(ball, hex('#ffd23f'), 8, 53, 0, { s: [7, 7, 7] }); b.add(cone, hex('#2b3038'), 44, 12, 0, { s: [14, 16, 18], rz: -Math.PI/2 }); wheel(24, 9); wheel(4, 9); wheel(-22, 12); }
      else { const c = ['#2e9e4f', '#3f7bff', '#ffc83d', '#e53935'][k - 1]; b.add(box, hex('#2b3038'), 0, 14, 0, { s: [72, 6, 32] }); b.add(box, hex(c), 0, 28, 0, { s: [66, 24, 42] }); b.add(box, hex('#ffffff'), 0, 40, 0, { s: [69, 5, 45] }); [['#ff4f9a', -18, 6], ['#5fd3ff', 4, -8], ['#8be36b', 20, 8]].forEach(([g, x, z], j) => { b.add(box, hex(g), x, 50 + j*2, z, { s: [20, 20, 20], ry: j + k }); b.add(box, hex('#ffffff'), x, 50 + j*2, z, { s: [21, 21, 4], ry: j + k }); }); wheel(-22, 8); wheel(22, 8); }
      const m = b.mesh(flat); m.visible = false; scene.add(m); return m; }, cars = [0, 1, 2, 3, 4].map(car), GAP = 80, HIDE = edge + 48; let u = null, way = 1, done = true;
    const puffs = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(blob, new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 })); m.visible = false; scene.add(m); return m; });
    movers.push((t, S, dt) => { const g = (S.gates || []).find(q => q[0] === P.id), shut = g && g[1] === 0, blink = Math.floor(t*3) % 2; red.forEach((m, k) => m.color.set((shut || u !== null) && blink === k ? '#ff2a1c' : '#5a1512')); if (!shut) done = false;
      if (shut && !done && u === null && g[2] < P.gate.every - 2.5 && g[2] > 4.6 && !S.players.some(q => !q.path && q.idx > P.a - 4 && q.idx < i0 + 8)) { u = -HIDE; way = -way; done = true; if (onJet) onJet('train'); }
      if (u !== null) { u += dt*235; if (u > HIDE + 4*GAP) u = null; }
      cars.forEach((m, k) => { const o = u === null ? null : u - k*GAP; m.visible = o !== null && Math.abs(o) < HIDE; if (!m.visible) return; m.position.set(...spot(way*o, 3 + Math.abs(Math.sin(t*14 + k))*1.2)); m.rotation.y = ry - way*Math.PI/2; });
      puffs.forEach((m, k) => { const f = (t*0.9 + k/5) % 1, o = u === null ? null : u + 26 - f*150; m.visible = o !== null && Math.abs(o) < edge - 10 && u - 4*GAP < HIDE; if (m.visible) { m.position.set(...spot(way*o, 84 + f*60)); m.scale.setScalar(8 + f*20); m.material.opacity = 0.8*(1 - f); } }); }); }
  if (lamps2.length) { const b = new Batch(); for (const e of lamps2) b.add(ball, hex('#ffd76a'), ...e, { s: [9, 13, 9] }); scene.add(b.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))); }
  // ---- Things overhead. Each map lists its own in THEMES under "sky3d" ----
  const above = (X, Y) => [(mirror ? 1600 - X : X)*map.zoom, Y*map.zoom], sky3d = theme.sky3d || {};
  for (const { at: [X, Y], n, high, round, colour, tip, size = 1, speed = 0.22 } of sky3d.birds || []) { // a few birds circling, flapping now and then
    const [x, z] = above(X, Y), ground = ALL.reduce((h, q) => Math.hypot(q.x - x, q.y - z) < q.wall + round*1.25 ? Math.max(h, q.h) : h, nearRoad(x, z)[1].h), b = new Batch(), w = new Batch(), c = hex(colour), d = hex(tip); b.add(blob, c, 0, 0, 0, { s: [17, 6, 6] }); b.add(ball, c, 16, 3, 0, { s: [6, 5, 5] }); b.add(cone, hex('#ffb13d'), 24, 2, 0, { s: [2, 8, 2], rz: -Math.PI/2 }); b.tri([-14, 1, 0], [-27, 1, -8], [-27, 1, 8], c);
    w.quad([9, 0, 0], [-8, 0, 0], [-7, 2, 24], [7, 2, 24], c); w.quad([7, 2, 24], [-7, 2, 24], [-13, 0, 46], [-7, 0, 46], d);
    const both = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), body = new THREE.InstancedMesh(b.mesh(both).geometry, both, n), wings = new THREE.InstancedMesh(w.mesh(both).geometry, both, n*2), q = new THREE.Quaternion(), f = new THREE.Quaternion(), m = new THREE.Matrix4(), v = new THREE.Vector3(), one = new THREE.Vector3(size, size, size), Y1 = new THREE.Vector3(0, 1, 0), X1 = new THREE.Vector3(1, 0, 0);
    for (const e of [body, wings]) { e.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, ground + high, z), round*1.4 + 80); scene.add(e); }
    movers.push(t => { for (let k = 0; k < n; k++) { const a = (k % 2 ? 1 : -1)*(t*speed*(1 + k % 3*0.16)) + k*2.4, turn = k % 2 ? 1 : -1, R = round*(0.6 + (k*37 % 10)/14), glide = Math.sin(t*0.7 + k*1.9), beat = 0.12 + Math.max(0, glide)*Math.sin(t*9 + k)*0.6; v.set(x + Math.cos(a)*R, ground + high + Math.sin(t*0.5 + k*2)*28 + k % 4*20, z + Math.sin(a)*R); q.setFromAxisAngle(Y1, -(a + turn*Math.PI/2)); body.setMatrixAt(k, m.compose(v, q, one)); for (const s of [0, 1]) wings.setMatrixAt(k*2 + s, m.compose(v, f.setFromAxisAngle(X1, s ? beat + Math.PI : -beat).premultiply(q), one)); } body.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true; }); }
  if (sky3d.banner && models.props['little-plane']) { const { words, at: [X, Y], round, high, colour } = sky3d.banner, [x, z] = above(X, Y), plane = loose('little-plane', shiny), group = new THREE.Group(), tex = textPlane(words, 1024, 150, '900 98px system-ui', '#ffffff', colour); // a little plane pulling a banner round the island
    plane.scale.setScalar(1.7); group.add(plane); for (const s of [0, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(520, 76), new THREE.MeshBasicMaterial({ map: tex, transparent: true })); m.position.set(-420, 0, 0); m.rotation.y = s*Math.PI; group.add(m); } const rope = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: '#f4f4f4' })); rope.scale.set(120, 1.6, 1.6); rope.position.set(-105, 0, 0); group.add(rope); scene.add(group);
    movers.push(t => { const a = t*0.15; group.position.set(x + Math.cos(a)*round[0], high + Math.sin(t*0.6)*14, z + Math.sin(a)*round[1]); group.rotation.y = Math.atan2(-Math.cos(a)*round[1], -Math.sin(a)*round[0]); }); }
  if (sky3d.sleigh && models.props.sleigh) { const { at: [X, Y], round, high } = sky3d.sleigh, [x, z] = above(X, Y), m = loose('sleigh', shiny), N1 = 14, stars = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: '#ffe27a', fog: false }), N1), m4 = new THREE.Matrix4(), spot = a => [x + Math.cos(a)*round[0], high + Math.sin(a*3)*60, z + Math.sin(a)*round[1]]; // a flying sleigh with a trail of stars
    m.scale.setScalar(1.9); stars.frustumCulled = false; scene.add(m, stars); movers.push(t => { const a = t*0.2, e = spot(a), f = spot(a + 0.02); m.position.set(...e); m.rotation.order = 'YZX'; m.rotation.set(0, Math.atan2(-(f[2] - e[2]), f[0] - e[0]), Math.atan2(f[1] - e[1], Math.hypot(f[0] - e[0], f[2] - e[2]))); for (let k = 0; k < N1; k++) { const g = spot(a - 0.05 - k*0.017), s = (1 - k/N1)*9*(0.7 + 0.3*Math.sin(t*9 + k*2)); m4.makeScale(s, s, s).setPosition(g[0], g[1] + 10 + Math.sin(k*5)*12, g[2]); stars.setMatrixAt(k, m4); } stars.instanceMatrix.needsUpdate = true; }); }
  if (sky3d.ufos && models.props['hazard-ufo']) for (let k = 0; k < sky3d.ufos.n; k++) { const { at: [X, Y], round, high } = sky3d.ufos, [x, z] = above(X, Y), m = loose('hazard-ufo', shiny); m.scale.setScalar(2.4); m.rotation.order = 'YXZ'; scene.add(m); // friendly UFOs flying in a line
    movers.push(t => { const a = t*0.24 - k*0.16; m.position.set(x + Math.cos(a)*round[0], high + Math.sin(t*1.3 + k)*24, z + Math.sin(a*2)*round[1]); m.rotation.set(Math.cos(t*1.3 + k)*0.16, t*1.2 + k, 0.1); }); }
  for (const [a0, b0] of sky3d.cables || []) if (models.props['wheel-cabin']) { // a cable car: a pylon at each end, two wires and cabins going both ways
    const ends = [a0, b0].map(([pct, off]) => { const e = at(Math.round(pct/100*N), mirror ? -off : off); return [e[0], e[2]]; }), dx = ends[1][0] - ends[0][0], dz = ends[1][1] - ends[0][1], L = Math.hypot(dx, dz), ux = dx/L, uz = dz/L, ry = Math.atan2(-uz, ux); let need = 0; for (let k = 0; k <= 40; k++) { const x = ends[0][0] + dx*k/40, z = ends[0][1] + dz*k/40, hill = landHeight(x, z) + 210; need = Math.max(need, hill, ...ALL.filter(q => Math.hypot(q.x - x, q.y - z) < q.wall + 60).map(q => q.h + 250)); }
    const steel = hex('#7d8794'), tall = need + 40; for (const [x, z] of ends) { const g = landHeight(x, z) - 10; road2.add(tube, steel, x, (g + tall)/2, z, { s: [15, tall - g, 15] }); road2.add(box, hex('#e53935'), x, tall, z, { s: [30, 20, 130], ry }); road2.add(box, hex('#f4efe4'), x, g + 45, z, { s: [130, 90, 110], ry }); road2.add(box, hex('#e53935'), x, g + 96, z, { s: [150, 14, 130], ry }); marks.push([x, g, z]); }
    for (const s of [-1, 1]) road2.add(box, hex('#3a4150'), ends[0][0] + dx/2 - uz*s*48, tall + 6, ends[0][1] + dz/2 + ux*s*48, { s: [L, 3, 3], ry });
    const n = Math.max(4, Math.round(L/420)), g = loose('wheel-cabin', shiny).geometry, own = shiny.clone(), im = new THREE.InstancedMesh(g, own, n*2), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1.5, 1.5, 1.5), v = new THREE.Vector3(); g.computeBoundingBox(); const hang = g.boundingBox.max.y*1.5; ['#ffffff', '#ffd2d2', '#cfe4ff', '#fff0b8'].map(hex).forEach((c, k, l) => { for (let j = k; j < n*2; j += l.length) im.setColorAt(j, c); }); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(ends[0][0] + dx/2, tall, ends[0][1] + dz/2), L/2 + 120); im.frustumCulled = true; scene.add(im);
    movers.push(t => { for (let k = 0; k < n*2; k++) { const s = k % 2 ? 1 : -1, f = ((Math.floor(k/2)/n + t*62/L*s) % 1 + 1) % 1; q.setFromAxisAngle(UPWARD, ry + Math.sin(t*0.9 + k)*0.05); im.setMatrixAt(k, m4.compose(v.set(ends[0][0] + dx*f - uz*s*48, tall + 6 - hang, ends[0][1] + dz*f + ux*s*48), q, one)); } im.instanceMatrix.needsUpdate = true; }); }
  // ---- A sign where each second road leaves. It looks for a spot that is clear of every road, near the fork and easy to see on the way there ----
  for (const p of map.paths.slice(1).filter(q => !q.gate)) { // forks with barriers have their own signs
    const see = T[mod(p.a - 24)], fork = T[mod(p.a)], ux = Math.cos(fork.d), uz = Math.sin(fork.d), right = p.side > 0, words = `${p.icon} ${p.name}`; let best = null;
    const near = ALL.filter(q => Math.hypot(q.x - fork.x, q.y - fork.y) < 1500);
    for (const size of [1, 0.8]) for (let on1 = -120; on1 <= 780; on1 += 20) for (let off = -520; off <= 520; off += 20) {
      const x = fork.x + ux*on1 - uz*off, z = fork.y + uz*on1 + ux*off, look = Math.atan2(z - see.y, x - see.x), turn = Math.abs(Math.atan2(Math.sin(look - fork.d), Math.cos(look - fork.d))), away = Math.hypot(x - see.x, z - see.y);
      const cost = turn*700 + Math.abs(away - 620)*0.35 + (1 - size)*350 + (off*p.side < 0 ? 160 : 0); if (turn > 0.75 || best && cost >= best.cost) continue;
      const g = solid ? landHeight(x, z) : fork.h - 20; if (g > fork.h + 90) continue;
      let clear = true; for (let k = -4; k <= 4 && clear; k++) { const w = k/4*(136*size), sx = x - Math.sin(look)*w, sz = z + Math.cos(look)*w; clear = !near.some(q => Math.abs(q.h - fork.h) < 260 && Math.hypot(q.x - sx, q.y - sz) < q.wall + 16); }
      if (clear && !marks.some(e => Math.hypot(e[0] - x, e[2] - z) < 190)) best = { x, z, g, look, size, cost };
    }
    if (!best) continue; const { x, z, g, look, size } = best, y = Math.max(g, fork.h - 6), d = look; marks.push([x, y, z]); for (const f of [0.6, 0.8]) marks.push([see.x + (x - see.x)*f, y, see.y + (z - see.y)*f]); // and keep scenery out of the way
    const board = new THREE.Mesh(new THREE.PlaneGeometry(248, 62), new THREE.MeshBasicMaterial({ map: textPlane(right ? words + '  ➜' : '⬅  ' + words, 704, 176, '900 72px system-ui', '#fff', right ? '#1565c0' : '#6a1b9a'), transparent: true, side: THREE.DoubleSide }));
    board.name = 'sign'; board.scale.setScalar(size); board.position.set(x, y + 122, z); board.rotation.y = -d - Math.PI/2; scene.add(board);
    const post = new Batch(), low = Math.min(g - 12, y - 30), top = y + 140; for (const s of [-84*size, 84*size]) post.add(box, wood[0], x - Math.sin(d)*s + Math.cos(d)*4, (low + top)/2, z + Math.cos(d)*s + Math.sin(d)*4, { s: [8, top - low, 8], ry: -d }); scene.add(post.mesh(flat));
  }
  // ---- City streets: buildings shoulder to shoulder on both sides of the road, taller ones behind, then towers ----
  const taken = [], corners = (x, z, ry, hw, hd) => [[hd, hw], [hd, -hw], [-hd, -hw], [-hd, hw]].map(([a, b]) => [x + Math.cos(ry)*a + Math.sin(ry)*b, z - Math.sin(ry)*a + Math.cos(ry)*b]); // hd: half the depth (front to back), hw: half the width
  const apart = (A, B) => [A, B].some(P => P.some((p, i) => { const q = P[(i + 1) % 4], nx = q[1] - p[1], nz = p[0] - q[0], span = R => { const v = R.map(c => c[0]*nx + c[1]*nz); return [Math.min(...v), Math.max(...v)]; }, a = span(A), b = span(B); return a[1] <= b[0] || b[1] <= a[0]; }));
  const awayFrom = (px, pz, x, z, ry, hw, hd) => { const dx = px - x, dz = pz - z, a = Math.abs(Math.cos(ry)*dx - Math.sin(ry)*dz) - hd, b = Math.abs(Math.sin(ry)*dx + Math.cos(ry)*dz) - hw; return Math.hypot(Math.max(0, a), Math.max(0, b)); }; // how far a point is from a building's walls
  function raise(name, x, z, ry, hw, hd, s = 1, gap = 14, keep = 95) { // puts up a building if there is room for it
    const box4 = corners(x, z, ry, hw, hd), big = hw + hd; if (taken.some(t => Math.hypot(t.x - x, t.z - z) < t.big + big && !apart(t.box4, box4))) return false;
    if (ALL.some(q => Math.abs(q.x - x) < big + 260 && Math.abs(q.y - z) < big + 260 && awayFrom(q.x, q.y, x, z, ry, hw, hd) < q.wall + gap) || marks.some(e => awayFrom(e[0], e[2], x, z, ry, hw, hd) < keep)) return false;
    const y = landHeight(x + Math.cos(ry)*hd, z - Math.sin(ry)*hd), low = Math.min(...box4.map(c => landHeight(...c))); if (low < SEA + 12 || y - low > 170 || y > 420 || box4.some(c => inWater(...c) > -25)) return false;
    if (y - low > 6) props.add(box, hex('#b9ae9f'), x, (low + y)/2 - 6, z, { s: [hd*2, y - low + 12, hw*2], ry }); // walls down to the ground on a slope
    put(name, x, y - 2, z, s, ry); taken.push({ x, z, big, box4 }); return true;
  }
  if (theme.streets) {
    const SIZE = { 'block-a': [112, 84], 'block-b': [98, 80], 'block-c': [126, 86], 'block-d': [90, 80], 'block-e': [108, 84], 'block-f': [120, 86], 'tower-a': [104, 96], 'tower-b': [92, 92], 'tower-c': [118, 90] }, low = Object.keys(SIZE).slice(0, 6), high = Object.keys(SIZE).slice(6); let last = '';
    for (const [back, tall, step] of [[24, 0, 1], [178, 0.35, 2], [335, 0.75, 4]]) for (const side of [-1, 1]) for (let i = 0; i < N;) {
      const p = T[i]; if (p.tunnel || p.bridge) { i += 3; continue; }
      let name = pick(rand() < tall ? high : low); if (name === last) name = pick(low); const s = back > 100 ? 1 + rand()*0.25 : 1, [w, d] = SIZE[name].map(v => v*s), c = i + Math.round(w/40), e = at(c, side*(T[mod(c)].wall + back + 13 + d/2)), ry = -(T[mod(c)].d - side*Math.PI/2);
      if (raise(name, e[0], e[2], ry, w/2 + 4, d/2 + 9, s)) { last = name; i += Math.ceil((w + 8)/20) + (rand() < 0.07 ? 4 : 0); } else i += step;
    }
    for (let i = 8; i < N; i += 13) { const side = i % 2 ? 1 : -1, e = at(i, side*(T[i].wall + 20)); if (T[i].tunnel || T[i].bridge || ALL.some(q => Math.hypot(q.x - e[0], q.y - e[2]) < q.wall + 14) || marks.some(m => Math.hypot(m[0] - e[0], m[2] - e[2]) < 70) || inWater(e[0], e[2]) > -10) continue; put('street-lamp', e[0], landHeight(e[0], e[2]) - 2, e[2], 1.15, -T[i].d); }
  }
  for (let k = 0; k < (theme.boats || 0); k++) { const x = rand()*W, z = H*0.2 + rand()*H*1.1; if (inWater(x, z) < 160) continue; const [d, p] = nearRoad(x, z); if (d < p.wall + 170 || marks.some(e => Math.hypot(e[0] - x, e[2] - z) < 260)) continue; marks.push([x, SEA, z]); put(k % 3 ? 'sailboat' : 'yacht', x, SEA - (models.props.sailboat || k % 3 === 0 ? 0 : 8), z, k % 3 ? 1 : 1.4, rand()*6); }
  if (swim.length) for (const [n, name] of ['fish-a', 'fish-b', 'fish-c'].entries()) if (models.props[name]) { const mine = swim.filter((_, k) => k % 3 === n), im = new THREE.InstancedMesh(bake([{ from: models.props[name] }], white, shiny).geometry, new THREE.MeshBasicMaterial({ vertexColors: true, color: night ? '#9ab' : '#fff' }), mine.length), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), yUp = new THREE.Vector3(0, 1, 0), big = new THREE.Vector3(1.3, 1.3, 1.3), v = new THREE.Vector3(), length = T.filter(p => p.tunnel).length - 8, first = T.findIndex(p => p.tunnel) + 4; { const wet = T.filter(p => p.tunnel), ball = new THREE.Box3().setFromPoints(wet.map(p => new THREE.Vector3(p.x, p.h + 60, p.y))).getBoundingSphere(new THREE.Sphere()); ball.radius += 350; im.geometry.boundingSphere = ball; } im.frustumCulled = true; scene.add(im); // only drawn when the tunnel is in view
   
    movers.push(t => { mine.forEach(([i, s, up, f, off], k) => { const go = (i - first + f*9 + t*(1.5 + f*3)*(k % 2 ? 1 : -1)) % length, u = first + (go + length) % length, a = Math.floor(u), e = at(a, s*off, up + Math.sin(t*1.6 + f*20)*9), g = at(a + 1, s*off, up); im.setMatrixAt(k, m4.compose(v.set(e[0] + (g[0] - e[0])*(u - a), e[1], e[2] + (g[2] - e[2])*(u - a)), qt.setFromAxisAngle(yUp, -T[mod(a)].d + (k % 2 ? 0 : Math.PI)), big)); }); im.instanceMatrix.needsUpdate = true; }); }
  const roomy = { block: 90, tower: 90, 'big-top': 170, carousel: 120, 'helter-skelter': 90, townhouse: 80, 'log-cabin': 90, 'oak-tree': 30, 'pine-tree': 20, 'log-pile': 40, tent: 40, mesa: 210, cabin: 130, cupcake: 90, 'ringed-planet': 420, satellite: 140, asteroid: 110 };
  for (let k = 0, placed = 0; k < 5000 && placed < theme.count*map.zoom/3; k++) {
    const spread = field ? 850 : solid ? 0 : 1500, x = rand()*(W + spread*2) - spread, z = rand()*(H + spread*2) - spread, [d, p] = nearRoad(x, z);
    if (d < p.wall + 55 || marks.some(e => Math.hypot(e[0]-x, e[2]-z) < 150) || keepOff.some(e => Math.hypot(e[0]-x, e[1]-z) < e[2])) continue;
    const s = 0.75 + rand()*0.6;
    if (!solid) { const name = choose(theme.far); if (d < p.wall + 60 + (roomy[name] || 50)*s) continue; placed++; put(name, x, p.h - 260 + rand()*520, z, name === 'ringed-planet' ? s*1.6 : s, rand()*6); continue; }
    const y = landHeight(x, z); if (y < -14 || y > (field ? 420 : 60)) continue;
    if (ALL.some(q => q.bridge && Math.hypot(q.x-x, q.y-z) < 235)) { if (rand() < 0.3) { placed++; put(theme.low || (canyon ? 'rock-b' : map.theme === 'candy' ? 'gumdrop' : map.theme === 'christmas' ? 'giant-bauble' : 'rock-a'), x, y, z, s*0.8); } continue; }
    const name = choose(y < 6 && !canyon || d < p.wall + 170 ? theme.near : theme.far); if (d < p.wall + 20 + (roomy[name] || 0)*s || taken.some(t => Math.hypot(t.x - x, t.z - z) < t.big*0.75 + (roomy[name] || 25)*s)) continue;
    placed++; if (theme.streets && roomy[name] >= 80) { if (y < 6 || !raise(name, x, z, facing(x, z), 66*s, 58*s, s)) placed--; } else put(name, x, y - 3, z, name === 'mesa' ? s*0.9 : s, rand()*6.28);
  }
  if (map.theme === 'beach') for (let k = 0; k < 9; k++) { const a = k*0.7 + 0.3; put('sailboat', W/2 + Math.cos(a)*(W*0.62 + 300*rand()), SEA - (models.props.sailboat ? 0 : 8), H/2 + Math.sin(a)*(H*0.78 + 300*rand()), 1, a); }
  for (const s of [-1, 1]) { const e = at(0, s*(HALF+40)); props.add(tube, col.kerb[0], e[0], e[1]+75, e[2], { s: [9, 170, 9] }); props.add(ball, hex('#ffd23f'), e[0], e[1]+165, e[2], { s: [16, 16, 16] }); }
  if (props.pos.length) scene.add(...props.spread(flat)); if (road2.pos.length) scene.add(...road2.spread(flat));
  // The crowd: one shape for each grandstand, so stands that are out of view cost nothing. The graphics card does the jumping
  if (fans.length) { const jumpy = () => { const m = new THREE.MeshLambertMaterial(); m.onBeforeCompile = k => { k.uniforms.uT = TICK; k.vertexShader = 'uniform float uT;\n' + k.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += abs(sin(uT*4.2 + fract(sin(dot(instanceMatrix[3].xz, vec2(0.129, 0.782)))*437.5)*3.1))*7.0;'); }; return m; };
    const bodyG = new THREE.CylinderGeometry(3.5, 6, 17, 5), headG = new THREE.IcosahedronGeometry(5, 0), looks = [jumpy(), jumpy()], m = new THREE.Matrix4(), shirts = ['#e53935', '#1e88e5', '#ffd23f', '#ffffff', '#43a047', '#ff7eb6'].map(hex), skins = ['#ffd0a6', '#c98e62', '#8a5a3c', '#f2b98c'].map(hex);
    fans.forEach(([x, y, z, ry], f) => { const seats = Array.from({ length: 65 }, (_, k) => k).filter(k => ((k + f)*13) % 11 > 1).map(k => { const c = k % 13, r = Math.floor(k/13), a = 47 - r*20, b = -132 + c*22 + (r % 2)*6; return [x + Math.cos(ry)*a - Math.sin(ry)*-b, y + 26 + r*15, z - Math.sin(ry)*a + Math.cos(ry)*b]; });
      for (const [n, geo] of [bodyG, headG].entries()) { const g = geo.clone(), im = new THREE.InstancedMesh(g, looks[n], seats.length); seats.forEach((e, k) => { im.setMatrixAt(k, m.makeTranslation(e[0], e[1] + n*13, e[2])); im.setColorAt(k, n ? skins[(k*3 + f) % 4] : shirts[(k*5 + f) % 6]); }); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y + 60, z), 200); im.frustumCulled = true; scene.add(still(im)); small.push(im); } }); }
  let startLights = null; if (theme.lights) { const e = at(0, 0, 100), b = new Batch(); b.add(box, hex('#23262d'), ...e, { s: [12, 30, 190], ry: -T[0].d }); scene.add(b.mesh(flat)); startLights = [-2, -1, 0, 1, 2].map(k => { const p = at(0, k*35, 100), l = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: '#4a1512', fog: false })); l.position.set(p[0] - Math.cos(T[0].d)*6, p[1], p[2] - Math.sin(T[0].d)*6); l.scale.setScalar(11); scene.add(l); return l; }); }
  // Copies are grouped by area, so the ones a camera can't see are not drawn. At night the windows of buildings light up.
  const WINDOWS = /^C(6fb4d6|5aa7cf|4c93bd|3f86b3|ffe9b8|cfeefc|8fd0ee|4f9ac4|6fb9df)/i, LIT = /^(block|tower|townhouse|terminal|control-tower)/, GLOWS = { 'street-lamp': /^Cfff0b8/, 'lantern-post': /^Glow/, cabin: /^Window/, 'log-cabin': /^Cffe08a/, 'beach-hut': /^Glass/, 'grand-hotel': /^C7fc4e8/, 'snack-cart': /^Cfff3c4/ }, windowGlow = new THREE.MeshBasicMaterial({ color: '#ffd58a' });
  const city = new Map(), wall = new THREE.MeshLambertMaterial({ vertexColors: true }); // buildings close together are joined into one shape, which is much quicker to draw
  for (const [name, list] of Object.entries(blender)) {
    const from = [{ from: models.props[name] }], shine = GLOWS[name] || LIT.test(name) && WINDOWS, looks = night && shine ? [[bake(from, white, shiny, n => !shine.test(n)), shiny], [bake(from, white, windowGlow, n => shine.test(n)), windowGlow]] : [[bake(from, white, shiny), shiny]];
    if (LIT.test(name)) { for (const [k, [{ geometry: g }]] of looks.entries()) for (const m of list) { const key = Math.floor(m.elements[12]/1100) + ',' + Math.floor(m.elements[14]/1100) + ',' + k; if (!city.has(key)) city.set(key, []); city.get(key).push([g, m]); } continue; }
    const areas = new Map(), v = new THREE.Vector3(); for (const m of list) { v.setFromMatrixPosition(m); const k = Math.floor(v.x/1300) + ',' + Math.floor(v.z/1300); if (!areas.has(k)) areas.set(k, []); areas.get(k).push(m); }
    for (const [{ geometry }, material] of looks) { if (!geometry.attributes.position.count) continue; geometry.computeBoundingSphere(); const reach = geometry.boundingSphere.radius + geometry.boundingSphere.center.length();
      for (const group of areas.values()) { const g = new THREE.BufferGeometry(); for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]); g.setIndex(geometry.index); const spots = group.map(m => new THREE.Vector3().setFromMatrixPosition(m)); g.boundingSphere = new THREE.Sphere().setFromPoints(spots); g.boundingSphere.radius += reach*Math.max(...group.map(m => m.getMaxScaleOnAxis()));
        const im = new THREE.InstancedMesh(g, material, group.length); group.forEach((m, i) => im.setMatrixAt(i, m)); im.frustumCulled = true; scene.add(still(im)); if (reach < 150) small.push(im); } } // three.js draws copies even when they are out of view unless it is told not to
  }
  for (const [key, list] of city) {
    const count = list.reduce((t, [g]) => t + g.attributes.position.count, 0), index = new Uint32Array(list.reduce((t, [g]) => t + g.index.count, 0)), pos = new Float32Array(count*3), nor = new Int8Array(count*3), colours = new Uint8Array(count*3), v = new THREE.Vector3(), n3 = new THREE.Matrix3(); let o = 0, e = 0;
    for (const [g, m] of list) { for (let i = 0, b = o/3; i < g.index.count; i++) index[e++] = b + g.index.getX(i); const P = g.attributes.position, Q = g.attributes.normal, K = g.attributes.color; n3.getNormalMatrix(m); for (let i = 0; i < P.count; i++, o += 3) { v.fromBufferAttribute(P, i).applyMatrix4(m).toArray(pos, o); v.fromBufferAttribute(Q, i).applyMatrix3(n3).normalize(); nor[o] = v.x*127; nor[o+1] = v.y*127; nor[o+2] = v.z*127; colours[o] = K.getX(i)*255; colours[o+1] = K.getY(i)*255; colours[o+2] = K.getZ(i)*255; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(colours, 3, true)); g.setIndex(new THREE.BufferAttribute(index, 1)); scene.add(still(new THREE.Mesh(g, key.endsWith(',1') ? windowGlow : wall)));
  }
  if (theme.cloud) { const clouds = new Batch(); for (let k = 0; k < 26; k++) { const a = rand()*6.28, r = 3100 + rand()*1700, x = W/2 + Math.cos(a)*r, z = H/2 + Math.sin(a)*r, y = 750 + rand()*700; for (let q = 0; q < 5; q++) clouds.add(ball, white, x + (q-2)*95 + rand()*40, y + (2 - Math.abs(q-2))*28, z + rand()*70, { s: [110, 58, 80] }); }
    const m = clouds.mesh(new THREE.MeshBasicMaterial({ color: theme.cloud, transparent: true, opacity: 0.88, fog: false })); m.geometry.translate(-W/2, 0, -H/2); m.position.set(W/2, 0, H/2); scene.add(m); movers.push(t => { m.rotation.y = t*0.0045; }); }
  const dots = (n, place, size, far) => { const g = new THREE.BufferGeometry(), a = new Float32Array(n*3); for (let i = 0; i < n; i++) a.set(place(), i*3); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size, sizeAttenuation: !far, fog: false, depthWrite: false, transparent: true, opacity: 0.9 })); m.frustumCulled = false; scene.add(m); return m; };
  const stars = solid && (!night || fog) ? null : dots(1500, () => { const a = rand()*6.28, h = rand()*2 - 1, r = Math.sqrt(1 - h*h); return [Math.cos(a)*r*4800, (solid ? Math.abs(h) : h)*4800, Math.sin(a)*r*4800]; }, 2.6, true);
  const SNOW = 900, snow = theme.snow ? dots(700, () => [rand()*SNOW, rand()*SNOW, rand()*SNOW], 6) : null;
  if (snow) { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 32; g.fillStyle = '#fff'; g.arc(16, 16, 14, 0, 7); g.fill(); snow.material.map = new THREE.CanvasTexture(c); // the same flakes are wrapped around whoever is looking, with none right in their face
    snow.material.onBeforeCompile = k => { k.uniforms.uT = TICK; k.vertexShader = 'uniform float uT;\n' + k.vertexShader.replace('#include <begin_vertex>', `vec3 fall = position + vec3(sin(uT + position.z)*12.0, -uT*90.0, 0.0), transformed = mod(fall - modelMatrix[3].xyz, ${SNOW}.0) - ${SNOW/2}.0; if (length(transformed) < 130.0) transformed.y = -9999.0;`); }; }

  const banner = new THREE.Mesh(new THREE.PlaneGeometry(HALF*2 + 80, 48), new THREE.MeshBasicMaterial({ map: textPlane('🏁  FAMILY RACERS  🏁', 1024, 160, '900 92px system-ui', '#fff', '#e53935'), transparent: true }));
  { const e = at(0, 0, 135); banner.position.set(e[0], e[1], e[2]); banner.rotation.y = -T[0].d - Math.PI/2; scene.add(banner); const back = banner.clone(); back.rotation.y += Math.PI; scene.add(back); }

  let moon = null; if (night && !fog) { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128; const G = g.createRadialGradient(64, 64, 26, 64, 64, 64); G.addColorStop(0, '#fffbe6'); G.addColorStop(0.18, '#fff6cf90'); G.addColorStop(1, '#fff6cf00'); g.fillStyle = G; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fffdf0'; g.beginPath(); g.arc(64, 64, 28, 0, 7); g.fill(); g.fillStyle = '#e9e2c4'; for (const [x, y, r] of [[56, 56, 6], [74, 68, 8], [60, 78, 4]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), fog: false, depthWrite: false })); moon.scale.set(1100, 1100, 1); moon.renderOrder = -1; scene.add(moon); }

  let day = null; if (!night && !fog && solid) { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128; const G = g.createRadialGradient(64, 64, 10, 64, 64, 64), warmth = canyon ? '255,214,140' : '255,246,205'; G.addColorStop(0, '#fffef4'); G.addColorStop(0.24, '#fffdea'); G.addColorStop(0.3, `rgba(${warmth},0.55)`); G.addColorStop(1, `rgba(${warmth},0)`); g.fillStyle = G; g.fillRect(0, 0, 128, 128);
    day = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), fog: false, depthWrite: false })); day.scale.set(1500, 1500, 1); day.renderOrder = -1; scene.add(day); }

  // ---- Little touches: soft shadows, plants, arrows on sharp bends, tyre marks and flags. They use their own random numbers, so everything else stays where it was ----
  const rnd = seeded(4242), any = a => a[Math.floor(rnd()*a.length)], deco = new Batch(), boards = new Batch(), tyres = new Batch(), placed = Object.values(blender).flat().map(m => [m.elements[12], m.elements[14]]);
  const ground = (x, z) => { const u = (x + rimW)/cell, v = (z + rimW)/cell, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; if (!solid || i < 0 || j < 0 || i >= nx || j >= nz) return -1e3; const h = (q, r) => grid[r][q][1]; return b > a ? h(i, j) + (h(i, j+1) - h(i, j))*b + (h(i+1, j+1) - h(i, j+1))*a : h(i, j) + (h(i+1, j) - h(i, j))*a + (h(i+1, j+1) - h(i+1, j))*b; }; // the exact height of the land as it is drawn
  const free = (x, z, room) => !ALL.some(q => Math.abs(q.x - x) < 420 && Math.abs(q.y - z) < 420 && Math.hypot(q.x - x, q.y - z) < q.wall + room);
  const gradient = stops => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 64; const G = g.createRadialGradient(32, 32, 0, 32, 32, 32); stops.forEach(([at, a]) => G.addColorStop(at, `rgba(255,255,255,${a})`)); g.fillStyle = G; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
  function decals(list, look) { // soft round patches that lie flat on the ground: [x, y, z, how wide, colour, how strong]
    const areas = new Map(), geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI/2), m = new THREE.Matrix4(), q = new THREE.Quaternion(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    for (const e of list) { const k = Math.floor(e[0]/2600) + ',' + Math.floor(e[2]/2600); if (!areas.has(k)) areas.set(k, []); areas.get(k).push(e); }
    for (const group of areas.values()) { const g = geo.clone(), im = new THREE.InstancedMesh(g, look, group.length); g.boundingSphere = new THREE.Sphere().setFromPoints(group.map(e => new THREE.Vector3(e[0], e[1], e[2]))); g.boundingSphere.radius += 180;
      group.forEach(([x, y, z, r, colour, strong = 1], k) => { const d = 20, lie = Math.abs(ground(x, z) - y) < 14; if (lie) n.set(ground(x - d, z) - ground(x + d, z), 2*d, ground(x, z - d) - ground(x, z + d)).normalize(); else n.copy(up); im.setMatrixAt(k, m.compose(v.set(x, y + 1.5, z), q.setFromUnitVectors(up, n), s.set(r, 1, r))); im.setColorAt(k, c.copy(colour).multiplyScalar(strong)); });
      im.frustumCulled = true; scene.add(still(im)); small.push(im); } }
  const lying = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 };
  if (solid) { const shade = [], sizes = {}; for (const [name, list] of Object.entries(blender)) { if (LIT.test(name) || /^(jet|mesa|rock-arch|hangar|sailboat|yacht|cargo|waterfall|terminal)/.test(name)) continue;
      const b = sizes[name] = sizes[name] || new THREE.Box3().setFromObject(models.props[name]), wide = Math.max(b.max.x - b.min.x, b.max.z - b.min.z)*0.56; for (const m of list) { const r = wide*m.getMaxScaleOnAxis(), x = m.elements[12] - r*0.2, z = m.elements[14] - r*0.14, y = ground(m.elements[12], m.elements[14]); if (r > 190 || Math.abs(m.elements[13] - y) > 14) continue; shade.push([x, ground(x, z), z, r, black3]); } }
    decals(shade, new THREE.MeshBasicMaterial({ map: gradient([[0, 0.5], [0.45, 0.4], [1, 0]]), opacity: night ? 0.7 : 0.62, ...lying })); }
  if (night) { for (const [name, r, up] of [['street-lamp', 190, 0], ['lantern-post', 130, 0], ['cabin', 170, 0], ['log-cabin', 170, 0], ['snack-cart', 120, 0]]) for (const m of blender[name] || []) pools.push([m.elements[12], m.elements[13] + 3 + up, m.elements[14], r, hex('#ffd58a'), 0.75]);
    decals(pools, new THREE.MeshBasicMaterial({ map: gradient([[0, 0.55], [0.3, 0.3], [1, 0]]), blending: THREE.AdditiveBlending, ...lying })); }
  // Plants and other small things beside the road
  const blades = (x, y, z, s, colours, n = 5, tall = 17) => { for (let k = 0; k < n; k++) { const a = rnd()*6.28, dx = Math.cos(a), dz = Math.sin(a), r = 5*s*rnd(), h = tall*s*(0.6 + rnd()*0.6), w = 2.3*s; deco.tri([x + dx*r - dz*w, y - 2, z + dz*r + dx*w], [x + dx*r + dz*w, y - 2, z + dz*r - dx*w], [x + dx*(r + h*0.45), y + h, z + dz*(r + h*0.45)], any(colours)); } };
  const flower = (x, y, z, s, heads, leaf) => { for (let k = 0; k < 3; k++) { const a = rnd()*6.28, r = 9*s*rnd(), px = x + Math.cos(a)*r, pz = z + Math.sin(a)*r, h = (9 + rnd()*9)*s, c = any(heads); deco.add(box, leaf[0], px, y + h/2, pz, { s: [1.3, h, 1.3] }); deco.add(octa, c, px, y + h + 2, pz, { s: [5*s, 2.6*s, 5*s], ry: a }); deco.add(octa, hex('#ffe04a'), px, y + h + 4*s, pz, { s: [2*s, 1.6*s, 2*s] }); } blades(x, y, z, s*0.8, leaf, 3); };
  const pebble = (x, y, z, s, c) => { for (let k = 0; k < 3; k++) deco.add(octa, any(c), x + (rnd() - 0.5)*22*s, y + 1, z + (rnd() - 0.5)*22*s, { s: [(3 + rnd()*5)*s, (2 + rnd()*3)*s, (3 + rnd()*4)*s], ry: rnd()*6 }); };
  const shroom = (x, y, z, s) => { for (let k = 0; k < 2; k++) { const px = x + k*11*s, h = (9 - k*3)*s; deco.add(box, hex('#fff3dc'), px, y + h/2, z, { s: [3.4*s, h, 3.4*s] }); deco.add(cone, hex(k ? '#ffb13d' : '#e5402f'), px, y + h + 3*s, z, { s: [8*s, 7*s, 8*s] }); } };
  const star5 = (x, y, z, s, c) => { for (let k = 0; k < 5; k++) { const a = k*1.2566 + x, b = a + 0.63, e = a - 0.63; deco.tri([x, y + 4, z], [x + Math.cos(a)*11*s, y + 1, z + Math.sin(a)*11*s], [x + Math.cos(b)*5*s, y + 1, z + Math.sin(b)*5*s], c); deco.tri([x, y + 4, z], [x + Math.cos(e)*5*s, y + 1, z + Math.sin(e)*5*s], [x + Math.cos(a)*11*s, y + 1, z + Math.sin(a)*11*s], c); } };
  const octa = new THREE.OctahedronGeometry(1), hues = (...a) => a.map(hex), GREEN = hues('#4fa63c', '#63b84a', '#3f9440'), PETALS = hues('#ff5a7a', '#ffffff', '#ffb13d', '#b07bff', '#ff8fc7'), meadow = [[(x, y, z, s) => blades(x, y, z, s*1.2, GREEN, 6), 7], [(x, y, z, s) => flower(x, y, z, s, PETALS, GREEN), 3]];
  const plants = { beach: [[(x, y, z, s) => blades(x, y, z, s*1.4, hues('#7fb84a', '#9cc85a', '#5fa648'), 6), 6], [(x, y, z, s) => star5(x, y, z, s, any(hues('#ff7a4a', '#ffb13d', '#ff8fa8'))), 2], [(x, y, z, s) => pebble(x, y, z, s, hues('#fff3e0', '#ffd3c4', '#e8d3b0')), 2], [(x, y, z, s) => flower(x, y, z, s, hues('#ff5a7a', '#ffe04a', '#ffffff'), GREEN), 2]],
    canyon: [[(x, y, z, s) => blades(x, y, z, s*1.4, hues('#c9a14a', '#b58a3c', '#dcb860'), 6, 20), 5], [(x, y, z, s) => pebble(x, y, z, s*1.4, strata), 5], [(x, y, z, s) => { deco.add(blob, hex('#5fa04a'), x, y + 5*s, z, { s: [9*s, 8*s, 9*s] }); deco.add(octa, hex('#ff6fae'), x, y + 13*s, z, { s: [4*s, 3*s, 4*s] }); }, 2]],
    candy: [[(x, y, z, s) => { for (let k = 0; k < 5; k++) deco.add(box, any(hues('#ff4f9a', '#5fd3ff', '#ffe04a', '#8be36b', '#a56bff')), x + (rnd() - 0.5)*34, y + 2, z + (rnd() - 0.5)*34, { s: [9, 3.4, 3.4], ry: rnd()*6 }); }, 6], [(x, y, z, s) => deco.add(tube, any(hues('#ffffff', '#ffd3e6')), x, y + 5*s, z, { s: [8*s, 11*s, 8*s] }), 2], [(x, y, z, s) => { deco.add(box, hex('#ffffff'), x, y + 9*s, z, { s: [1.6, 18*s, 1.6] }); deco.add(blob, any(hues('#ff4f9a', '#5fd3ff', '#ffb13d')), x, y + 20*s, z, { s: [6*s, 6*s, 6*s] }); }, 3]],
    christmas: [[(x, y, z, s) => deco.add(blob, hex('#ffffff'), x, y - 1, z, { s: [(12 + rnd()*14)*s, (5 + rnd()*5)*s, (12 + rnd()*10)*s] }), 6], [(x, y, z, s) => { blades(x, y, z, s*1.3, hues('#2f7d4f', '#3c9661'), 6, 14); for (let k = 0; k < 3; k++) deco.add(octa, hex('#e53935'), x + (rnd() - 0.5)*12, y + 8 + k*2, z + (rnd() - 0.5)*12, { s: [2.6, 2.6, 2.6] }); }, 4]],
    forest: [...meadow, [(x, y, z, s) => shroom(x, y, z, s), 2], [(x, y, z, s) => blades(x, y, z, s*1.8, hues('#2f7d3c', '#3f9440'), 8), 3]], silverstone: meadow, harbour: meadow, funfair: meadow, airport: meadow }[map.theme];
  if (plants) { const total = plants.reduce((t, e) => t + e[1], 0); for (let k = 0, done = 0; k < 6000 && done < 420*map.zoom; k++) {
      const path = any(map.paths), i = Math.floor(rnd()*path.N), p = path.track[i], e = on(path, i, (rnd() < 0.5 ? -1 : 1)*(p.wall + 16 + rnd()*rnd()*330)), x = e[0], z = e[2], y = ground(x, z); if (y < SEA + 9 || y > 420 || Math.abs(y - p.base) > 160 || !free(x, z, 13)) continue;
      if (theme.streets && nearRoad(x, z)[0] < 640 || theme.flat && (nearRoad(x, z)[0] < p.wall + 210 || paved.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + 70)) || taken.some(t => Math.hypot(t.x - x, t.z - z) < t.big) || field && inWater(x, z) > -20) continue;
      let r = rnd()*total; const [make] = plants.find(e => (r -= e[1]) <= 0) || plants[0]; make(x, y, z, 0.8 + rnd()*0.7); done++; } }
  // Arrow boards on the outside of sharp bends. Like every sign, they only stand where no road goes
  const bend = (i, back, on1) => wrapA(T[mod(i + on1)].d - T[mod(i - back)].d);
  for (let i = 12, last = -99; i < N - 12; i++) { const turn = bend(i, 5, 9); if (Math.abs(turn) < 0.8 || i - last < 34) continue; let any1 = false;
    for (const j of [i - 5, i + 1, i + 7]) { const p = T[mod(j)], dir = Math.sign(turn), e = at(j, -dir*(p.wall + 34)), y = solid ? Math.max(ground(e[0], e[2]), p.base - 12) : p.h; if (p.bridge || p.tunnel || p.shed || p.gap || p.ramp || p.open || solid && ground(e[0], e[2]) < SEA + 6 || field && inWater(e[0], e[2]) > -30 || y > p.h + 60 || !free(e[0], e[2], 22) || marks.some(m => Math.hypot(m[0] - e[0], m[2] - e[2]) < 110) || placed.some(m => Math.hypot(m[0] - e[0], m[1] - e[2]) < 62) || taken.some(t => Math.hypot(t.x - e[0], t.z - e[2]) < t.big)) continue;
      const d = T[mod(j - 5)].d, spot = (u, v, w = 0) => [e[0] - Math.sin(d)*u - Math.cos(d)*w, y + 44 + v, e[2] + Math.cos(d)*u - Math.sin(d)*w], q = (list, c, w) => boards.quad(...list.map(([u, v]) => spot(u*dir, v, w)), c); any1 = true;
      for (const u of [-24, 24]) deco.add(box, hex('#8b96a4'), ...spot(u, -34, -3), { s: [4, 46, 4], ry: -d }); q([[-39, -20], [39, -20], [39, 20], [-39, 20]], C(1, 1, 1), 0); q([[-36, -17], [36, -17], [36, 17], [-36, 17]], hex('#e02f2f'), 1.5); // white edge, red board, white arrows
      for (const o of [-19, 3]) { q([[o - 6, 13], [o + 4, 13], [o + 16, 0], [o + 6, 0]], C(1, 1, 1), 3); q([[o - 6, -13], [o + 4, -13], [o + 16, 0], [o + 6, 0]], C(1, 1, 1), 3); } }
    if (any1) last = i; }
  // Tyre marks through the bends, and a few patches where the road has been mended
  if (map.theme !== 'space') for (let i = 0; i < N; i++) { const p = T[i], q = T[mod(i+1)]; if ([p, q].some(o => o.gap || o.ramp || o.bridge || o.rough || o.lift)) continue; const c = mixC(col.road[Math.floor(i/3) % 2], black3, 0.2);
    const t = bend(i, 5, 5), u = bend(i + 1, 5, 5); if (Math.abs(t) > 0.24 && Math.abs(u) > 0.24 && t*u > 0) { const o = k => Math.sign(t)*(p.half*0.28 + 22*Math.sin(k*0.17)); for (const g of [-15, 15]) tyres.quad(at(i, o(i) + g - 4, 0.7), at(i, o(i) + g + 4, 0.7), at(i + 1, o(i + 1) + g + 4, 0.7), at(i + 1, o(i + 1) + g - 4, 0.7), c); }
    else if (i % 41 === 17) { const o = (rnd() - 0.5)*p.half, w = 24 + rnd()*26; strip(map.paths[0], i, o - w, o + w, o - w, o + w, mixC(c, col.road[0], 0.45), 0.5, tyres); } }
  if (tyres.pos.length) scene.add(...tyres.spread(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 2600));
  // Waving flags along the start
  { const poles = []; for (const s of [-1, 1]) for (let k = -6; k <= 6; k++) { if (!k) continue; const p = T[mod(k*5)], e = at(k*5, s*(p.wall + 26)); if (p.bridge || p.shed || p.ramp || p.gap || !free(e[0], e[2], 14) || field && inWater(e[0], e[2]) > -20 || placed.some(m => Math.hypot(m[0] - e[0], m[1] - e[2]) < 40) || taken.some(t => Math.hypot(t.x - e[0], t.z - e[2]) < t.big)) continue; poles.push([e[0], solid ? Math.max(ground(e[0], e[2]), p.base - 14) : p.h - 4, e[2], p.d]); }
    if (poles.length) { const look = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: night ? '#3a3a4a' : '#202020' }), g = new THREE.PlaneGeometry(1, 1, 8, 1).translate(0.5, 0, 0), im = new THREE.InstancedMesh(g, look, poles.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), tints = [...col.kerb, ...hues('#ffd23f', '#3fa7ff')];
      look.onBeforeCompile = k => { k.uniforms.uT = TICK; k.vertexShader = 'uniform float uT;\n' + k.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n { float w = uT*7.0 - position.x*5.5 + instanceMatrix[3].x*0.02; transformed.z += sin(w)*7.0*position.x; transformed.y += cos(w*0.7)*0.05*position.x; }'); };
      poles.forEach(([x, y, z, d], k) => { deco.add(tube, hex('#f2f4f8'), x, y + 58, z, { s: [2.2, 124, 2.2] }); deco.add(octa, hex('#ffd23f'), x, y + 122, z, { s: [4, 5, 4] }); im.setMatrixAt(k, m.compose(new THREE.Vector3(x, y + 101, z), q.setFromAxisAngle(up, -d - 0.5), new THREE.Vector3(48, 30, 1))); im.setColorAt(k, tints[k % tints.length]); }); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(T[0].x, T[0].h + 90, T[0].y), 900); im.frustumCulled = true; scene.add(still(im)); } }
  if (deco.pos.length) { const list = deco.spread(flat, 1000); scene.add(...list); for (const o of list) { o.geometry.computeBoundingSphere(); small.push(o); } } if (boards.pos.length) scene.add(...boards.spread(night ? shines('#f0f2ff') : flat, 2600));
  if (night && !fog && ['beach', 'forest', 'candy', 'silverstone', 'canyon', 'funfair'].includes(map.theme)) { // fireflies
    const flies = dots(380, () => { for (let k = 0; k < 20; k++) { const i = Math.floor(rnd()*N), e = at(i, (rnd() < 0.5 ? -1 : 1)*(T[i].wall + 30 + rnd()*260)), y = ground(e[0], e[2]); if (y > SEA + 6) return [e[0], y + 18 + rnd()*70, e[2]]; } return [0, -900, 0]; }, 11); flies.material.color.set(map.theme === 'candy' ? '#ff9fe0' : '#e6ff8a'); flies.material.map = gradient([[0, 1], [0.3, 0.9], [1, 0]]);
    flies.material.onBeforeCompile = k => { k.uniforms.uT = TICK; k.vertexShader = 'uniform float uT;\n' + k.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += vec3(sin(uT*0.7 + position.z)*22.0, sin(uT*1.1 + position.x)*12.0, cos(uT*0.6 + position.x)*22.0);').replace('gl_PointSize = size;', 'gl_PointSize = size*(0.35 + 0.65*abs(sin(uT*1.3 + position.x*0.7 + position.z)));'); }; }

  // ---- Coins, presents and items ----
  const lit = night ? new THREE.MeshPhongMaterial({ vertexColors: true, color: '#9a9a9a', specular: '#111111', shininess: 30, emissive: '#343434' }) : shiny; // glows a little so it can be seen at night, but is dull enough not to bleach white in the headlights
  const many = (name, simple, max) => { const file = models.props[name], m = file ? bake([{ from: file }], white, lit) : simple.mesh(flat), im = new THREE.InstancedMesh(m.geometry, m.material, max); im.frustumCulled = false; scene.add(im); return im; };
  const one = f => { const b = new Batch(); f(b); return b; };
  const coins = many('coin', one(b => { b.add(tube, hex('#ffc400'), 0, 0, 0, { s: [15, 5, 15], rx: Math.PI/2 }); b.add(tube, hex('#ffe57a'), 0, 0, 0, { s: [10, 6.5, 10], rx: Math.PI/2 }); }), map.coins.length);
  const gifts = many('present', one(b => { b.add(box, hex('#ff4f9a'), 0, 0, 0, { s: [34, 34, 34] }); b.add(box, hex('#ffe04a'), 0, 0, 0, { s: [35.5, 35.5, 8] }); b.add(box, hex('#ffe04a'), 0, 0, 0, { s: [8, 35.5, 35.5] }); for (const s of [-1, 1]) b.add(ball, hex('#ffe04a'), s*8, 21, 0, { s: [9, 5, 5], rz: s*0.5 }); }), map.boxes.length);
  const slicks = many('slick-' + map.id, one(b => { b.add(tube, col.slick[0], 0, 1, 0, { s: [30, 2, 26] }); b.add(tube, col.slick[1], 5, 2, 3, { s: [18, 2.4, 14] }); if (map.id === 'beach') { b.add(ball, col.slick[1], 0, 8, 0, { s: [15, 11, 15] }); b.add(cone, hex('#d9a35b'), 6, 22, 0, { s: [9, 26, 9], rz: 2.6 }); } else for (const [x, z, r] of [[-10, 6, 9], [9, -8, 7], [2, 10, 5]]) b.add(ball, col.slick[1], x, 4, z, { s: [r, r*0.8, r] }); }), 60);
  const balls = many('ball-' + map.id, one(b => { for (let k = 0; k < 6; k++) b.add(new THREE.SphereGeometry(20, 3, 8, k*Math.PI/3, Math.PI/3), col.ball[k % 2 ? 3 : k/2]); }), 30);
  const pies = many('pie', one(b => { b.add(tube, hex('#d9a35b'), 0, 0, 0, { s: [24, 10, 24] }); b.add(blob, hex('#fff6e0'), 0, 7, 0, { s: [20, 11, 20] }); b.add(ball, hex('#e53935'), 0, 19, 0, { s: [6, 6, 6] }); for (const s of [-1, 1]) b.add(box, white, 0, 8, s*32, { s: [18, 3, 26], rx: s*0.4 }); }), 10);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), hide = new THREE.Matrix4().makeScale(0, 0, 0), ONE = new THREE.Vector3(1, 1, 1), V3 = new THREE.Vector3();
  let watch = []; // where the people are. Coins and items far from everyone are left out
  const lay = (im, list, up, spin, off) => { im.most = im.most === undefined ? im.count : im.most; let n = 0;
    for (let i = 0; i < list.length && n < im.most; i++) { const o = list[i]; if (off && off.has(i)) continue; const p = Array.isArray(o) ? o : [o.x, o.y, o.h]; if (watch.length && !watch.some(k => Math.abs(k.x - p[0]) < 2600 && Math.abs(k.y - p[1]) < 2600)) continue; im.setMatrixAt(n++, M.compose(V3.set(p[0], p[2] + up, p[1]), Q.setFromAxisAngle(UP, spin + i*0.5), ONE)); }
    im.count = n; im.visible = n > 0; if (n) im.instanceMatrix.needsUpdate = true; };

  // ---- Moving hazards. A Blender file called hazard-<name>.glb is used if there is one, then the nearest item or scenery model, then a simple shape. ----
  const LOOKS = { boulder: 'ball-canyon', rockfall: 'ball-canyon', beachball: 'ball-beach', gobstopper: 'ball-candy', lollipop: 'ball-candy', snowball: 'ball-christmas', meteor: 'ball-space', gumdrop: 'gumdrop', snowfigure: 'snow-figure', bauble: 'giant-bauble', bouncer: 'ball-beach' };
  const RADIUS = { crab: 24, beachball: 42, boulder: 44, rockfall: 34, gumdrop: 28, lollipop: 30, gobstopper: 42, meteor: 36, ufo: 32, snowball: 44, snowfigure: 24, bauble: 30, suitcase: 26, duck: 30, log: 38, hedgehog: 22, raincloud: 38, teacup: 36, bouncer: 34, tug: 44, trolley: 30 }, STANDING = ['tug', 'trolley', 'crab', 'ufo', 'snowfigure', 'gumdrop', 'suitcase', 'duck', 'hedgehog', 'raincloud', 'teacup'], shapes = {};
  function hazardShape(kind) { // sits on the ground, about twice its radius high
    if (shapes[kind]) return shapes[kind]; const R = RADIUS[kind], file = models.props['hazard-' + kind] || models.props[LOOKS[kind]], standing = STANDING;
    if (file) { const m = bake([{ from: file }], white, lit), g = m.geometry; g.computeBoundingBox(); const b = g.boundingBox, wide = Math.max(b.max.x - b.min.x, b.max.z - b.min.z), s = kind === 'log' ? 1.05 : 2*R/wide; g.translate(-(b.min.x + b.max.x)/2, standing.includes(kind) ? -b.min.y : -(b.min.y + b.max.y)/2, -(b.min.z + b.max.z)/2); g.scale(s, s, s); return shapes[kind] = m; }
    const b = new Batch();
    if (kind === 'crab') { const c = hex('#ff5a3c'), d = hex('#d9402a'); b.add(blob, c, 0, 16, 0, { s: [17, 12, 24] }); for (const s of [-1, 1]) { b.add(tube, c, 10, 30, s*8, { s: [2, 14, 2] }); b.add(ball, white, 10, 39, s*8, { s: [6, 6, 6] }); b.add(ball, black3, 15, 39, s*8, { s: [2.6, 3, 2.6] }); b.add(blob, d, 18, 20, s*27, { s: [12, 8, 9] }); b.add(cone, d, 31, 22, s*31, { s: [5, 15, 5], rz: -1.4 }); b.add(cone, d, 31, 22, s*23, { s: [5, 15, 5], rz: -1.4 }); for (let k = -1; k <= 1; k++) b.add(box, d, k*11 - 2, 8, s*25, { s: [4, 4, 20], rx: s*0.55 }); } }
    else if (kind === 'ufo') { b.add(blob, hex('#b9c2d8'), 0, 26, 0, { s: [36, 9, 36] }); b.add(blob, hex('#7dffb0'), 0, 33, 0, { s: [17, 17, 17] }); for (let k = 0; k < 8; k++) b.add(ball, hex(k % 2 ? '#ffd23f' : '#ff4fd8'), Math.cos(k*0.785)*31, 24, Math.sin(k*0.785)*31, { s: [4.5, 4.5, 4.5] }); }
    else if (kind === 'snowfigure') { b.add(blob, white, 0, 17, 0, { s: [22, 20, 22] }); b.add(blob, white, 0, 43, 0, { s: [15, 14, 15] }); b.add(tube, hex('#22262b'), 0, 62, 0, { s: [10, 16, 10] }); }
    else { const c = { boulder: strata, rockfall: strata, beachball: ['#ff5a4e', '#ffffff'].map(hex), gobstopper: ['#ff4f9a', '#ffffff'].map(hex), lollipop: ['#5fd3ff', '#ffffff'].map(hex), snowball: [white, hex('#dcebfa')], meteor: ['#c9421a', '#ff7a2e'].map(hex), gumdrop: ['#ff4f9a', '#ff4f9a'].map(hex), bauble: ['#e53935', '#ffd76a'].map(hex), suitcase: ['#c0563a', '#ffd9a0'].map(hex), duck: ['#ffd23f', '#e53935'].map(hex), log: ['#96592e', '#7a4522'].map(hex), hedgehog: ['#7a5436', '#5a3a22'].map(hex), raincloud: ['#8d9cb5', '#4fb3f2'].map(hex), teacup: ['#ff8fc7', '#ffffff'].map(hex), bouncer: ['#ff4f9a', '#ffd23f'].map(hex), tug: ['#ffd23f', '#343b46'].map(hex), trolley: ['#e5533d', '#c9d2dc'].map(hex) }[kind]; for (let k = 0; k < 6; k++) b.add(new THREE.SphereGeometry(R, 3, 10, k*Math.PI/3, Math.PI/3), c[k % c.length], 0, STANDING.includes(kind) ? R*0.6 : 0, 0); }
    return shapes[kind] = b.mesh(lit === shiny ? flat : lit);
  }
  const soft = (o, colour = '#000') => new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: o, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  let hazards = [];
  function setHazards(count) {
    for (const z of hazards) scene.remove(z.root, z.shadow); const plain = map.hazards.reduce((t, h) => t + (h.n || 1), 0), times = Math.round(count/Math.max(1, plain));
    hazards = map.hazards.flatMap(h => { const n = (h.n || 1)*times; return Array.from({ length: n }, (_, i) => {
      const path = map.paths[h.path], k = h.at + (h.move === 'cross' ? i*(n > 3 ? 5 : 9) : h.move === 'swing' ? i*8 : 0), q = path.track[k % path.N], R = RADIUS[h.kind], round = !STANDING.includes(h.kind), m = hazardShape(h.kind), root = new THREE.Group(), body = new THREE.Mesh(m.geometry, m.material), shadow = soft(0.32); root.add(body); shadow.rotation.x = -Math.PI/2;
      if (round) body.position.y = h.move === 'swing' ? R : R*0.94;
      if (h.kind === 'ufo') { const beam = new THREE.Mesh(new THREE.ConeGeometry(30, 34, 16, 1, true), glow('#7dffb0')); beam.material.opacity = 0.28; beam.material.side = THREE.DoubleSide; beam.material.depthWrite = false; beam.position.y = 12; root.add(beam); body.position.y = 14; }
      const z = { h, d: q.d, R, round, root, body, shadow, spin: new THREE.Quaternion(), x: null };
      if (h.move === 'drop') { z.ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 28), new THREE.MeshBasicMaterial({ color: '#ff2d1f', transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); shadow.add(z.ring); z.ring.position.z = 0.5; if (h.kind === 'meteor') { z.tail = new THREE.Mesh(cone, glow('#ff8a2a')); z.tail.position.y = R*3.4; z.tail.scale.set(R*0.85, R*4.4, R*0.85); root.add(z.tail); } }
      if (h.move === 'swing') { // the frame it hangs from
        const b = new Batch(), w = q.wall + 16, c = map.theme === 'christmas' ? [hex('#e53935'), white] : [hex('#ff4f9a'), white], top = 230; for (const s of [-1, 1]) for (let j = 0; j < 8; j++) { const e = on(path, k, s*w, j*top/8 + top/16 - 8); b.add(tube, c[j % 2], ...e, { s: [9, top/8 + 1, 9] }); }
        for (let j = 0; j < 10; j++) b.add(box, c[j % 2], ...on(path, k, (j - 4.5)*w/5, top - 6), { s: [15, 15, w/5 + 1], ry: -q.d }); const frame = b.mesh(flat); scene.add(frame); z.rod = new THREE.Mesh(tube, new THREE.MeshLambertMaterial({ color: '#f4f4f4' })); z.pivot = new THREE.Vector3(...on(path, k, 0, top - 10)); scene.add(z.rod); z.frame = frame; }
      scene.add(root, shadow); return z; }); });
  }
  const STEP = new THREE.Vector3(), TURN = new THREE.Quaternion();
  function moveHazards(list, dt) {
    if (list.length !== hazards.length) { hazards.forEach(z => z.frame && scene.remove(z.frame, z.rod)); setHazards(list.length); }
    list.forEach(([x, y, h, turn, size, warn, ground], i) => {
      const z = hazards[i], dx = z.x === null ? 0 : x - z.x, dy = z.x === null ? 0 : y - z.y, far = Math.hypot(dx, dy); z.x = x; z.y = y;
      z.root.visible = size > 0; z.root.position.set(x, h, y); z.root.scale.setScalar(Math.max(0.01, size)); z.shadow.visible = size > 0; z.shadow.position.set(x, ground + 2, y);
      const up = Math.max(0, h - ground); z.shadow.scale.setScalar(z.R*(warn ? 0.35 + 0.8*warn : Math.max(0.5, 1 - up/300))*size);
      if (z.ring) { z.ring.visible = warn > 0 && up > 1; z.ring.material.opacity = 0.55 + 0.45*Math.sin(clock*16); if (z.tail) z.tail.visible = up > 1; }
      if (z.h.move === 'swing') { z.body.rotation.set(turn, -z.d, 0, 'YXZ'); STEP.set(x, h + z.R*1.6, y); const L = STEP.distanceTo(z.pivot); z.rod.position.copy(STEP).add(z.pivot).multiplyScalar(0.5); z.rod.scale.set(2.6, L, 2.6); z.rod.quaternion.setFromUnitVectors(UP, STEP.sub(z.pivot).normalize()); return; }
      if (z.h.kind === 'log') { z.body.rotation.set(0, -z.d, (z.roll = (z.roll || 0) + (far < 60 ? far/z.R*Math.sign(dx*Math.cos(z.d) + dy*Math.sin(z.d)) : 0))*-1, 'YXZ'); return; }
      if (z.round && far > 0.01 && far < 60) { STEP.set(dy/far, 0, -dx/far); z.spin.premultiply(TURN.setFromAxisAngle(STEP, far/z.R)); } // balls roll the way they are going
      if (z.round) z.body.quaternion.copy(z.spin); else z.body.rotation.set(z.h.kind === 'crab' ? Math.sin(clock*14)*0.12 : 0, z.h.kind === 'ufo' ? clock*2 : z.h.kind === 'teacup' ? clock*2.4 : ['hedgehog', 'tug'].includes(z.h.kind) ? -z.d - Math.PI/2*(turn || 1) : -(z.d + Math.PI), ['snowfigure', 'suitcase', 'duck'].includes(z.h.kind) ? Math.sin(clock*7 + i)*0.12 : 0, 'YXZ');
    });
  }

  // ---- Karts ----
  const karts = new Map(); karts.made = 0;
  // Night: two real lights are lent to whoever is looking and to the kart nearest them, and every kart has a faint beam
  const spots = night ? Array.from({ length: 2 }, () => { const l = new THREE.SpotLight('#ffedc4', 1, 1700, 0.62, 1, 1); scene.add(l, l.target); return l; }) : [];
  const BEAM = new THREE.ConeGeometry(74, 330, 18, 1, true); BEAM.rotateZ(Math.PI/2); BEAM.translate(165, 0, 0); BEAM.scale(1, 0.24, 1); const BEAM_LIGHT = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float d; void main(){ d = position.x/330.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'varying float d; void main(){ gl_FragColor = vec4(1.0,0.95,0.75, 0.2*pow(1.0-d,1.5)); }' });
  function shine(p, k) { // the lights sit high and behind real headlights, so they fall on the kart itself and the road just in front as well as far ahead
    let near = null, best = 900; for (const o of karts.values()) if (o !== k) { const dx = o.x - k.x, dz = o.z - k.z, d = Math.hypot(dx, dz); if (d < best && dx*Math.cos(k.a) + dz*Math.sin(k.a) > -60) { best = d; near = o; } }
    [k, near].forEach((o, i) => { const l = spots[i]; if (!o) { l.intensity = 0; return; } const a = o.a + (o.slide || 0), c = Math.cos(a), n = Math.sin(a); l.position.set(o.x - c*150, o.y + 210, o.z - n*150); l.target.position.set(o.x + c*430, o.y - 10, o.z + n*430); l.target.updateMatrixWorld(); l.intensity = i ? 0.35*(1 - best/900) : 0.85; });
  }
  const LAMPS = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  function makeKart(p) {
    const c = hex(p.colour), dark = mixC(c, C(0,0,0), 0.35), b = new Batch(), black = hex('#22262b'), skin = hex('#ffd2a6');
    const model = models.kart, char = models.chars[p.driver] || null;
    if (!model) {
    b.add(box, c, 0, 11, 0, { s: [50, 9, 26] }); b.add(box, c, 19, 14, 0, { s: [20, 7, 18], rz: -0.25 }); b.add(box, dark, 0, 8, 0, { s: [30, 7, 38] }); b.add(box, black, 27, 7, 0, { s: [6, 6, 38] });
    b.add(box, black, -12, 20, 0, { s: [6, 20, 20], rz: 0.15 }); b.add(box, c, -27, 27, 0, { s: [10, 3, 42] }); for (const s of [-1, 1]) { b.add(box, dark, -26, 20, s*14, { s: [4, 14, 3] }); b.add(tube, hex('#9aa3ad'), -29, 13, s*7, { s: [3.5, 12, 3.5], rz: Math.PI/2 }); }
    }
    if (!char) {
    b.add(blob, mixC(c, C(1,1,1), 0.25), -2, 25, 0, { s: [9, 12, 11] }); b.add(blob, skin, -1, 43, 0, { s: [11, 11, 11] }); b.add(new THREE.SphereGeometry(1, 14, 8, 0, 6.3, 0, 1.75), c, -2, 44, 0, { s: [13.5, 13.5, 13.5], rz: 0.25 }); b.add(box, C(1,1,1), -3, 57, 0, { s: [18, 2.5, 5], rz: 0.1 });
    for (const s of [-1, 1]) { b.add(ball, black, 9.2, 42, s*4, { s: [1.8, 2.6, 1.8] }); b.add(blob, skin, 9, 25, s*9, { s: [4, 4, 4] }); } b.add(tube, black, 13, 24, 0, { s: [8, 2, 8], rz: 1.1 });
    }
    const wheel = one(w => { w.add(tube, black, 0, 0, 0, { s: [9, 8, 9], rx: Math.PI/2 }); w.add(box, hex('#e0e4e8'), 0, 0, 0, { s: [10, 4, 9] }); }).mesh(flat);
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body); if (b.pos.length) body.add(b.mesh(flat));
    const seat = model ? model.getObjectByName('Seat').position.toArray() : [-4, 20, 0], parts = [];
    if (model) parts.push({ from: model.getObjectByName('Body') }); if (char) parts.push({ from: char, at: seat }); if (parts.length) body.add(bake(parts, c, shiny));
    const wheels = model ? ['WheelFR', 'WheelFL', 'WheelBR', 'WheelBL'].map(n => { const o = model.getObjectByName(n), m = bake([{ from: o }], c, shiny); m.rotation.order = 'YXZ'; m.position.copy(o.position); body.add(m); return m; })
      : [[17, 19], [17, -19], [-18, 20], [-18, -20]].map(([x, z]) => { const m = new THREE.Mesh(wheel.geometry, flat); m.rotation.order = 'YXZ'; m.position.set(x, 9, z); body.add(m); return m; });
    const flames = [-7, 7].map(z => { const m = new THREE.Mesh(cone, glow('#ff9800')); m.rotation.z = Math.PI/2; m.position.set(model ? -50 : -42, 13, z); body.add(m); return m; });
    const sparks = [-20, 20].map(z => { const m = new THREE.Mesh(ball, glow('#ffffff')); m.position.set(-28, 5, z); body.add(m); return m; });
    if (night) { // headlights you can see, and red lights at the back
      body.add(one(b => { for (const s of [-10, 10]) { b.add(ball, hex('#fff7d0'), model ? 38 : 30, 15, s, { s: [4, 4, 4] }); b.add(ball, hex('#ff3b30'), model ? -40 : -31, 18, s*1.3, { s: [2, 3, 4] }); } }).mesh(LAMPS)); // all four in one shape
      const beam = new THREE.Mesh(BEAM, BEAM_LIGHT); root.beam = beam; beam.position.set(36, 13, 0); root.add(beam);
    }
    const shield = new THREE.Mesh(blob, new THREE.MeshLambertMaterial({ color: '#7fe3ff', transparent: true, opacity: 0.35, depthWrite: false })); shield.scale.set(42, 40, 42); shield.position.y = 24; root.add(shield);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); shadow.rotation.x = -Math.PI/2; scene.add(shadow);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: textPlane((k => k ? k + ' ' : '')(p.badge) + p.name, 320, 64, '800 38px system-ui', '#fff', p.colour), depthWrite: false })); tag.scale.set(105, 21, 1); scene.add(tag);
    scene.add(root);
    return { root, body, wheels, flames, sparks, shield, shadow, tag, size: 1, roll: 0, pitch: 0, trick: 0, cam: null, cy: null, ch: null };
  }
  // ---- Crashes: a star flash, flying sparks, and both karts rock ----
  const bits = [], BITS = 160, bitMesh = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ fog: false }), BITS), bitColours = ['#ffe98a', '#ffc21a', '#ff7a1a'].map(hex); bitMesh.frustumCulled = false; for (let i = 0; i < BITS; i++) { bitMesh.setMatrixAt(i, hide); bitMesh.setColorAt(i, bitColours[0]); } scene.add(bitMesh);
  const starPic = (() => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128; for (const [r, f] of [[62, '#ff8a1f'], [50, '#ffd23f'], [30, '#ffffff']]) { g.fillStyle = f; g.beginPath(); for (let i = 0; i < 18; i++) { const a = i*Math.PI/9, q = i % 2 ? r*0.55 : r; g.lineTo(64 + Math.cos(a)*q, 64 + Math.sin(a)*q); } g.fill(); } return new THREE.CanvasTexture(c); })();
  const flashes = Array.from({ length: 8 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starPic, transparent: true, depthWrite: false, fog: false })); s.visible = false; s.left = 0; scene.add(s); return s; });
  const TILT = new THREE.Quaternion(), AXIS = new THREE.Vector3(0, 0, 1), LONG = new THREE.Vector3();
  let lastBump = null, nextFlash = 0;
  function crash({ at: [x, z, y], power, a, b }) {
    if (power > 0.33) { const f = flashes[nextFlash++ % flashes.length]; f.left = 0.2; f.power = power; f.spot = [x, y + 26, z]; f.go = [karts.get(a), karts.get(b)].filter(k => k); f.material.rotation = Math.random()*6; }
    for (let i = 0; i < 6 + power*16; i++) { if (bits.length >= BITS) bits.shift(); const d = Math.random()*6.28, v = 60 + Math.random()*170*(0.5 + power); bits.push({ x, y: y + 18, z, vx: Math.cos(d)*v, vz: Math.sin(d)*v, vy: 90 + Math.random()*170, d, floor: y + 2, life: 0.35 + Math.random()*0.35, c: bitColours[i % 3] }); }
    const ka = karts.get(a), kb = karts.get(b), from = (k, o) => { if (k && o) k.hit = { t: 0, power, side: Math.sign((o.z - k.z)*Math.cos(k.a) - (o.x - k.x)*Math.sin(k.a)) || 1 }; }; from(ka, kb); from(kb, ka);
    for (const k of [ka, kb]) if (k) for (const e of bits.slice(-Math.floor(6 + power*16))) { e.vx += Math.cos(k.a)*(k.v || 0)*0.45; e.vz += Math.sin(k.a)*(k.v || 0)*0.45; } // carried along with the karts
  }
  function crashes(dt) {
    const list = S.bumps || [], top = list.reduce((m, b) => Math.max(m, b.id), 0);
    if (lastBump === null || top && top < lastBump - 50) lastBump = top; // just opened the page, or the game was restarted
    for (const b of list) if (b.id > lastBump) crash(b); lastBump = Math.max(lastBump, top);
    for (const f of flashes) { f.left -= dt; f.visible = f.left > 0; if (f.visible) { for (const k of f.go) { f.spot[0] += Math.cos(k.a)*k.v*dt/f.go.length; f.spot[2] += Math.sin(k.a)*k.v*dt/f.go.length; } const t = 1 - f.left/0.2, s = (20 + 32*f.power)*(0.5 + 0.7*Math.sqrt(t)); f.scale.set(s, s, 1); f.material.opacity = Math.min(1, 2.2*(1 - t)); } }
    for (const e of bits) { e.life -= dt; e.vy -= 620*dt; e.x += e.vx*dt; e.y += e.vy*dt; e.z += e.vz*dt; if (e.y < e.floor) { e.y = e.floor; e.vy *= -0.5; } }
    for (let i = bits.length - 1; i >= 0; i--) if (bits[i].life <= 0) bits.splice(i, 1);
    bitMesh.count = bits.length; bitMesh.visible = bits.length > 0; if (!bits.length) return;
    for (let i = 0; i < bits.length; i++) { const e = bits[i], s = Math.min(1, e.life*4)*1.8, lean = Math.atan2(e.vy, 160); bitMesh.setMatrixAt(i, M.compose(V3.set(e.x, e.y, e.z), Q.setFromAxisAngle(UP, -e.d).multiply(TILT.setFromAxisAngle(AXIS, lean)), LONG.set(s*4.5, s, s))); bitMesh.setColorAt(i, e.c); }
    bitMesh.instanceMatrix.needsUpdate = true; if (bitMesh.instanceColor) bitMesh.instanceColor.needsUpdate = true;
  }
  // ---- Smoke from drifting, dust on rough roads, splashes in the water, and fireworks for everyone who finishes ----
  const pool = (n, geo, look) => { const im = new THREE.InstancedMesh(geo, look, n); im.frustumCulled = false; im.max = n; im.list = []; for (let i = 0; i < n; i++) { im.setMatrixAt(i, hide); im.setColorAt(i, white); } im.count = 0; scene.add(im); return im; };
  const smoke = pool(200, ball, new THREE.MeshLambertMaterial({ emissive: night ? '#2c3452' : '#3c3c3c' })), bangs = pool(320, ball, new THREE.MeshBasicMaterial({ fog: false })), SMOKE = ['#f4f6fa', '#bfeeff', '#ffd6a0'].map(hex), FIRE = hex('#ffc46a'), DROP = hex(map.theme === 'candy' ? '#8a5230' : '#e4f7ff'), DUST = mixC(dirt[0], white, 0.3), SPARKLE = ['#ff5a7a', '#ffe04a', '#5fd3ff', '#8be36b', '#c78bff', '#ffffff'].map(hex);
  const send1 = (im, e) => { if (im.list.length >= im.max) im.list.shift(); im.list.push(e); };
  function flow(im, dt, size) { const L = im.list; for (let i = L.length - 1; i >= 0; i--) { const e = L[i]; e.t += dt/e.life; if (e.t >= 1) { L.splice(i, 1); continue; } const slow = Math.exp(-e.drag*dt); e.vx *= slow; e.vz *= slow; e.vy = e.vy*slow - e.fall*dt; e.x += e.vx*dt; e.y += e.vy*dt; e.z += e.vz*dt; }
    im.count = L.length; im.visible = L.length > 0; if (!L.length) return; for (let i = 0; i < L.length; i++) { const e = L[i], s = e.size*size(e.t); im.setMatrixAt(i, M.makeScale(s, s, s).setPosition(e.x, e.y, e.z)); im.setColorAt(i, e.c); } im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true; }
  function trails(dt) {
    if (S.phase === 'race') for (const p of S.players) { const k = karts.get(p.colour); if (!watch.some(o => Math.abs(o.x - p.x) < 1500 && Math.abs(o.y - p.y) < 1500)) continue;
      const a = k.a + (k.slide || 0), c = Math.cos(a), n = Math.sin(a), rough = !p.air && p.v > 120 && map.paths[p.path].track[p.idx].rough, bit = (colour, size, life, up = 24) => { const s = Math.random() < 0.5 ? -1 : 1; send1(smoke, { x: k.x - (c*26 + n*s*17)*k.size, y: k.y + 5, z: k.z - (n*26 - c*s*17)*k.size, vx: Math.cos(k.a)*p.v*0.3 + (Math.random() - 0.5)*50, vy: up + Math.random()*20, vz: Math.sin(k.a)*p.v*0.3 + (Math.random() - 0.5)*50, drag: 3, fall: 0, t: 0, life, size: size*k.size, c: colour }); };
      k.puff = (k.puff || 0) + dt; if (k.puff > 0.045) { k.puff = 0; if (p.drift) bit(SMOKE[p.charge] || SMOKE[0], 8, 0.5); else if (rough) bit(DUST, 9, 0.6); else if (p.boost) bit(FIRE, 6, 0.3); }
      if (k.flew && !p.air && !p.fall) for (let i = 0; i < 9; i++) bit(map.theme === 'christmas' ? white : SMOKE[0], 8, 0.45, 14); k.flew = p.air; // a puff on landing
      if (!p.fall) k.wet = false; else if (!k.wet && solid && !canyon && !theme.flat && k.y < SEA + 14) { k.wet = true; for (let i = 0; i < 26; i++) { const d = Math.random()*6.28, v = 40 + Math.random()*110; send1(smoke, { x: k.x + Math.cos(d)*14, y: SEA + 4, z: k.z + Math.sin(d)*14, vx: Math.cos(d)*v, vy: 170 + Math.random()*190, vz: Math.sin(d)*v, drag: 0.4, fall: 520, t: 0, life: 0.9, size: 5 + Math.random()*5, c: DROP }); } } }
    flow(smoke, dt, t => (0.6 + t*1.1)*(1 - t*t*t));
  }
  const cheers = new Map(); let nextBang = 0;
  function bang(x, y, z, k = 1) { const c = SPARKLE[Math.floor(Math.random()*6)], d = Math.random() < 0.5 ? white : c; for (let i = 0; i < 34; i++) { const h = Math.random()*2 - 1, a = Math.random()*6.28, r = Math.sqrt(1 - h*h), v = (190 + Math.random()*50)*k; send1(bangs, { x, y, z, vx: Math.cos(a)*r*v, vy: h*v + 40, vz: Math.sin(a)*r*v, drag: 1.5, fall: 90, t: 0, life: 1 + Math.random()*0.5, size: 7*k, c: i % 3 ? c : d }); } }
  function party(dt) {
    if (S.phase === 'countdown' || S.phase === 'lobby') cheers.clear(); nextBang -= dt;
    if (S.phase === 'race') for (const p of S.players) if (!p.bot && p.finished !== null && !cheers.has(p.colour)) cheers.set(p.colour, clock + 7);
    if (nextBang <= 0) { nextBang = 0.42; if (S.phase === 'podium') { const b = T[mod(-5)], f = -(60 + Math.random()*160), o = (Math.random() - 0.5)*520; bang(b.x + Math.cos(b.d)*f - Math.sin(b.d)*o, b.h + 150 + Math.random()*70, b.y + Math.sin(b.d)*f + Math.cos(b.d)*o, 0.45); }
      else for (const [c, until] of cheers) { const k = karts.get(c); if (!k || clock > until) continue; const f = 650 + Math.random()*350, o = (Math.random() - 0.5)*760; bang(k.x + Math.cos(k.a)*f - Math.sin(k.a)*o, k.y + 270 + Math.random()*170, k.z + Math.sin(k.a)*f + Math.cos(k.a)*o); } }
    flow(bangs, dt, t => 1 - t*t);
  }
  let S = null, clock = 0;
  function update(state, dt) { // move everything on by one frame
    S = state; clock += dt;
    for (const [c, k] of karts) if (!S.players.some(p => p.colour === c && p.name === k.name && p.driver === k.driver && p.badge === k.badge)) { scene.remove(k.root, k.shadow, k.tag); karts.delete(c); }
    for (const p of S.players) {
      let k = karts.get(p.colour); if (k && k.root.beam) k.root.beam.visible = true; if (!k) { k = makeKart(p); karts.made++; k.name = p.name; k.driver = p.driver; k.badge = p.badge; karts.set(p.colour, k); }
      const moving = S.phase === 'race';
      if (k.x === undefined || Math.hypot(k.x - p.x, k.z - p.y) > 350) { k.x = p.x; k.z = p.y; k.y = p.h; k.a = p.a; k.cam = null; }
      if (moving) { k.a += p.turn*dt; k.x += (Math.cos(p.a)*p.v + (p.kx || 0))*dt; k.z += (Math.sin(p.a)*p.v + (p.ky || 0))*dt; k.y += p.vh*dt; } // keep rolling between updates, then correct gently
      const pull = 1 - Math.exp(-(moving ? 22 : 10)*dt); k.x += (p.x - k.x)*pull; k.z += (p.y - k.z)*pull; k.a += wrapA(p.a - k.a)*pull; k.y += (p.h - k.y)*(1 - Math.exp(-30*dt));
      const ease = 1 - Math.exp(-9*dt), W0 = map.paths[p.path], T0 = W0.track[p.idx], T1 = W0.track[(p.idx+1) % W0.N], slope = p.air ? Math.atan2(p.vh, Math.max(200, p.v))*0.6 : T1.gap ? 0 : Math.atan2(T1.h - T0.h, map.step);
      k.size += (p.size - k.size)*ease; k.roll += ((p.drift ? p.drift*0.12 : p.steer*0.1) - k.roll)*ease; k.pitch += (slope - k.pitch)*ease; k.slide = (k.slide || 0) + ((p.drift ? p.drift*0.42 : 0) - (k.slide || 0))*ease;
      k.v = p.v; let rock = 0; if (k.hit) { k.hit.t += dt; rock = Math.sin(k.hit.t*15)*Math.exp(-5*k.hit.t)*k.hit.power*k.hit.side; if (k.hit.t > 1) k.hit = null; }
      k.trick = p.trick ? Math.min(1, k.trick + dt*1.8) : 0;
      k.root.position.set(k.x, k.y + (p.spin > 0 ? Math.sin(p.spin*3)*8 : 0), k.z); k.root.rotation.set(0, -(k.a + k.slide) - p.spin*11 + k.trick*Math.PI*2, 0); k.root.scale.setScalar(k.size);
      k.body.rotation.set(k.roll - rock*0.55, rock*0.3, k.pitch + (p.trick ? Math.sin(k.trick*Math.PI)*0.5 : 0), 'YZX');
      k.wheels.forEach((w, i) => { w.rotation.y = i < 2 ? -p.steer*0.45 : 0; w.rotation.z -= p.v*dt/9; });
      const flick = 0.75 + Math.random()*0.5; k.flames.forEach(f => { f.visible = p.boost; f.scale.set(6*flick, 34*flick, 6*flick); });
      k.sparks.forEach(s => { s.visible = !!p.drift; s.material.color.set(['#ffffff', '#29d3ff', '#ff9800'][p.charge]); const z = (3 + p.charge*2.5)*(0.6 + Math.random()); s.scale.set(z*1.6, z, z); });
      k.shield.visible = p.shield; k.shield.rotation.y = clock*2;
      k.shadow.visible = p.g > -500; k.shadow.position.set(k.x, (p.air ? p.g : k.y) + 1.5, k.z); k.shadow.scale.setScalar(27*k.size * (p.air ? 0.8 : 1)); k.tag.position.set(k.x, k.y + 82*k.size, k.z);
    }
    watch = S.phase === 'lobby' ? [] : S.players.filter(p => !p.bot); TICK.value = clock;
    trails(dt); party(dt); crashes(dt); moveHazards(S.hazards, dt); moveBarriers(S.gates, dt, clock);
    lay(coins, map.coins, 24, clock*3, new Set(S.coinsOff)); lay(gifts, map.boxes, 32 + Math.sin(clock*2)*4, clock*1.4, new Set(S.boxesOff));
    lay(slicks, S.slicks, 0, 0); lay(balls, S.balls, 6, clock*9); lay(pies, S.pies, 0, clock*6);
    for (const f of movers) f(clock, S, dt);
    if (startLights) { const on = S.phase === 'countdown' ? Math.min(5, Math.floor((3.4 - S.clock)/0.6) + 1) : 0; startLights.forEach((l, k) => l.material.color.set(S.phase === 'race' && S.raceTime < 2.5 ? '#3dff6a' : k < on ? '#ff2a1c' : '#4a1512')); }
    padMat.color.setScalar(0.8 + 0.2*Math.sin(clock*9)); if (sea && map.theme === 'beach') sea.position.y = SEA + Math.sin(clock*0.8)*2.5;
  }
  const camera = new THREE.PerspectiveCamera(60, 1, 6, 9000), look = new THREE.Vector3();
  const place = (x, y, w, h) => { const top = canvas.height - y - h; renderer.setViewport(x, top, w, h); renderer.setScissor(x, top, w, h); }; // picture units from the top left, in canvas pixels
  function draw(x, y, w, h) {
    place(x, y, w, h);
    camera.aspect = w/h; camera.updateProjectionMatrix(); dome.position.copy(camera.position); if (day) day.position.copy(camera.position).add(V3.set(2300, 1500, 1700)); if (moon) moon.position.copy(camera.position).add(V3.set(2600, 1750, -2700)); if (stars) stars.position.copy(camera.position);
    if (snow) snow.position.copy(camera.position);
    renderer.clear(); renderer.render(scene, camera);
  }
  let sight = 4600, known = 0; // sight: how far away little things are drawn
  const see = far => { sight = far; };
  // Draws everything there is once, in a tiny corner. Otherwise the graphics card gets each thing ready the first time it comes into view, and the race stutters
  function warm() { const back = []; scene.traverse(o => { back.push([o, o.visible, o.frustumCulled, o.count]); o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !o.count) o.count = 1; }); camera.position.set(W/2, 900, H/2); camera.lookAt(W/2, 0, H/2 - 900); draw(0, 0, 4, 4); for (const [o, v, f, c] of back) { o.visible = v; o.frustumCulled = f; if (o.isInstancedMesh) o.count = c; } }
  function behind(p, x, y, w, h, dt) {
    const k = karts.get(p.colour); if (!k) return;
    const tall = w/h < 1.2, big = 1 + (k.size - 1)*0.55, dist = (tall ? 165 : 140)*big, ease = 1 - Math.exp(-7*dt);
    if (k.cam === null) { k.cam = k.a; k.cy = k.y; k.fov = 60; }
    k.cam += wrapA(k.a + k.slide*0.35 - k.cam)*ease; k.cy += (Math.max(k.y, solid ? (canyon ? -90 : SEA - 10) : -260) - k.cy)*(1 - Math.exp(-(p.air ? 6 : 14)*dt));
    k.fov += ((tall ? 74 : 60) + (p.boost ? 11 : 0) - k.fov)*(1 - Math.exp(-5*dt)); camera.fov = k.fov;
    camera.position.set(k.x - Math.cos(k.cam)*dist, k.cy + 78*big, k.z - Math.sin(k.cam)*dist); look.set(k.x + Math.cos(k.cam)*110, k.cy + 26*big, k.z + Math.sin(k.cam)*110);
    if (k.hit) camera.position.y += Math.sin(k.hit.t*45)*Math.exp(-8*k.hit.t)*k.hit.power*7;
    camera.lookAt(look); for (const f of flashes) if (f.visible) f.position.set(...f.spot).add(V3.copy(camera.position).sub(f.position).setLength(46)); // in front of the karts
    for (const o of karts.values()) { // keep this person's view clear: hide signs and karts between the camera and them
      const dx = o.x - k.x, dz = o.z - k.z, ahead = dx*Math.cos(k.cam) + dz*Math.sin(k.cam), side = Math.abs(dz*Math.cos(k.cam) - dx*Math.sin(k.cam)), size = Math.min(84, 26 + Math.max(0, ahead)*0.14);
      o.root.visible = o === k || ahead > -30 || side > 75 + (o.size - 1)*40; o.tag.visible = o !== k && ahead > 45; o.ground = o.shadow.visible; o.shadow.visible = o.ground && o.root.visible; o.tag.scale.set(size*1.25, size/4, 1); o.tag.position.y = o.y + 68*o.size + size*0.12;
    }
    const hid = hazards.filter(z => { const dx = z.root.position.x - k.x, dz = z.root.position.z - k.z, ahead = dx*Math.cos(k.cam) + dz*Math.sin(k.cam); return z.root.visible && ahead < -25 && ahead > -dist - 60 && Math.abs(dz*Math.cos(k.cam) - dx*Math.sin(k.cam)) < z.R + 45; }); // nor hazards you have just passed
    for (const z of hid) z.root.visible = false;
    if (night) shine(p, k);
    for (const o of small) { const b = o.geometry.boundingSphere, c = b.center; o.visible = Math.hypot(c.x - camera.position.x, c.z - camera.position.z) - b.radius < sight; }
    draw(x, y, w, h); for (const o of small) o.visible = true; for (const z of hid) z.root.visible = true; for (const o of karts.values()) { o.root.visible = true; o.shadow.visible = o.ground; }
  }
  // ---- The podium, on the road just before the finish line. places is everyone in order; for teams, the winners come first ----
  let stage = null;
  function podium(places, winners, x, y, w, h) {
    const base = T[mod(-5)], d = base.d, spot = (off, on, up) => [base.x - Math.sin(d)*off - Math.cos(d)*on, base.h + up, base.y + Math.cos(d)*off - Math.sin(d)*on];
    const steps = winners ? winners : 3, blocks = winners ? [[0, winners*58 + 8, 44]] : [[0, 70, 58], [-72, 70, 38], [72, 70, 22]];
    if (!stage) {
      stage = new THREE.Group(); const b = new Batch(), tint = ['#ffd23f', '#dfe7ef', '#e8a05c'];
      blocks.forEach(([off, wide, up], i) => { if (i >= places.length) return; const p = spot(off, 0, up/2), c = hex(tint[i]); b.add(box, c, ...p, { s: [84, up, wide], ry: -d }); const q = spot(off, 0, up); b.add(box, mixC(c, white, 0.5), q[0], q[1] + 1, q[2], { s: [88, 4, wide + 3], ry: -d });
        if (!winners) { const n = new THREE.Mesh(new THREE.PlaneGeometry(up*0.8, up*0.8), new THREE.MeshBasicMaterial({ map: textPlane(String(i + 1), 128, 128, '900 104px system-ui', '#fff'), transparent: true })), f = spot(off, 43.5, up*0.46); n.position.set(...f); n.rotation.y = -d - Math.PI/2; stage.add(n); } });
      stage.add(b.mesh(flat)); scene.add(stage);
    }
    const side = winners ? [[-150, 0], [150, 0], [-150, 74], [150, 74]] : [[-132, 0], [132, 0], [-150, 74], [150, 74], [174, 0]];
    for (const k of karts.values()) k.root.visible = k.tag.visible = k.shadow.visible = false;
    places.forEach((p, i) => { const k = karts.get(p.colour); if (!k) return; const up = i < steps, [off, on, high] = up ? (winners ? [(i - (winners - 1)/2)*58, 0, 46] : [blocks[i][0], 0, blocks[i][2] + 2]) : [...(side[i - steps] || [0, 150]), 0];
      const hop = up && (winners || i === 0) ? Math.abs(Math.sin(clock*4 + i))*12 : 0, q = spot(off, on, high + hop);
      k.root.visible = k.tag.visible = true; k.shield.visible = false; if (k.root.beam) k.root.beam.visible = false; k.flames.forEach(f => f.visible = false); k.sparks.forEach(f => f.visible = false); k.root.scale.setScalar(1); k.body.rotation.set(0, 0, 0);
      k.root.position.set(...q); k.root.rotation.set(0, -(d + Math.PI) + Math.sin(clock*1.6 + i)*(up ? 0.35 : 0.12), 0); k.tag.position.set(q[0], base.h + high + 82, q[2]); k.tag.scale.set(62, 12.4, 1); });
    if (night) { const from = spot(0, 420, 330); spots[0].position.set(...from); spots[0].target.position.set(...spot(0, 0, 30)); spots[0].target.updateMatrixWorld(); spots[0].intensity = 0.55; spots[1].intensity = 0; } // a stage light
    const sway = Math.sin(clock*0.35)*40, c = spot(sway, 330, 120), l = spot(0, 0, 58); camera.fov = 48; camera.position.set(...c); camera.lookAt(look.set(...l)); draw(x, y, w, h);
  }
  function orbit(x, y, w, h) { const a = clock*0.06, big = field && !fog, far = scene.fog.far; if (big) { scene.fog.far = 15000; camera.far = 20000; dome.scale.setScalar(3); } camera.fov = 50; camera.position.set(W/2 + Math.cos(a)*W*(big ? 0.42 : 0.48), big ? 3000 : 1150*map.zoom/3, H/2 + Math.sin(a)*H*(big ? 0.62 : 0.7)); camera.lookAt(look.set(W/2, 0, H/2)); draw(x, y, w, h); if (big) { scene.fog.far = far; camera.far = 9000; dome.scale.setScalar(1); } }
  return { update, behind, see, warm: () => { if (known !== karts.made) { known = karts.made; warm(); } }, orbit, podium, renderer, hearJets: f => { onJet = f; }, dispose: () => { renderer.dispose(); renderer.forceContextLoss(); }, size: (w, h) => renderer.setSize(w, h, false) };
}
