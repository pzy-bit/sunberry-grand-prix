// Sunberry Grand Prix: shared constants, the eight racers and the two circuits.
// Everything here is original to this game: names, colours and layouts included.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TOTAL_LAPS = 3;
export const TRACK_HALF = 78;          // half the asphalt width, world units
export const KART_RADIUS = 21;

export const RACERS = [
  { name: 'YOU',     driver: 'Sunny',   body: '#ff7a1a', trim: '#ffd23f', helmet: '#fff3d6', skill: 1.0 },
  { name: 'JUNO',    driver: 'Juno',    body: '#2ec4b6', trim: '#0b5563', helmet: '#e0fbfc', skill: 0.985 },
  { name: 'PICO',    driver: 'Pico',    body: '#ef476f', trim: '#7f1d3a', helmet: '#ffe5ec', skill: 0.972 },
  { name: 'MAPLE',   driver: 'Maple',   body: '#c1440e', trim: '#f4a259', helmet: '#fff1e0', skill: 0.99 },
  { name: 'WREN',    driver: 'Wren',    body: '#4361ee', trim: '#b8c6ff', helmet: '#eef2ff', skill: 0.962 },
  { name: 'SAFFRON', driver: 'Saffron', body: '#f4b400', trim: '#8a5a00', helmet: '#fff8e1', skill: 0.978 },
  { name: 'TORO',    driver: 'Toro',    body: '#6a4c93', trim: '#cdb4db', helmet: '#f3e8ff', skill: 0.955 },
  { name: 'BRAMBLE', driver: 'Bramble', body: '#2a9d3a', trim: '#d9ed92', helmet: '#f1fa8c', skill: 0.968 },
];

// Control points of each closed circuit, walked in racing direction.
// The start/finish straight sits on the first segment of each list.
export const CIRCUITS = [
  {
    id: 'sunberry',
    name: 'Sunberry Circuit',
    tag: 'Orchard hairpins, a lakeside sweep and one very smug shortcut of boost pads.',
    points: [
      [-560, -300], [-300, -455], [90, -480], [455, -395], [665, -175],
      [545, 55], [690, 295], [440, 475], [90, 405], [-170, 525],
      [-515, 430], [-685, 150], [-515, -45],
    ],
    palette: {
      grassA: '#57a639', grassB: '#4c9431', infield: '#63b544',
      asphalt: '#3d4451', asphaltEdge: '#f6f1de', kerb: '#d64541',
      water: '#3aa7c9', sand: '#ecd28f', tree: '#1e6b34', treeTop: '#2f9e44',
      sky: '#ffe8b3', banner: '#ff7a1a', night: false,
    },
  },
  {
    id: 'moonharbor',
    name: 'Moonharbor Loop',
    tag: 'Lantern-lit docks after dark: tighter corners, slicker paint, same bragging rights.',
    points: [
      [-600, -180], [-330, -420], [60, -380], [330, -500], [640, -330],
      [520, -60], [700, 180], [470, 430], [120, 350], [-90, 520],
      [-460, 460], [-670, 210], [-470, 10],
    ],
    palette: {
      grassA: '#1d4e4a', grassB: '#18423f', infield: '#225c55',
      asphalt: '#2b3245', asphaltEdge: '#e8ecff', kerb: '#7b61c9',
      water: '#144a7a', sand: '#8d86a8', tree: '#0f3d33', treeTop: '#1d7a5f',
      sky: '#1b2a52', banner: '#ffd23f', night: true,
    },
  },
];

// Item boxes hand out one of these. Weights shift with race position in
// items.js, so the leader defends and the back of the pack gets comebacks.
export const ITEMS = {
  turbo:  { label: 'Turbo Tonic',  icon: '»', colour: '#ff7a1a', blurb: 'A fizzy burst of speed' },
  shield: { label: 'Bubble Guard', icon: '○', colour: '#2ec4b6', blurb: 'One hit bounces off' },
  acorn:  { label: 'Seeker Acorn', icon: '◆', colour: '#a9713a', blurb: 'Homes in on the kart ahead' },
  slick:  { label: 'Jam Slick',    icon: '●', colour: '#8338ec', blurb: 'Drop it; rivals spin once' },
};

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }

// Smallest signed turn from angle a to angle b, in (-PI, PI].
export function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Deterministic pseudo-random generator so scenery is identical every visit.
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
