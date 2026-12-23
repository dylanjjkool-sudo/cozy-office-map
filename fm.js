// Doors open when anyone walks up to them and close behind the last person.
// Closed doors never block walking, so if this script fails you can still get in.
const DOORS = [{"name": "door-1", "x": 192, "y": 384, "w": 64, "h": 64}, {"name": "door-2", "x": 512, "y": 384, "w": 64, "h": 64}, {"name": "door-3", "x": 832, "y": 384, "w": 64, "h": 64}, {"name": "door-4", "x": 1152, "y": 384, "w": 64, "h": 64}];
const REACH = 56;        // how close (in pixels) counts as "at the door"
const STEP = 110;        // ms between door frames
const FRAMES = ['closed', 'half', 'open'];

let me = null;
const others = new Map();
const state = DOORS.map(() => ({ frame: 0, target: 0, timer: null }));

const near = (d, p) =>
  p.x > d.x - 12 && p.x < d.x + d.w + 12 && p.y > d.y - REACH && p.y < d.y + d.h + REACH;

function draw(i, frame) {
  const old = state[i].frame;
  state[i].frame = frame;
  WA.room.showLayer(`${DOORS[i].name}-${FRAMES[frame]}`);          // show first so the doorway never blinks
  if (old !== frame) WA.room.hideLayer(`${DOORS[i].name}-${FRAMES[old]}`);
}
function animate(i) {
  const s = state[i];
  if (s.timer || s.frame === s.target) return;
  draw(i, s.frame + Math.sign(s.target - s.frame));
  s.timer = setTimeout(() => { s.timer = null; animate(i); }, STEP);
}
function update() {
  const people = me ? [me, ...others.values()] : [...others.values()];
  DOORS.forEach((d, i) => { state[i].target = people.some((p) => near(d, p)) ? 2 : 0; animate(i); });
}

WA.onInit().then(async () => {
  for (const d of DOORS) {
    WA.room.showLayer(`${d.name}-closed`);
    WA.room.hideLayer(`${d.name}-half`);
    WA.room.hideLayer(`${d.name}-open`);
  }
  WA.player.onPlayerMove((e) => { me = { x: e.x, y: e.y }; update(); });
  try { me = await WA.player.getPosition(); update(); } catch (e) { console.warn('FM doors: no start position', e); }

  // Other people open doors too, so you see them walk in and out.
  try {
    await WA.players.configureTracking({ players: true, movement: true });
    const moves = typeof WA.players.onPlayerMoves === 'function' ? WA.players.onPlayerMoves() : WA.players.onPlayerMoves;
    for (const p of WA.players.list()) others.set(p.id, p.position);
    WA.players.onPlayerEnters.subscribe((p) => { others.set(p.id, p.position); update(); });
    moves.subscribe((e) => { others.set(e.player.id, e.newPosition); update(); });
    WA.players.onPlayerLeaves.subscribe((p) => { others.delete(p.id); update(); });
    update();
  } catch (e) { console.warn('FM doors: only reacting to you', e); }
}).catch((e) => console.error('FM doors failed to start', e));
