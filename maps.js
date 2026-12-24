// Race maps. Points are [x, y, height]: x and y are on the TV's 1600 x 900 picture, height is in world units.
// Everything placed on a map uses the same picture positions, so it is easy to read off the TV.
// zoom is how big the map is: a bigger number makes every lap longer. boxes are rows of presents across the road.
import CIRCUITS from './circuits.js'; // the shapes of the four maps based on real race tracks
const STEP = 20;   // world units between track samples
const HALF = 130;  // half the road's width, in world units
const EDGE = 55;   // drivable shoulder beside the road

// routes are second roads. Each leaves the main road at "from" and joins it again at "to", passing through points [x, y, height].
//   rough: how fast you can go on it (0.75 = three quarters of full speed). A boost ignores that, so shortcuts are worth saving one for.
//   gate: barriers at the fork let you go one way for a while, then the other. every: seconds each way is open, warn: seconds of
//     flashing first, main: what the sign calls the main road. lift: a drawbridge on the second road, which rises while that road is shut.
//   half: half its width. Ramps, pads, boxes and coins work just as they do on the main road.
// hazards move about on the road. move is how: "cross" goes from side to side, "roll" comes along the road towards you,
//   "swing" hangs over the road, "drop" falls from the sky where its shadow shows. route: 1 or 2 puts it on a second road.

// Four of the maps (the ones based on race tracks) take their road from circuits.json. On those, places are given as how far round
//   the lap they are (0 to 100), or how far along a second road. heights is a list of [how far round, height].
//   hills: the land rises with the road, so high roads are not bridges. tunnels: where the road goes through one.

