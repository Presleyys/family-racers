// What is in the game. A web page can't look inside a folder, so new models have to be added to MODELS here.
// A new driver also needs a line in DRIVERS and its little pictures in driver-pictures/ (one for each kart colour).
/* exported DRIVERS, MODELS */
var DRIVERS = [
  { id: 'fox', icon: '🦊', name: 'Fox' },
  { id: 'penguin', icon: '🐧', name: 'Penguin' },
  { id: 'robot', icon: '🤖', name: 'Robot' },
  { id: 'dino', icon: '🦖', name: 'Dino' },
  { id: 'astronaut', icon: '🧑‍🚀', name: 'Astronaut' },
  { id: 'granny', icon: '👵', name: 'Racing Granny' },
  { id: 'snowman', icon: '⛄', name: 'Snowman' },
  { id: 'gingerbread', icon: '🍪', name: 'Gingerbread' },
  { id: 'pup', icon: '🐶', name: 'Police Pup' },
  { id: 'blocky', icon: '🧱', name: 'Blocky Kid' }
];
var MODELS = ('asteroid baggage-train ball-airport ball-beach ball-candy ball-canyon ball-christmas ball-space beach-hut ' +
  'bear-picnic belt-loader big-anchor big-top big-wheel-stand big-wheel block-a block-b block-c block-d block-e ' +
  'block-f bush-dry bush cabin cactus candy-cane cargo-plane carousel char-astronaut char-blocky char-dino ' +
  'char-fox char-gingerbread char-granny char-penguin char-pup char-robot char-snowman coin container-stack ' +
  'control-tower cow-chair cupcake fire-truck fish-a fish-b fish-c fuel-truck giant-bauble grand-hotel grandstand ' +
  'gumdrop hangar hazard-bouncer hazard-crab hazard-duck hazard-hedgehog hazard-log hazard-raincloud ' +
  'hazard-suitcase hazard-teacup hazard-trolley hazard-tug hazard-ufo helter-skelter hot-air-balloon ' +
  'ice-cream-van jet-a jet-b jet-c kart lantern-post little-plane log-cabin log-pile lollipop mesa oak-tree ' +
  'palm-a palm-b pie pine-tree pit-garage present ramp-agent-b ramp-agent ringed-planet rock-a rock-arch rock-b ' +
  'sailboat satellite sheep-chair shuttle-bus sleigh slick-airport slick-beach slick-candy slick-canyon ' +
  'slick-christmas slick-space snack-cart snow-figure snowy-pine star street-lamp tent-a tent-b terminal tower-a ' +
  'tower-b tower-c townhouse-a townhouse-b townhouse-c tyre-stack umbrella waterfall whale wheel-cabin windsock ' +
  'yacht').split(' ').map(function (n) { return n + '.glb'; });
