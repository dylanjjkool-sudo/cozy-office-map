// Doors open when anyone walks up to them and close behind the last person.
// Closed doors never block walking, so if this script fails you can still get in.
//
// Two quirks this works around:
// - The game does not report the exact spot where someone stops, so every check reads
//   real positions, and a slow timer catches whatever the move events missed.
// - Browsers slow timers in hidden script frames to about one tick a second, so the
//   quick parts (opening, animating) run on move events and messages, not timers.
const DOORS = [{"name": "door-1", "x": 192, "y": 384, "w": 64, "h": 64}, {"name": "door-2", "x": 512, "y": 384, "w": 64, "h": 64}, {"name": "door-3", "x": 832, "y": 384, "w": 64, "h": 64}, {"name": "door-4", "x": 1152, "y": 384, "w": 64, "h": 64}];
const REACH = 72;        // how close (in pixels) counts as "at the door"
const STEP = 70;         // ms between door frames
const POLL = 300;        // backup check, in ms (browsers may stretch this to about 1 s)
const FRAMES = ['closed', 'half', 'open'];

const state = DOORS.map(() => ({ frame: 0, target: 0, busy: false }));

// a short pause that hidden-frame throttling does not stretch
const pause = (ms) => new Promise((done) => {
  const { port1, port2 } = new MessageChannel();
  const end = performance.now() + ms;
  port1.onmessage = () => { if (performance.now() >= end) { port1.close(); done(); } else port2.postMessage(0); };
  port2.postMessage(0);
});

const near = (d, p) =>
  p && p.x > d.x - 16 && p.x < d.x + d.w + 16 && p.y > d.y - REACH && p.y < d.y + d.h + REACH;

function draw(i, frame) {
  const old = state[i].frame;
  state[i].frame = frame;
  WA.room.showLayer(`${DOORS[i].name}-${FRAMES[frame]}`);          // show first so the doorway never blinks
  if (old !== frame) WA.room.hideLayer(`${DOORS[i].name}-${FRAMES[old]}`);
}
async function animate(i) {
  const s = state[i];
  if (s.busy) return;
  s.busy = true;
  while (s.frame !== s.target) {
    draw(i, s.frame + Math.sign(s.target - s.frame));
    await pause(STEP);
  }
  s.busy = false;
}

let tracking = false;
async function check() {
  try {
    const people = [await WA.player.getPosition()];
    if (tracking) for (const p of WA.players.list()) people.push(p.position);
    DOORS.forEach((d, i) => { state[i].target = people.some((p) => near(d, p)) ? 2 : 0; animate(i); });
  } catch (e) { console.warn('FM doors: skipped a check', e); }
}
async function backup() { await check(); setTimeout(backup, POLL); }

WA.onInit().then(async () => {
  for (const d of DOORS) {
    WA.room.showLayer(`${d.name}-closed`);
    WA.room.hideLayer(`${d.name}-half`);
    WA.room.hideLayer(`${d.name}-open`);
  }
  WA.player.onPlayerMove(check);
  backup();
  // Other people open doors too, so you see them walk in and out.
  try {
    await WA.players.configureTracking({ players: true, movement: true });
    tracking = true;
    const moves = typeof WA.players.onPlayerMoves === 'function' ? WA.players.onPlayerMoves() : WA.players.onPlayerMoves;
    for (const events of [moves, WA.players.onPlayerEnters, WA.players.onPlayerLeaves]) events.subscribe(check);
  } catch (e) { console.warn('FM doors: only reacting to you', e); }
}).catch((e) => console.error('FM doors failed to start', e));
