// FM office script: doors, seats, voice areas and the music player's panel.
//
// DOORS open when anyone walks up to them and close behind the last person.
// Closed doors never block walking, so if this script fails you can still get in.
//
// Two quirks this works around:
// - The game does not report the exact spot where someone stops, so every check reads
//   real positions, and a slow timer catches whatever the move events missed.
// - Browsers slow timers in hidden script frames to about one tick a second, so the
//   quick parts (opening, animating) run on move events and messages, not timers.
//
// SEATS: stop on one and you sit down facing the right way. Walk off to get up.
// The game has no sitting pose and no way to set where you face, so the script makes a
// quick step in the right direction, then puts you on the exact spot. The map draws the
// front of each chair over you.
const DOORS = [{"name": "door-1", "x": 192, "y": 384, "w": 64, "h": 64}, {"name": "door-2", "x": 512, "y": 384, "w": 64, "h": 64}, {"name": "door-3", "x": 832, "y": 384, "w": 64, "h": 64}, {"name": "door-4", "x": 1152, "y": 384, "w": 64, "h": 64}];
const SEATS = [{"x": 304, "y": 194, "d": "up", "box": [288, 192, 320, 224], "turns": [[304, 240, 304, 208]]}, {"x": 136, "y": 284, "d": "right", "box": [128, 256, 160, 304], "turns": [[144, 272, 176, 272]]}, {"x": 136, "y": 317, "d": "right", "box": [128, 304, 160, 352], "turns": [[144, 304, 176, 304]]}, {"x": 496, "y": 204, "d": "up", "box": [480, 192, 512, 224], "turns": [[496, 240, 496, 208]]}, {"x": 664, "y": 284, "d": "left", "box": [640, 256, 672, 304], "turns": [[656, 272, 624, 272]]}, {"x": 664, "y": 317, "d": "left", "box": [640, 304, 672, 352], "turns": [[656, 304, 624, 304]]}, {"x": 944, "y": 204, "d": "up", "box": [928, 192, 960, 224], "turns": [[944, 240, 944, 208]]}, {"x": 776, "y": 284, "d": "right", "box": [768, 256, 800, 304], "turns": [[784, 272, 816, 272]]}, {"x": 776, "y": 317, "d": "right", "box": [768, 304, 800, 352], "turns": [[784, 304, 816, 304]]}, {"x": 976, "y": 332, "d": "down", "box": [960, 320, 992, 352], "turns": [[976, 304, 976, 336], [976, 336, 976, 368]]}, {"x": 1200, "y": 204, "d": "up", "box": [1184, 192, 1216, 224], "turns": [[1200, 240, 1200, 208]]}, {"x": 1304, "y": 284, "d": "left", "box": [1280, 256, 1312, 304], "turns": [[1296, 272, 1264, 272]]}, {"x": 1304, "y": 317, "d": "left", "box": [1280, 304, 1312, 352], "turns": [[1296, 304, 1264, 304]]}, {"x": 1088, "y": 241, "d": "down", "box": [1072, 224, 1104, 256], "turns": [[1104, 208, 1104, 240]]}, {"x": 1088, "y": 332, "d": "up", "box": [1072, 320, 1104, 352], "turns": [[1104, 368, 1104, 336]]}, {"x": 1520, "y": 249, "d": "down", "box": [1504, 224, 1536, 256], "turns": [[1520, 208, 1520, 240], [1520, 240, 1520, 272]]}, {"x": 1584, "y": 249, "d": "down", "box": [1568, 224, 1600, 256], "turns": [[1584, 208, 1584, 240], [1584, 240, 1584, 272]]}, {"x": 1680, "y": 249, "d": "down", "box": [1664, 224, 1696, 256], "turns": [[1680, 208, 1680, 240], [1680, 240, 1680, 272]]}, {"x": 1744, "y": 249, "d": "down", "box": [1728, 224, 1760, 256], "turns": [[1744, 208, 1744, 240], [1744, 240, 1744, 272]]}, {"x": 1520, "y": 364, "d": "up", "box": [1504, 352, 1536, 384], "turns": [[1520, 400, 1520, 368]]}, {"x": 1584, "y": 364, "d": "up", "box": [1568, 352, 1600, 384], "turns": [[1584, 400, 1584, 368]]}, {"x": 1680, "y": 364, "d": "up", "box": [1664, 352, 1696, 384], "turns": [[1680, 400, 1680, 368]]}, {"x": 1744, "y": 364, "d": "up", "box": [1728, 352, 1760, 384], "turns": [[1744, 400, 1744, 368]]}, {"x": 1456, "y": 300, "d": "right", "box": [1440, 288, 1472, 320], "turns": [[1424, 304, 1456, 304]]}, {"x": 1808, "y": 300, "d": "left", "box": [1792, 288, 1824, 320], "turns": [[1840, 304, 1808, 304]]}, {"x": 912, "y": 812, "d": "up", "box": [896, 800, 928, 832], "turns": [[912, 848, 912, 816], [912, 816, 912, 784]]}, {"x": 1136, "y": 812, "d": "up", "box": [1120, 800, 1152, 832], "turns": [[1136, 848, 1136, 816], [1136, 816, 1136, 784]]}, {"x": 912, "y": 748, "d": "up", "box": [896, 736, 928, 768], "turns": [[912, 784, 912, 752], [912, 752, 912, 720]]}, {"x": 1136, "y": 748, "d": "up", "box": [1120, 736, 1152, 768], "turns": [[1136, 784, 1136, 752], [1136, 752, 1136, 720]]}, {"x": 844, "y": 761, "d": "right", "box": [832, 736, 864, 779], "turns": [[848, 752, 880, 752]]}, {"x": 1204, "y": 761, "d": "left", "box": [1184, 736, 1216, 779], "turns": [[1200, 752, 1168, 752]]}, {"x": 844, "y": 799, "d": "right", "box": [832, 779, 864, 822], "turns": [[848, 784, 880, 784]]}, {"x": 1204, "y": 799, "d": "left", "box": [1184, 779, 1216, 822], "turns": [[1200, 784, 1168, 784]]}, {"x": 844, "y": 837, "d": "right", "box": [832, 822, 864, 865], "turns": [[848, 848, 880, 848]]}, {"x": 1204, "y": 837, "d": "left", "box": [1184, 822, 1216, 865], "turns": [[1200, 848, 1168, 848]]}, {"x": 847, "y": 876, "d": "up", "box": [832.0, 864, 880.0, 896], "turns": [[848, 880, 848, 848]]}, {"x": 897, "y": 876, "d": "up", "box": [880.0, 864, 928.0, 896], "turns": [[912, 880, 912, 848]]}, {"x": 947, "y": 876, "d": "up", "box": [928.0, 864, 976.0, 896], "turns": [[944, 880, 944, 848]]}, {"x": 997, "y": 876, "d": "up", "box": [976.0, 864, 1024.0, 896], "turns": [[1008, 880, 1008, 848]]}, {"x": 1047, "y": 876, "d": "up", "box": [1024.0, 864, 1072.0, 896], "turns": [[1040, 880, 1040, 848]]}, {"x": 1097, "y": 876, "d": "up", "box": [1072.0, 864, 1120.0, 896], "turns": [[1104, 880, 1104, 848]]}, {"x": 1147, "y": 876, "d": "up", "box": [1120.0, 864, 1168.0, 896], "turns": [[1136, 880, 1136, 848]]}, {"x": 1197, "y": 876, "d": "up", "box": [1168.0, 864, 1216.0, 896], "turns": [[1200, 880, 1200, 848]]}, {"x": 349, "y": 776, "d": "down", "box": [320.0, 768, 362.6666666666667, 800], "turns": [[336, 784, 336, 816]]}, {"x": 383, "y": 776, "d": "down", "box": [362.6666666666667, 768, 405.3333333333333, 800], "turns": [[368, 784, 368, 816]]}, {"x": 417, "y": 776, "d": "down", "box": [405.3333333333333, 768, 448.0, 800], "turns": [[432, 784, 432, 816]]}, {"x": 349, "y": 909, "d": "up", "box": [320.0, 896, 362.6666666666667, 928], "turns": [[336, 912, 336, 880]]}, {"x": 384, "y": 909, "d": "up", "box": [362.6666666666667, 896, 405.3333333333333, 928], "turns": [[400, 912, 400, 880]]}, {"x": 419, "y": 909, "d": "up", "box": [405.3333333333333, 896, 448.0, 928], "turns": [[432, 912, 432, 880]]}, {"x": 1584, "y": 780, "d": "up", "box": [1568, 768, 1600, 800], "turns": [[1584, 816, 1584, 784], [1584, 784, 1584, 752]]}, {"x": 1616, "y": 780, "d": "up", "box": [1600, 768, 1632, 800], "turns": [[1616, 816, 1616, 784], [1616, 784, 1616, 752]]}, {"x": 1648, "y": 780, "d": "up", "box": [1632, 768, 1664, 800], "turns": [[1648, 816, 1648, 784], [1648, 784, 1648, 752]]}, {"x": 1712, "y": 780, "d": "up", "box": [1696, 768, 1728, 800], "turns": [[1712, 816, 1712, 784], [1712, 784, 1712, 752]]}, {"x": 1744, "y": 780, "d": "up", "box": [1728, 768, 1760, 800], "turns": [[1744, 816, 1744, 784], [1744, 784, 1744, 752]]}, {"x": 1776, "y": 780, "d": "up", "box": [1760, 768, 1792, 800], "turns": [[1776, 816, 1776, 784], [1776, 784, 1776, 752]]}, {"x": 1584, "y": 844, "d": "up", "box": [1568, 832, 1600, 864], "turns": [[1584, 880, 1584, 848], [1584, 848, 1584, 816]]}, {"x": 1616, "y": 844, "d": "up", "box": [1600, 832, 1632, 864], "turns": [[1616, 880, 1616, 848], [1616, 848, 1616, 816]]}, {"x": 1648, "y": 844, "d": "up", "box": [1632, 832, 1664, 864], "turns": [[1648, 880, 1648, 848], [1648, 848, 1648, 816]]}, {"x": 1712, "y": 844, "d": "up", "box": [1696, 832, 1728, 864], "turns": [[1712, 880, 1712, 848], [1712, 848, 1712, 816]]}, {"x": 1744, "y": 844, "d": "up", "box": [1728, 832, 1760, 864], "turns": [[1744, 880, 1744, 848], [1744, 848, 1744, 816]]}, {"x": 1776, "y": 844, "d": "up", "box": [1760, 832, 1792, 864], "turns": [[1776, 880, 1776, 848], [1776, 848, 1776, 816]]}, {"x": 176, "y": 1419, "d": "up", "box": [160, 1408, 192, 1440], "turns": [[176, 1456, 176, 1424]]}, {"x": 208, "y": 1419, "d": "up", "box": [192, 1408, 224, 1440], "turns": [[208, 1456, 208, 1424]]}, {"x": 240, "y": 1419, "d": "up", "box": [224, 1408, 256, 1440], "turns": [[240, 1456, 240, 1424]]}, {"x": 272, "y": 1419, "d": "up", "box": [256, 1408, 288, 1440], "turns": [[272, 1456, 272, 1424]]}, {"x": 304, "y": 1419, "d": "up", "box": [288, 1408, 320, 1440], "turns": [[304, 1456, 304, 1424]]}, {"x": 1040, "y": 1337, "d": "down", "box": [1024, 1312, 1056, 1344], "turns": [[1040, 1296, 1040, 1328], [1040, 1328, 1040, 1360]]}, {"x": 1072, "y": 1337, "d": "down", "box": [1056, 1312, 1088, 1344], "turns": [[1072, 1296, 1072, 1328], [1072, 1328, 1072, 1360]]}, {"x": 1136, "y": 1337, "d": "down", "box": [1120, 1312, 1152, 1344], "turns": [[1136, 1296, 1136, 1328], [1136, 1328, 1136, 1360]]}, {"x": 1168, "y": 1337, "d": "down", "box": [1152, 1312, 1184, 1344], "turns": [[1168, 1296, 1168, 1328], [1168, 1328, 1168, 1360]]}, {"x": 1040, "y": 1452, "d": "up", "box": [1024, 1440, 1056, 1472], "turns": [[1040, 1488, 1040, 1456]]}, {"x": 1072, "y": 1452, "d": "up", "box": [1056, 1440, 1088, 1472], "turns": [[1072, 1488, 1072, 1456]]}, {"x": 1136, "y": 1452, "d": "up", "box": [1120, 1440, 1152, 1472], "turns": [[1136, 1488, 1136, 1456]]}, {"x": 1168, "y": 1452, "d": "up", "box": [1152, 1440, 1184, 1472], "turns": [[1168, 1488, 1168, 1456]]}, {"x": 976, "y": 1388, "d": "right", "box": [960, 1376, 992, 1408], "turns": [[944, 1392, 976, 1392]]}, {"x": 1232, "y": 1388, "d": "left", "box": [1216, 1376, 1248, 1408], "turns": [[1264, 1392, 1232, 1392]]}];
const ROOMS = [["room1", 78, 64, 398, 408], ["room2", 398, 64, 718, 408], ["room3", 718, 64, 1038, 408], ["room4", 1038, 64, 1358, 408], ["presentation", 1486, 544, 1902, 920], ["pantry", 78, 1208, 494, 1568], ["meeting", 878, 1208, 1358, 1568], ["gym", 1358, 1208, 1902, 1568]];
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