const MAPS = {
  beach: {
    name: 'Coconut Bay', theme: 'beach', zoom: 3.6, laps: 3,
    points: [[560,802,0],[830,805,0],[1110,800,0],[1360,765,0],[1490,635,10],[1475,480,20],[1345,385,10],[1110,350,0],
      [925,335,10],[785,265,50],[755,160,100],[830,85,150],[950,78,195],[1045,165,235],[1075,345,240],[1040,505,180],
      [920,600,100],[740,612,50],[600,540,40],[525,400,40],[465,235,35],[350,125,25],[210,130,20],[125,265,15],
      [115,465,10],[140,650,5],[255,770,0],[400,802,0]],
    // A ramp ends at "at". gap is how many samples of road are missing after it (0 = just a jump).
    ramps: [{ at: [118,400], len: 9, rise: 50, gap: 14 }, { at: [508,350], len: 8, rise: 45, gap: 0 }],
    // Raised platforms over part of the road: lo and hi run from -1 (left edge) to 1 (right edge).
    decks: [{ from: [880,805], to: [1180,795], lo: -1, hi: -0.15, rise: 60, ramp: 9 }],
    boxes: [[1430,720],[830,612]],
    pads: [{ at: [1000,570], lo: -0.5, hi: 0.5 }, { at: [1240,366], lo: 0.1, hi: 0.9 }, { at: [180,150], lo: -0.5, hi: 0.5 }, { at: [118,520], lo: -0.5, hi: 0.5 }, { at: [150,650], lo: -0.5, hi: 0.5 }],
    // Coin lines: where they start, how many, and how far across the road
    coins: [{ at: [960,803], n: 6, off: -0.55 }, { at: [1488,600], n: 5, off: 0.5 }, { at: [1200,362], n: 5, off: -0.4 }, { at: [860,82], n: 6, off: 0.5 },
      { at: [1072,300], n: 6, off: 0 }, { at: [690,600], n: 5, off: -0.5 }, { at: [380,140], n: 5, off: 0.4 }, { at: [125,560], n: 5, off: 0 }],
    routes: [
      { name: 'Soft sand', icon: '🏝️', rough: 0.5, half: 105, from: [1235,790], to: [1160,358], points: [[1322,715,6],[1345,610,10],[1310,505,14],[1245,425,10]], boxes: [[1340,590]], coins: [{ at: [1340,640], n: 4, off: 0 }] },
      { name: 'Treetop bridge', icon: '🌴', half: 95, from: [430,190], to: [335,793], points: [[345,215,70],[283,285,130],[262,385,150],[252,490,110],[246,595,40],[268,700,10]], ramps: [{ at: [258,430], len: 8, rise: 45, gap: 11 }], coins: [{ at: [290,270], n: 6, off: 0 }, { at: [247,570], n: 5, off: 0 }] }],
    hazards: [{ kind: 'crab', move: 'cross', at: [1000,585], n: 3, time: 5 }, { kind: 'crab', move: 'cross', at: [270,118], n: 3, time: 6 }, { kind: 'beachball', move: 'roll', at: [1480,500], to: [1470,680], n: 1, time: 6 }, { kind: 'crab', move: 'cross', at: [249,545], n: 1, time: 4, route: 2 }],
    items: { ball: ['🏐', 'Beach ball'], slick: ['🍦', 'Ice cream'] }, icon: '🏖️', fall: 'Splash!',
  },
  canyon: {
    name: 'Red Rock Canyon', theme: 'canyon', zoom: 3.6, laps: 4,
    points: [[1482,500,10],[1480,330,40],[1400,175,90],[1230,105,130],[1010,100,140],[800,100,140],[590,100,130],[390,100,110],[210,150,80],[115,300,50],
      [115,480,25],[200,620,10],[350,650,10],[480,560,15],[600,455,25],[720,360,30],[880,320,20],[1020,390,10],[1080,540,0],[1130,690,0],[1260,785,0],[1410,745,0],[1478,640,0]],
    ramps: [{ at: [860,100], len: 9, rise: 50, gap: 15 }, { at: [545,503], len: 9, rise: 50, gap: 13 }],
    decks: [],
    boxes: [[360,105],[1085,560]],
    pads: [{ at: [1090,101], lo: -0.5, hi: 0.5 }, { at: [115,400], lo: -0.9, hi: -0.1 }],
    coins: [{ at: [1481,420], n: 5, off: -0.5 }, { at: [1180,102], n: 5, off: 0.5 }, { at: [640,100], n: 6, off: -0.4 }, { at: [150,220], n: 5, off: 0.5 }, { at: [115,470], n: 5, off: 0 },
      { at: [690,383], n: 5, off: 0.4 }, { at: [1190,745], n: 6, off: -0.4 }],
    routes: [
      { name: 'Old mine', icon: '⛏️', rough: 0.55, half: 105, tunnel: true, from: [560,100], to: [452,588], points: [[425,165,90],[328,250,60],[287,350,35],[287,450,20],[303,535,14],[362,592,12]], boxes: [[300,310]], coins: [{ at: [286,400], n: 5, off: 0 }] },
      { name: 'Eagle ridge', icon: '🦅', half: 95, gate: { every: 12, warn: 3, main: '🏜️ Canyon floor' }, lift: { at: [1045,259], len: 14 }, from: [850,322], to: [1448,705], points: [[980,268,80],[1110,255,150],[1230,320,180],[1290,440,170],[1296,560,120],[1300,655,50],[1348,724,20]], ramps: [{ at: [1290,425], len: 8, rise: 45, gap: 12 }], boxes: [[1190,290]], coins: [{ at: [930,284], n: 3, off: 0 }, { at: [1300,600], n: 5, off: 0 }] }],
    hazards: [{ kind: 'boulder', move: 'roll', at: [1360,150], to: [1482,400], n: 1, time: 6 }, { kind: 'rockfall', move: 'drop', at: [120,290], len: 22, n: 3, time: 4.5 }, { kind: 'boulder', move: 'cross', at: [1100,600], n: 2, time: 5 }, { kind: 'rockfall', move: 'drop', at: [1300,625], len: 14, n: 1, time: 4, route: 2 }],
    items: { ball: ['🪨', 'Boulder'], slick: ['🛢️', 'Oil'] }, icon: '🏜️', fall: 'Into the canyon!',
  },
  candy: {
    name: 'Gumdrop Valley', theme: 'candy', zoom: 3.6, laps: 3, sheds: [[335,793],[500,766]], // the road goes through a giant cake
    points: [[1490,500,0],[1482,660,0],[1375,785,20],[1200,800,60],[1050,715,120],[915,575,195],[800,450,240],[685,325,215],[555,190,150],[390,105,90],[215,135,50],[115,280,25],
      [110,450,10],[118,630,0],[215,765,0],[385,800,0],[550,735,0],[680,595,0],[800,450,0],[920,305,5],[1050,170,20],[1220,100,30],[1390,145,20],[1482,310,5]],
    ramps: [{ at: [111,430], len: 9, rise: 50, gap: 13 }, { at: [885,345], len: 8, rise: 40, gap: 0 }],
    decks: [{ from: [1489,520], to: [1450,715], lo: 0.2, hi: 1, rise: 60, ramp: 9 }],
    boxes: [[1290,803],[285,792]],
    pads: [{ at: [980,645], lo: -0.5, hi: 0.5 }, { at: [600,690], lo: -0.9, hi: -0.1 }],
    coins: [{ at: [1488,565], n: 6, off: 0.6 }, { at: [1130,770], n: 5, off: -0.5 }, { at: [860,515], n: 6, off: 0 }, { at: [620,257], n: 5, off: 0.5 }, { at: [120,600], n: 5, off: 0 },
      { at: [430,795], n: 5, off: -0.5 }, { at: [740,522], n: 6, off: 0.4 }, { at: [1440,210], n: 5, off: -0.4 }],
    routes: [
      { name: 'Fudge track', icon: '🍫', rough: 0.76, half: 105, from: [960,255], to: [1488,470], points: [[1065,212,10],[1175,222,18],[1280,270,16],[1365,345,10],[1435,415,5]], coins: [{ at: [1150,218], n: 5, off: 0 }] },
      { name: 'Wafer bridge', icon: '🧇', half: 95, from: [113,545], to: [700,570], points: [[165,630,30],[262,655,90],[370,640,150],[480,652,140],[590,640,60]], ramps: [{ at: [400,641], len: 8, rise: 45, gap: 11 }], boxes: [[290,653]], coins: [{ at: [310,650], n: 5, off: 0 }, { at: [540,650], n: 5, off: 0 }] }],
    hazards: [{ kind: 'gumdrop', move: 'cross', at: [1375,785], n: 3, time: 5, hop: 45 }, { kind: 'lollipop', move: 'swing', at: [915,575], time: 3.4 }, { kind: 'gobstopper', move: 'roll', at: [215,135], to: [440,125], n: 1, time: 6 }, { kind: 'lollipop', move: 'swing', at: [790,462], time: 3.8 }, { kind: 'gumdrop', move: 'cross', at: [240,655], n: 1, time: 4, hop: 45, route: 2 }],
    items: { ball: ['🍬', 'Gobstopper'], slick: ['🍯', 'Syrup'] }, icon: '🍭', fall: 'Into the chocolate!',
  },
  space: {
    name: 'Starlight Loop', theme: 'space', zoom: 3.6, laps: 3, gravity: 0.6, sheds: [[655,811],[480,810]], // and here through a space station
    points: [[510,92,60],[700,90,60],[900,90,60],[1100,92,60],[1290,105,50],[1440,195,40],[1492,360,30],[1430,520,20],[1270,605,10],[1080,610,0],[895,605,0],[700,595,20],[540,510,70],
      [525,360,130],[640,260,180],[790,275,230],[880,400,262],[900,560,262],[860,715,190],[720,805,130],[520,812,100],[320,795,80],[175,715,70],[112,590,65],[107,440,60],[110,290,60],[180,155,60],[330,98,60]],
    ramps: [{ at: [980,91], len: 9, rise: 50, gap: 22 }, { at: [107,455], len: 8, rise: 50, gap: 20 }],
    decks: [{ from: [600,90], to: [810,90], lo: -1, hi: -0.2, rise: 60, ramp: 9 }],
    boxes: [[1470,270],[570,812]],
    pads: [{ at: [1370,565], lo: -0.5, hi: 0.5 }, { at: [890,470], lo: -0.5, hi: 0.5 }, { at: [122,625], lo: -0.5, hi: 0.5 }, { at: [165,175], lo: -0.5, hi: 0.5 }],
    coins: [{ at: [660,90], n: 7, off: -0.6 }, { at: [1490,340], n: 6, off: 0 }, { at: [1200,610], n: 6, off: 0.5 }, { at: [530,400], n: 5, off: -0.5 }, { at: [840,330], n: 5, off: 0.4 },
      { at: [420,805], n: 6, off: 0 }, { at: [200,150], n: 4, off: 0.5 }],
    routes: [
      { name: 'Asteroid dust', icon: '🪨', rough: 0.76, half: 105, from: [1235,98], to: [1080,610], points: [[1325,175,50],[1350,280,40],[1335,385,30],[1280,480,20],[1195,560,8]], boxes: [[1350,300]], coins: [{ at: [1330,400], n: 5, off: 0 }] },
      { name: 'Comet trail', icon: '☄️', half: 95, from: [350,798], to: [425,94], points: [[262,715,110],[243,600,170],[240,480,210],[245,360,190],[262,250,130],[312,160,80]], ramps: [{ at: [241,500], len: 8, rise: 45, gap: 16 }], pads: [{ at: [262,240], lo: -0.5, hi: 0.5 }], coins: [{ at: [250,640], n: 5, off: 0 }, { at: [246,350], n: 5, off: 0 }] }],
    hazards: [{ kind: 'meteor', move: 'drop', at: [1000,607], len: 26, n: 3, time: 4.5 }, { kind: 'ufo', move: 'cross', at: [440,812], n: 2, time: 6 }, { kind: 'ufo', move: 'cross', at: [720,265], n: 1, time: 5 }, { kind: 'ufo', move: 'cross', at: [252,670], n: 1, time: 4.5, route: 2 }],
    items: { ball: ['☄️', 'Meteor'], slick: ['👾', 'Alien slime'] }, icon: '🚀', fall: 'Lost in space!',
  },
  christmas: {
    name: 'Snowbell Village', theme: 'christmas', zoom: 3.6, laps: 3, rail: [112,505], // rail: where the toy train crosses the main road
    points: [[900,810,0],[690,812,0],[480,808,0],[275,775,0],[140,655,10],[110,480,30],[160,300,55],[295,160,70],[475,125,60],[615,215,45],[665,370,30],[725,520,15],[865,610,5],[1010,550,10],
      [1065,400,35],[1115,240,70],[1240,125,110],[1395,155,120],[1482,300,80],[1488,480,40],[1430,660,10],[1290,775,0],[1100,806,0]],
    ramps: [{ at: [652,330], len: 8, rise: 50, gap: 11 }, { at: [1078,360], len: 8, rise: 40, gap: 0 }],
    decks: [{ from: [780,811], to: [500,809], lo: -1, hi: -0.15, rise: 60, ramp: 9 }],
    boxes: [[215,230],[1487,430]],
    pads: [{ at: [115,440], lo: -0.5, hi: 0.5 }, { at: [1370,725], lo: 0.1, hi: 0.9 }, { at: [745,545], lo: -0.5, hi: 0.5 }, { at: [1000,560], lo: -0.5, hi: 0.5 }],
    coins: [{ at: [720,811], n: 7, off: -0.55 }, { at: [125,590], n: 5, off: 0.4 }, { at: [360,130], n: 5, off: -0.4 }, { at: [690,440], n: 5, off: 0 }, { at: [940,600], n: 5, off: -0.5 },
      { at: [1160,180], n: 5, off: 0 }, { at: [1450,230], n: 5, off: 0.5 }, { at: [1200,797], n: 5, off: 0 }],
    routes: [
      { name: 'Ice cave', icon: '🧊', rough: 0.72, half: 105, gate: { every: 12, warn: 3, main: '🚂 Train crossing' }, tunnel: true, from: [405,800], to: [515,134], points: [[285,700,8],[246,590,16],[254,470,30],[292,360,45],[348,262,56],[425,180,60]], boxes: [[250,490]], coins: [{ at: [248,570], n: 5, off: 0 }] },
      { name: 'Rooftop road', icon: '🏠', half: 95, from: [560,165], to: [1270,116], points: [[690,120,100],[770,190,150],[782,300,170],[815,388,175],[888,428,175],[961,388,175],[990,300,170],[1008,195,150],[1090,118,125]], ramps: [{ at: [772,180], len: 7, rise: 35, gap: 8 }], coins: [{ at: [690,120], n: 5, off: 0 }, { at: [888,428], n: 4, off: 0 }] }],
    hazards: [{ kind: 'snowball', move: 'roll', at: [110,480], to: [175,690], n: 1, time: 6 }, { kind: 'bauble', move: 'swing', at: [1455,250], time: 3.4 }, { kind: 'snowfigure', move: 'cross', at: [865,610], n: 2, time: 5 }, { kind: 'bauble', move: 'swing', at: [1300,770], time: 3.8 }, { kind: 'snowfigure', move: 'cross', at: [888,428], n: 1, time: 4.5, route: 2 }],
    items: { ball: ['❄️', 'Snowball'], slick: ['🧊', 'Ice'] }, icon: '🎄', fall: 'Brrr, icy!',
  },
  silverstone: {
    name: 'Silverstone', theme: 'silverstone', circuit: 'silverstone', laps: 2, hills: true, // the real track: no second roads, jumps or hazards
    heights: [[0,0],[14,4],[30,10],[42,14],[55,8],[70,12],[85,0]],
    ramps: [], decks: [], boxes: [8, 38, 57, 82],
    pads: [{ at: 21.5, lo: -0.5, hi: 0.5 }, { at: 73, lo: -0.5, hi: 0.5 }], // on the two real overtaking straights
    coins: [{ at: 3, n: 6, off: -0.5 }, { at: 11, n: 5, off: 0.4 }, { at: 25, n: 7, off: 0 }, { at: 44, n: 7, off: 0.5 }, { at: 54.5, n: 5, off: -0.4 }, { at: 65, n: 5, off: 0 }, { at: 76, n: 7, off: -0.5 }, { at: 90, n: 5, off: 0.4 }],
    routes: [], hazards: [], items: { ball: ['⚽', 'Football'], slick: ['💦', 'Puddle'] }, icon: '🏁', fall: 'Splash!',
  },
  harbour: {
    name: 'Harbour Town', theme: 'harbour', circuit: 'harbour', laps: 2, hills: true, tunnels: [[51.5,63]],
    heights: [[0,6],[9,8],[14,14],[22,60],[29,115],[36,100],[42,55],[47,20],[51,8],[64,6],[90,6]],
    ramps: [{ at: 96, len: 9, rise: 45, gap: 0 }], decks: [], boxes: [7, 34, 49, 80],
    pads: [{ at: 12, lo: -0.5, hi: 0.5 }, { at: 20.5, lo: -0.5, hi: 0.5 }, { at: 25.5, lo: -0.5, hi: 0.5 }, { at: 57, lo: -0.5, hi: 0.5 }, { at: 86.5, lo: -0.5, hi: 0.5 }],
    coins: [{ at: 3, n: 6, off: 0.5 }, { at: 17.5, n: 6, off: -0.5 }, { at: 31.5, n: 5, off: 0 }, { at: 44, n: 5, off: 0.4 }, { at: 53, n: 7, off: 0 }, { at: 66, n: 5, off: -0.5 }, { at: 75, n: 5, off: 0.5 }, { at: 91, n: 4, off: 0 }],
    routes: [
      { name: 'Yacht hop', icon: '🛥️', half: 100, bridge: true, boats: true, from: 72, to: 89.5, heights: [40,44,34], ramps: [{ at: 34, len: 7, rise: 38, gap: 10 }, { at: 63, len: 7, rise: 38, gap: 10 }], pads: [{ at: 50, lo: -0.6, hi: 0.6 }], coins: [{ at: 20, n: 4, off: 0 }, { at: 55, n: 3, off: 0 }, { at: 76, n: 4, off: 0 }] },
      { name: 'Rooftop road', icon: '🏠', half: 95, bridge: true, from: 15.5, to: 31.5, heights: [170,235,230], ramps: [{ at: 52, len: 8, rise: 42, gap: 11 }], boxes: [30], coins: [{ at: 36, n: 4, off: 0 }, { at: 70, n: 5, off: 0 }] }],
    hazards: [{ kind: 'suitcase', move: 'cross', at: 27.5, n: 3, time: 5 }, { kind: 'duck', move: 'cross', at: 82, n: 3, time: 5.5, hop: 14 }, { kind: 'suitcase', move: 'cross', at: 39, n: 2, time: 6 }],
    items: { ball: ['🍋', 'Lemon'], slick: ['🍨', 'Ice cream'] }, icon: '⛵', fall: 'Splash!',
  },
  forest: {
    name: 'Forest Hills', theme: 'forest', circuit: 'forest', laps: 2, hills: true,
    heights: [[0,24],[6,40],[10,24],[14.5,0],[19.5,120],[27,180],[36,190],[44,150],[56,95],[65,62],[72,34],[86,16],[96,18]],
    ramps: [{ at: 19.8, len: 9, rise: 50, gap: 0 }], decks: [], boxes: [9.5, 41, 60, 82],
    pads: [{ at: 17, lo: -0.5, hi: 0.5 }, { at: 30, lo: -0.5, hi: 0.5 }, { at: 78, lo: -0.5, hi: 0.5 }],
    coins: [{ at: 1.5, n: 5, off: 0.5 }, { at: 12, n: 4, off: 0 }, { at: 25, n: 7, off: -0.5 }, { at: 33, n: 5, off: 0.4 }, { at: 46, n: 5, off: 0 }, { at: 55, n: 6, off: 0.5 }, { at: 68, n: 5, off: -0.4 }, { at: 90, n: 6, off: 0 }],
    routes: [
      { name: 'Logging trail', icon: '🪵', rough: 0.5, half: 105, from: 50.5, to: 62, heights: [104,84], coins: [{ at: 45, n: 4, off: 0 }] },
      { name: 'Treetop walk', icon: '🐿️', half: 95, bridge: true, from: 22.5, to: 38, heights: [250,290,295,250], ramps: [{ at: 47, len: 8, rise: 42, gap: 12 }], pads: [{ at: 18, lo: -0.6, hi: 0.6 }, { at: 39, lo: -0.6, hi: 0.6 }, { at: 62, lo: -0.6, hi: 0.6 }, { at: 80, lo: -0.6, hi: 0.6 }], boxes: [33], coins: [{ at: 35, n: 4, off: 0 }, { at: 62, n: 5, off: 0 }] }],
    hazards: [{ kind: 'log', move: 'roll', at: 14, to: 7, n: 2, time: 7 }, { kind: 'hedgehog', move: 'cross', at: 85, n: 4, time: 7 }, { kind: 'raincloud', move: 'cross', at: 72.5, n: 1, time: 7 }],
    items: { ball: ['🌰', 'Conker'], slick: ['🥾', 'Mud'] }, icon: '🌲', fall: 'Down the waterfall!',
  },
  funfair: {
    name: 'Funfair Figure-8', theme: 'funfair', circuit: 'funfair', laps: 2,
    heights: [[0,0],[41,0],[60,4],[68,20],[78,205],[83,205],[91,10]],
    ramps: [{ at: 56, len: 10, rise: 62, gap: 0 }], decks: [], boxes: [6, 32, 59, 87],
    pads: [{ at: 3, lo: -0.5, hi: 0.5 }, { at: 26, lo: -0.5, hi: 0.5 }, { at: 71, lo: -0.5, hi: 0.5 }, { at: 95, lo: -0.5, hi: 0.5 }],
    coins: [{ at: 1, n: 6, off: 0.5 }, { at: 13, n: 5, off: -0.4 }, { at: 30, n: 5, off: 0 }, { at: 39, n: 5, off: 0 }, { at: 47, n: 5, off: 0.4 }, { at: 61, n: 5, off: -0.5 }, { at: 74, n: 6, off: 0 }, { at: 92, n: 6, off: -0.5 }],
    routes: [
      { name: 'Sandpit', icon: '🏖️', rough: 0.45, early: true, half: 100, from: 43.8, to: 53, heights: [6], coins: [{ at: 45, n: 3, off: 0 }] },
      { name: 'Roller coaster', icon: '🎢', half: 95, bridge: true, rails: true, from: 67.5, to: 77.5, heights: [130,215,250], ramps: [{ at: 72, len: 8, rise: 42, gap: 11 }], pads: [{ at: 14, lo: -0.7, hi: 0.7 }, { at: 30, lo: -0.7, hi: 0.7 }, { at: 46, lo: -0.7, hi: 0.7 }, { at: 61, lo: -0.7, hi: 0.7 }, { at: 86, lo: -0.7, hi: 0.7 }], coins: [{ at: 30, n: 4, off: 0 }, { at: 55, n: 4, off: 0 }] }],
    hazards: [{ kind: 'teacup', move: 'cross', at: 21, n: 3, time: 5.5 }, { kind: 'bouncer', move: 'roll', at: 66, to: 61, n: 2, time: 6, hop: 70 }],
    items: { ball: ['🎈', 'Water balloon'], slick: ['🍿', 'Popcorn'] }, icon: '🎡', fall: 'Down you go!',
  },
  airport: {
    name: 'Sunny Skies Airport', theme: 'airport', zoom: 4.3, laps: 3, sheds: [[1040,95],[855,97]], // sheds: where the main road goes through a hangar
    points: [[1110,94,0],[980,95,0],[850,97,0],[735,122,20],[620,185,110],[500,228,185],[385,212,190],[285,145,130],[185,108,50],[108,180,12],[84,290,0],[122,395,0],[212,470,0],[238,570,0],[186,652,0],[176,735,0],[275,796,0],[440,801,0],
      [640,800,0],[800,800,0],[980,800,0],[1160,798,0],[1310,778,0],[1425,710,0],[1478,605,0],[1455,495,0],[1375,420,0],[1335,330,0],[1352,235,0],[1320,145,0],[1230,99,0]],
    ramps: [{ at: [90,330], len: 9, rise: 50, gap: 0 }], decks: [], boxes: [[1340,280],[238,560]],
    pads: [{ at: [900,96], lo: -0.5, hi: 0.5 }, { at: [620,185], lo: -0.5, hi: 0.5 }, { at: [250,128], lo: -0.5, hi: 0.5 }, { at: [500,801], lo: -0.5, hi: 0.5 }, { at: [1445,685], lo: -0.5, hi: 0.5 }],
    coins: [{ at: [1000,95], n: 6, off: 0 }, { at: [560,210], n: 5, off: 0.4 }, { at: [340,180], n: 5, off: -0.4 }, { at: [170,430], n: 4, off: 0 }, { at: [600,801], n: 6, off: -0.5 }, { at: [1230,790], n: 5, off: -0.4 }, { at: [1478,600], n: 5, off: 0 }],
    routes: [
      { name: 'Baggage hall', icon: '🧳', half: 105, tunnel: true, rough: 0.78, gate: { every: 12, warn: 3, main: '🛣️ Flyover' }, from: [800,104], to: [237,585], points: [[690,62,4],[590,72,2],[505,146,0],[440,240,0],[378,318,0],[310,368,0],[262,430,0],[243,505,0]], boxes: [[350,340]], coins: [{ at: [600,76], n: 5, off: 0 }, { at: [420,265], n: 4, off: 0 }] },
      { name: 'Rooftop road', icon: '🏢', half: 95, bridge: true, from: [181,752], to: [1000,800], points: [[205,815,0],[262,868,40],[350,890,95],[450,893,235],[640,893,235],[750,893,235],[850,888,95],[915,860,40],[958,822,0]], ramps: [{ at: [635,893], len: 8, rise: 42, gap: 11 }], pads: [{ at: [560,893], lo: -0.6, hi: 0.6 }, { at: [760,893], lo: -0.6, hi: 0.6 }], coins: [{ at: [440,892], n: 4, off: 0 }, { at: [720,893], n: 4, off: 0 }] },
      { name: 'Cargo plane', icon: '✈️', climb: 7, rough: 0.66, half: 95, bridge: true, from: [1040,800], to: [1335,320], points: [[1098,775,10],[1143,724,60],[1205,650,60],[1267,576,60],[1308,492,40],[1326,405,10]], ramps: [{ at: [1285,545], len: 6, rise: 38, gap: 9 }], coins: [{ at: [1165,698], n: 6, off: 0 }] }],
    hazards: [{ kind: 'tug', move: 'cross', at: [1352,200], n: 2, time: 6 }, { kind: 'trolley', move: 'roll', at: [122,395], to: [88,260], n: 1, time: 7 }, { kind: 'suitcase', move: 'cross', at: [340,345], n: 3, time: 5, route: 1 }, { kind: 'tug', move: 'cross', at: [179,690], n: 2, time: 6 }],
    spots: { runwayA: [420,440], runwayB: [1130,440], hangarA: [610,380], hangarB: [1035,262], tower: [745,300], fire: [830,250], fuel: [915,262] },
    items: { ball: ['🌍', 'Souvenir globe'], slick: ['☕', 'Spilt coffee'] }, icon: '✈️', fall: 'Lost luggage!',
  },
};

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t*t*(3 - 2*t); };

