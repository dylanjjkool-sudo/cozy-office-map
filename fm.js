// Doors open when anyone walks up to them and close behind the last person.
// Closed doors never block walking, so if this script fails you can still get in.
//
// Positions are read on a timer, not from move events: the game does not report
// the spot where someone stops, which left doors open or closed at the wrong time.
const DOORS = [{"name": "door-1", "x": 192, "y": 384, "w": 64, "h": 64}, {"name": "door-2", "x": 512, "y": 384, "w": 64, "h": 64}, {"name": "door-3", "x": 832, "y": 384, "w": 64, "h": 64}, {"name": "door-4", "x": 1152, "y": 384, "w": 64, "h": 64}];
const REACH = 72;        // how close (in pixels) counts as "at the door"
const STEP = 70;         // ms between door frames
const POLL = 120;        // ms between position checks
const FRAMES = ['closed', 'half', 'open'];

const state = DOORS.map(() => ({ frame: 0, target: 0, timer: null }));

const near = (d, p) =>
  p && p.x > d.x - 16 && p.x < d.x + d.w + 16 && p.y > d.y - REACH && p.y < d.y + d.h + REACH;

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

let tracking = false;
async function tick() {
  try {
    const people = [await WA.player.getPosition()];
    if (tracking) for (const p of WA.players.list()) people.push(p.position);
    DOORS.forEach((d, i) => { state[i].target = people.some((p) => near(d, p)) ? 2 : 0; animate(i); });
  } catch (e) { console.warn('FM doors: skipped a check', e); }
  setTimeout(tick, POLL);
}

WA.onInit().then(async () => {
  for (const d of DOORS) {
    WA.room.showLayer(`${d.name}-closed`);
    WA.room.hideLayer(`${d.name}-half`);
    WA.room.hideLayer(`${d.name}-open`);
  }
  tick();
  // Other people open doors too, so you see them walk in and out.
  try { await WA.players.configureTracking({ players: true, movement: true }); tracking = true; }
  catch (e) { console.warn('FM doors: only reacting to you', e); }
}).catch((e) => console.error('FM doors failed to start', e));