let seated = null;       // the seat you are on, or just got up from
let busy = false;        // true while the script itself is moving you
let facing = null;       // the way you really face, as reported by the game
const FEET = 12;         // the game finds your tile from your feet, below the point it reports
let last = null;

const inBox = (s, p) => p.x >= s.box[0] && p.x < s.box[2] && p.y >= s.box[1] && p.y < s.box[3];
const dist = (s, p) => Math.hypot(s.x - p.x, s.y - p.y);
const seatAt = (p) => SEATS.filter((s) => inBox(s, p)).sort((a, b) => dist(a, p) - dist(b, p))[0];

async function sit(s) {
  busy = true;
  seated = s;
  try {
    // The game only turns you if the step lasts more than one drawn frame. Speed 10 does that down to about
    // 6 frames a second. Slower computers get a second, much slower try.
    for (const [speed, ax, ay, bx, by] of [10, 1].flatMap((v) => s.turns.map((t) => [v, ...t]))) {
      if (facing === s.d) break;
      await WA.player.teleport(ax, ay - FEET);
      const r = await WA.player.moveTo(bx, by, speed);
      if (r && r.cancelled) return;                    // you pressed a key: leave you alone
      await WA.player.teleport(s.x, s.y);
      await pause(250);                                // time for the game to report the new direction
    }
    await WA.player.teleport(s.x, s.y);
  } catch (e) { console.warn('FM seats: could not sit', e); } finally { busy = false; }
}
function seats(p) {
  if (busy) return;
  const still = last && Math.hypot(p.x - last.x, p.y - last.y) < 1;
  last = p;
  if (seated && !inBox(seated, p) && dist(seated, p) > 20) seated = null;   // properly walked off
  const s = seatAt(p);
  if (still && s && s !== seated) sit(s);
}
function moved(e) {
  if (e && e.direction) facing = e.direction === 'top' ? 'up' : e.direction;
  check();
}