for (const m of Object.values(MAPS)) if (m.circuit) { // the shape comes from circuits.json, and the heights from the list above
  const c = CIRCUITS[m.circuit], H = m.heights, level = q => { let i = H.length - 1; while (i > 0 && H[i][0] > q) i--; const a = H[i], b = H[i + 1] || [100 + H[0][0], H[0][1]]; return lerp(a[1], b[1], smooth((q - a[0])/(b[0] - a[0]))); };
  Object.assign(m, { half: c.half, zoom: c.zoom, water: c.water, spots: c.spots, points: c.points.map((p, i) => [...p, level(i/c.points.length*100)]) });
  m.routes.forEach((r, k) => { r.points = c.routes[k].map((p, i) => [...p, r.heights[i]]); });
}

// The same map the other way round: left and right are swapped everywhere
function flip(m) {
  const at = p => Array.isArray(p) ? [1600 - p[0], ...p.slice(1)] : p, spot = o => ({ ...o, at: at(o.at) }), wide = o => ({ ...o, lo: -o.hi, hi: -o.lo });
  const all = o => ({ ...o, points: o.points.map(at), lift: o.lift && spot(o.lift), ramps: (o.ramps || []).map(spot), decks: (o.decks || []).map(d => wide({ ...d, from: at(d.from), to: at(d.to) })), boxes: (o.boxes || []).map(at),
    pads: (o.pads || []).map(d => wide(spot(d))), coins: (o.coins || []).map(c => ({ ...spot(c), off: -c.off })) });
  return { ...all(m), sheds: (m.sheds || []).map(at), rail: m.rail && at(m.rail), water: (m.water || []).map(w => w.map(at)), spots: Object.fromEntries(Object.entries(m.spots || {}).map(([k, p]) => [k, at(p)])), routes: (m.routes || []).map(r => ({ ...all(r), from: at(r.from), to: at(r.to) })), hazards: (m.hazards || []).map(h => ({ ...spot(h), to: h.to === undefined ? h.to : at(h.to) })) };
}