let tracking = false;
async function check() {
  try {
    const people = [await WA.player.getPosition()];
    walkedTo(people[0]);
    if (tracking) for (const p of WA.players.list()) people.push(p.position);
    DOORS.forEach((d, i) => { state[i].target = people.some((p) => near(d, p)) ? 2 : 0; animate(i); });
  } catch (e) { console.warn('FM doors: skipped a check', e); }
}
// ---- voice areas ------------------------------------------------------------------------
// Everyone in the same area hears each other, however far apart they are. Each enclosed room is its own
// area; the hall, foyer, stairs, upstairs walkway and loft are one big living room.
//
// Each area has two groups: a silent list of who is there, and the live voice group. You only join the
// voice group while someone else is in the area, so your mic and camera are not kept on when you are alone.
const EDGE = 8;             // how far past the middle of a doorway you go before you switch, so standing in it does not flicker
const REJOIN = 2000;        // ms before going back into a group you just left: any sooner and the game can leave you in none
const LIVE = ['cameraState', 'microphoneState', 'screenSharingState', 'availabilityStatus'];

let area = null, list = null, voice = null;            // where you are, who is there, and the live group
let working = false, again = false;
const leftAt = new Map();

const within = ([, l, t, r, b], p, m) => p.x > l - m && p.x < r + m && p.y > t - m && p.y < b + m;
function areaAt(p, now) {
  const stay = ROOMS.find((r) => r[0] === now && within(r, p, EDGE));
  return (stay || ROOMS.find((r) => within(r, p, now ? -EDGE : 0)) || ['living'])[0];
}
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const groupName = (a, kind) => `fm-office-${[...String(WA.room.id)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7) >>> 0}-${a}-${kind}`;
const isMe = (u) => u.spaceUserId.endsWith(`_${WA.player.playerId}`);

async function join(a, kind, share) {
  const name = groupName(a, kind), soon = REJOIN - (Date.now() - (leftAt.get(name) || 0));
  if (soon > 0) { await wait(soon); if (a !== area) return null; }     // you walked on in the meantime
  let late = false;
  const asked = WA.spaces.joinSpace(name, 'everyone', share);
  asked.then((space) => { if (late) space.leave(); }, () => {});
  const space = await Promise.race([asked, wait(12000).then(() => { late = true; throw new Error(`no answer for ${name}`); })]);
  return { a, name, space, people: new Set() };
}
function quit(group) {
  leftAt.set(group.name, Date.now());
  try { group.space.leave(); } catch (e) { console.warn('FM voice: already left', e); }
  return null;
}
async function tend() {                                 // bring the groups in line with where you are and who is there
  if (working) { again = true; return; }
  working = true;
  try {
    do {
      again = false;
      if (voice && (voice.a !== area || !list || !list.people.size)) voice = quit(voice);
      if (list && list.a !== area) list = quit(list);
      if (!list) {
        const g = await join(area, 'list', ['availabilityStatus']);
        again = true;
        if (!g) continue;
        list = g;
        g.space.userJoinedObservable.subscribe((u) => { if (!isMe(u) && !g.people.has(u.spaceUserId)) { g.people.add(u.spaceUserId); tend(); } });
        g.space.userLeftObservable.subscribe((u) => { if (g.people.delete(u.spaceUserId)) tend(); });
      } else if (!voice && list.people.size) {
        voice = await join(area, 'voice', LIVE);
        again = true;
      }
    } while (again);
  } catch (e) {
    console.warn('FM voice: trying again shortly', e);
    setTimeout(tend, 3000);
  } finally { working = false; }
}
function walkedTo(p) {
  if (!WA.spaces) return;
  const next = areaAt(p, area);
  if (next === area) return;
  area = next;
  tend();
}