// look: { mirror, night, fog }. Only mirror changes the road; the others change how the TV draws it.
function buildMap(id, look = {}) {
  const m = look.mirror ? flip(MAPS[id]) : MAPS[id], z = m.zoom, P = m.points.map(p => [p[0]*z, p[1]*z, p[2]]), n = P.length, fine = [], track = [], WIDE = m.half || HALF, detail = Math.max(12, Math.min(60, Math.ceil(1400/n)));
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(k => P[(i + k + n) % n]);
    for (let s = 0; s < detail; s++) {
      const t = s / detail;
      fine.push([0, 1, 2].map(j => 0.5 * (2*b[j] + (c[j]-a[j])*t + (2*a[j]-5*b[j]+4*c[j]-d[j])*t*t + (3*b[j]-a[j]-3*c[j]+d[j])*t*t*t)));
    }
  }
  let left = 0;
  fine.forEach((p, i) => {
    const q = fine[(i + 1) % fine.length], len = Math.hypot(q[0]-p[0], q[1]-p[1]);
    while (left < len) { const t = left / len; track.push({ x: lerp(p[0], q[0], t), y: lerp(p[1], q[1], t), h: Math.max(0, lerp(p[2], q[2], t)), gap: false, ramp: false }); left += STEP; }
    left -= len;
  });
  const N = track.length, mod = i => ((i % N) + N) % N;
  const near = (spot, T = track, from = 0, to = T.length) => { if (!Array.isArray(spot)) return Math.min(to - 1, from + Math.round(spot/100*(to - from))); const [x, y] = spot; let best = from, bd = Infinity; for (let i = from; i < to; i++) { const d = Math.hypot(T[i].x - x*z, T[i].y - y*z); if (d < bd) { bd = d; best = i; } } return best; };
  const sheds = (m.sheds || []).map(at => near(at)).sort((a, b) => a - b);
  track.forEach((p, i) => {
    const a = track[mod(i - 1)], b = track[mod(i + 1)];
    p.d = Math.atan2(b.y - a.y, b.x - a.x); p.base = p.h;
    p.bridge = !m.hills && p.h > 70; p.tunnel = (m.tunnels || []).some(t => i/N*100 >= t[0] && i/N*100 <= t[1]); p.shed = !!sheds.length && i >= sheds[0] && i <= sheds[1]; p.wall = WIDE + (p.bridge ? 8 : EDGE); p.half = WIDE; p.open = 0; // open: the side where another road joins on
  });
  // A path is a whole lap. Path 0 is the main road, and each other path is the same lap but going by one of the second roads.
  // main says how far round the main road each sample counts as, so everyone can be put in order whichever way they go.
  const paths = [{ id: 0, track, N, mod, main: track.map((_, i) => i), ramps: [], decks: [], pads: [], a: 0, len: 0 }];
  (m.routes || []).forEach((r, k) => paths.push(secondRoad(r, k + 1)));

  function secondRoad(r, id) {
    const a = near(r.from), b = near(r.to), spot = i => { const p = track[mod(i)]; return [p.x, p.y, p.base]; };
    const C = [spot(a - 10), spot(a), ...r.points.map(p => [p[0]*z, p[1]*z, p[2]]), spot(b), spot(b + 10)], line = [];
    for (let i = 1; i < C.length - 2; i++) { // a smooth curve that copes with uneven spacing (centripetal Catmull-Rom)
      const Q = C.slice(i - 1, i + 3), t = [0]; for (let j = 0; j < 3; j++) t.push(t[j] + Math.sqrt(Math.hypot(Q[j+1][0]-Q[j][0], Q[j+1][1]-Q[j][1])));
      const mix = (u, v, tu, tv, x) => u.map((c, j) => c*(tv - x)/(tv - tu) + v[j]*(x - tu)/(tv - tu));
      for (let s = 0; s < 80; s++) { const x = lerp(t[1], t[2], s/80), A1 = mix(Q[0], Q[1], t[0], t[1], x), A2 = mix(Q[1], Q[2], t[1], t[2], x), A3 = mix(Q[2], Q[3], t[2], t[3], x), B1 = mix(A1, A2, t[0], t[2], x), B2 = mix(A2, A3, t[1], t[3], x); line.push(mix(B1, B2, t[1], t[2], x)); }
    }
    line.push(C[C.length - 2]);
    const far = [0]; for (let i = 1; i < line.length; i++) far.push(far[i-1] + Math.hypot(line[i][0]-line[i-1][0], line[i][1]-line[i-1][1]));
    const L = Math.round(far[far.length - 1] / STEP), pts = []; let j = 0;
    for (let i = 0; i <= L; i++) { const want = far[far.length - 1]*i/L; while (j < line.length - 2 && far[j+1] < want) j++; const t = (want - far[j]) / (far[j+1] - far[j]); pts.push(line[j].map((c, q) => lerp(c, line[j+1][q], t))); }
    const half = r.half || WIDE, road = pts.slice(1, L).map(p => ({ x: p[0], y: p[1], h: Math.max(0, p[2]), gap: false, ramp: false, open: 0, half }));
    const T = [...track.slice(0, a + 1), ...road, ...track.slice(b)], total = T.length, wrap = i => ((i % total) + total) % total;
    road.forEach((p, i) => { const u = T[a + i], v = T[a + i + 2]; p.d = Math.atan2(v.y - u.y, v.x - u.x); });
    // climb: how many samples the road takes to reach its own height after leaving (18 if not given).
    // Close to the main road the two are one wide road at the same height. zone: how many samples that lasts at each end.
    const beside = p => { let best = null, bd = Infinity; for (let i = a - 6; i <= b + 6; i++) { const q = track[mod(i)], d = Math.hypot(p.x - q.x, p.y - q.y); if (d < bd) { bd = d; best = i; } }
      const q = track[mod(best)], along = ((p.x - q.x)*Math.cos(q.d) + (p.y - q.y)*Math.sin(q.d)) / STEP, o = track[mod(best + Math.sign(along))]; return { i: mod(best), d: bd, h: lerp(q.base, o.base, Math.min(1, Math.abs(along))), off: -(p.x-q.x)*Math.sin(q.d) + (p.y-q.y)*Math.cos(q.d) }; };
    const next = road.map(beside), touching = i => next[i].d < track[next[i].i].wall + half + EDGE + 8;
    let start = 0, end = 0; while (start < road.length && touching(start)) start++; while (end < road.length && touching(road.length - 1 - end)) end++;
    road.forEach((p, i) => {
      const from = i - start + 1, to = road.length - end - i, joined = from <= 0 || to <= 0;
      const h1 = next[Math.max(0, start - 1)].h, h2 = next[Math.min(road.length - 1, road.length - end)].h;
      p.h = joined ? next[i].h : lerp(lerp(h1, p.h, smooth(from/(r.climb || 18))), h2, 1 - smooth(to/18)); p.base = p.h;
      p.half = joined ? lerp(WIDE, half, smooth(Math.min(i, road.length - 1 - i) / (from <= 0 ? start : end))) : half;
      p.bridge = r.bridge !== undefined ? r.bridge && (joined ? track[next[i].i].bridge : true) : !m.hills && p.h > 70; p.wall = p.half + (p.bridge ? 8 : EDGE); p.rough = (joined ? r.early && next[i].d > WIDE + 20 : Math.min(from, to) > 2) ? r.rough || 0 : 0; // early: the rough part starts as soon as you leave the main road
      if (joined) { const q = track[next[i].i], side = Math.sign(next[i].off); q.open = side; p.open = -side; }
    });
    return { id, name: r.name, icon: r.icon, gate: r.gate || null, lift: null, tunnel: !!r.tunnel, boats: !!r.boats, rails: !!r.rails, track: T, N: total, mod: wrap, a, b, len: L, zone: [start, end], half, side: Math.sign(next[Math.max(0, start - 1)].off),
      main: T.map((_, i) => i <= a ? i : i >= a + L ? i - a - L + b : a + (i - a)/L*(b - a)), ramps: [], decks: [], pads: [], from: r };
  }

  const boxes = [], coins = [];
  const place = (i, off, path = paths[0]) => { // world position on top of whatever is there
    const p = path.track[path.mod(i)]; let h = p.h;
    path.decks.forEach(d => { const k = path.mod(i - d.from); if (k <= d.len && off > d.lo && off < d.hi) h += d.rise * Math.min(1, k / d.ramp); });
    return { x: p.x - Math.sin(p.d)*off, y: p.y + Math.cos(p.d)*off, h };
  };
  for (const path of paths) { // everything placed on each road
    const from = path.id ? path.from : m, T = path.track, w = path.id ? path.half : WIDE, find = at => path.id ? near(at, T, path.a + 1, path.a + path.len) : near(at);
    for (const r of from.ramps || []) {
      const lip = find(r.at);
      for (let k = 0; k <= r.len; k++) { const p = T[path.mod(lip - r.len + k)]; p.ramp = true; p.rough = 0; p.h += r.rise * (k / r.len) ** 1.3; }
      for (let k = 1; k <= r.gap; k++) T[path.mod(lip + k)].gap = true;
      path.ramps.push({ lip, len: r.len, gap: r.gap, rise: r.rise });
    }
    for (const d of from.decks || []) { const i = find(d.from); path.decks.push({ from: i, len: path.mod(find(d.to) - i), lo: d.lo*w, hi: d.hi*w, rise: d.rise, ramp: d.ramp }); }
    for (const p of from.pads || []) path.pads.push({ from: find(p.at), len: 5, lo: p.lo*w, hi: p.hi*w });
    for (const at of from.boxes || []) for (const o of path.id ? [-0.6, 0, 0.6] : [-0.72, -0.36, 0, 0.36, 0.72]) boxes.push(place(find(at), o*w, path));
    for (const c of from.coins || []) for (let k = 0; k < c.n; k++) coins.push(place(find(c.at) + k*4, c.off*w, path));
    if (from.lift) { const i = find(from.lift.at) - Math.floor(from.lift.len/2); path.lift = { from: i, len: from.lift.len }; for (let k = 0; k < from.lift.len; k++) T[path.mod(i + k)].lift = true; }
    delete path.from;
  }
  const hazards = (m.hazards || []).map(h => { const path = paths[h.route || 0], find = at => path.id ? near(at, path.track, path.a + 1, path.a + path.len) : near(at), i = find(h.at); return { ...h, path: path.id, at: i, to: h.to === undefined ? i : find(h.to) }; });
  const { ramps, decks, pads } = paths[0];
  return { id, world: id + (look.mirror ? '-mirror' : '') + (look.night ? '-night' : '') + (look.fog ? '-fog' : ''), look, name: m.name, theme: m.theme, zoom: z, laps: m.laps, items: m.items, icon: m.icon, fallText: m.fall, gravity: m.gravity || 1, hills: !!m.hills, water: (m.water || []).map(w => w.map(p => [p[0]*z, p[1]*z])), spots: Object.fromEntries(Object.entries(m.spots || {}).map(([k, p]) => [k, [p[0]*z, p[1]*z]])), half: WIDE, step: STEP, rail: m.rail ? near(m.rail) : null,
    N, mod, track, ramps, decks, boxes, coins, pads, place, paths, hazards };
}
export { MAPS, buildMap };