async function backup() {
  await check();
  try { seats(await WA.player.getPosition()); } catch (e) { console.warn('FM seats: skipped a check', e); }
  setTimeout(backup, POLL);
}

// the shared music player sits in the bottom left corner and looks after itself (music.html)
async function openPlayer() {
  await WA.ui.website.open({
    url: new URL('music.html?v=2b5c3690', WA.room.mapURL).href,
    allowApi: true,
    allowPolicy: 'autoplay; encrypted-media; picture-in-picture',
    position: { vertical: 'bottom', horizontal: 'left' },
    size: { width: '48px', height: '48px' },
    margin: { left: '12px', bottom: '12px' },
  });
}

WA.onInit().then(async () => {
  for (const d of DOORS) {
    WA.room.showLayer(`${d.name}-closed`);
    WA.room.hideLayer(`${d.name}-half`);
    WA.room.hideLayer(`${d.name}-open`);
  }
  WA.player.onPlayerMove(moved);
  openPlayer().catch((e) => console.warn('FM music: could not open the player', e));   // never takes doors or seats down with it
  backup();
  // Other people open doors too, so you see them walk in and out.
  try {
    await WA.players.configureTracking({ players: true, movement: true });
    tracking = true;
    const moves = typeof WA.players.onPlayerMoves === 'function' ? WA.players.onPlayerMoves() : WA.players.onPlayerMoves;
    for (const events of [moves, WA.players.onPlayerEnters, WA.players.onPlayerLeaves]) events.subscribe(check);
  } catch (e) { console.warn('FM doors: only reacting to you', e); }
}).catch((e) => console.error('FM doors failed to start', e));
