// FM's music player. There are five queues: one for the hall and one for each personal room.
// Where you stand decides which one you hear and control. Everyone in the same place hears the same moment.
// Shared (WA.state, one variable per queue): what is queued, playing or paused, and when it started.
// Personal: volume, "off for me" (per queue), and silence while you are in a quiet room.
const HALL = { key: 'fmMusic', name: 'the office', color: '#ffb144' };
const STATIONS = [{"key": "fmMusic1", "name": "Dylan's room", "color": "#ffb144", "box": [78, 64, 398, 408], "spot": "music-1"}, {"key": "fmMusic2", "name": "Ocean's room", "color": "#3f9dff", "box": [398, 64, 718, 408], "spot": "music-2"}, {"key": "fmMusic3", "name": "Junwei's room", "color": "#a47bff", "box": [718, 64, 1038, 408], "spot": "music-3"}, {"key": "fmMusic4", "name": "Lex's room", "color": "#46dca0", "box": [1038, 64, 1358, 408], "spot": "music-4"}];    // the four rooms: { key, name, color, box, spot }
const QUIET = [[1486, 544, 1902, 920]];          // pixel boxes with no music at all: the presentation room
const SOFT = [[878, 1216, 1344, 1536]];            // turned down here so talking stays clear: the meeting room
const MAX = 60;
const EDGE = 8;                   // how far past the doorway you go before the music switches, so standing in it does not flicker
const $ = (id) => document.getElementById(id);
const inside = (boxes, p) => boxes.some(([a, b, c, d]) => p.x >= a && p.x < c && p.y >= b && p.y < d);

// ---- shared queue ---------------------------------------------------------------
// Anyone in the room can write this, so check every field before trusting it.
const song = (q) => q && typeof q.k === 'string' && typeof q.title === 'string'
  && ((q.t === 'yt' && /^[\w-]{11}$/.test(q.id)) || (q.t === 'audio' && /^https:\/\//.test(q.id)));
function clean(v) {
  const o = v && typeof v === 'object' ? v : {};
  return {
    queue: Array.isArray(o.queue) ? o.queue.filter(song).slice(0, MAX) : [],
    playing: o.playing !== false, loop: o.loop !== false,
    at: Number.isFinite(o.at) ? o.at : Date.now(), pos: Number.isFinite(o.pos) ? Math.max(0, o.pos) : 0,
  };
}
const queues = Object.fromEntries([HALL, ...STATIONS].map((c) => [c.key, clean()]));
let here = HALL, st = queues[HALL.key];       // the queue you are listening to right now
function put(ch, value) { queues[ch.key] = clean(value); if (ch === here) { st = queues[ch.key]; render(); sync(); } }
const current = () => st.queue[0];
const position = () => (st.playing ? Math.max(0, (Date.now() - st.at) / 1000) : st.pos);
const key = () => Math.random().toString(36).slice(2, 10);
const say = (text, bad) => { $('msg').textContent = text || ''; $('msg').className = bad ? 'bad' : ''; };
function save(change, ch = here) {
  put(ch, { ...queues[ch.key], ...change });
  WA.state.saveVariable(ch.key, queues[ch.key]).catch((e) => { console.warn('FM music: could not share', e); say('Could not update the shared queue. Try again.', true); });
}
function add(songs, ch) {                          // ch: where you pasted the link, even if you have walked on since
  const { queue } = queues[ch.key], room = MAX - queue.length;
  if (room <= 0) { say(`The queue is full (${MAX} songs).`, true); return false; }
  turn(true, ch);
  save({ queue: [...queue, ...songs.slice(0, room)], ...(queue.length ? {} : { playing: true, at: Date.now(), pos: 0 }) }, ch);
  return true;
}
function next(k, startAt, drop) {                  // k guards against several people skipping the same song at once
  const c = current();
  if (!c || c.k !== k) return;
  const rest = st.queue.slice(1);
  save({ queue: st.loop && !drop ? [...rest, { ...c, k: key() }] : rest, playing: true, at: startAt || Date.now(), pos: 0 });
}
function jump(k) {
  const i = st.queue.findIndex((q) => q.k === k);
  if (i > 0) save({ queue: [st.queue[i], ...st.queue.slice(1, i), ...st.queue.slice(i + 1), ...(st.loop ? [st.queue[0]] : [])], playing: true, at: Date.now(), pos: 0 });
}
const remove = (k) => (current() && current().k === k ? next(k, 0, true) : save({ queue: st.queue.filter((q) => q.k !== k) }));
const pauseAll = () => save(st.playing ? { playing: false, pos: position() } : { playing: true, at: Date.now() - st.pos * 1000 });

// ---- adding songs ----------------------------------------------------------------
function read(text) {
  let u; try { u = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`); } catch { return null; }
  if (/\s/.test(text) || !u.hostname.includes('.')) return null;
  const h = u.hostname.replace(/^(www|m|music)\./, '');
  if (h === 'youtu.be' || h === 'youtube.com' || h === 'youtube-nocookie.com') {
    if (u.pathname === '/playlist' && u.searchParams.get('list')) return { list: u.searchParams.get('list') };
    const id = h === 'youtu.be' ? u.pathname.slice(1, 12) : u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/) || [])[1];
    return /^[\w-]{11}$/.test(id || '') ? { t: 'yt', id } : null;
  }
  if (/(^|\.)spotify\.com$|(^|\.)music\.apple\.com$|(^|\.)soundcloud\.com$/.test(u.hostname)) return { no: true };
  return u.protocol === 'https:' ? { t: 'audio', id: u.href } : null;
}
async function titled(s) {
  let title = s.t === 'audio' ? decodeURIComponent(s.id.split('/').pop() || '') || new URL(s.id).hostname : 'YouTube video';
  if (s.t === 'yt') try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${s.id}`)}`);
    if (r.ok) title = (await r.json()).title || title;
  } catch { /* the title is a nicety */ }
  return { k: key(), t: s.t, id: s.id, title: String(title).slice(0, 90), by: String(WA.player.name || 'Someone').slice(0, 24) };
}
async function submit(text) {
  const ch = here;
  text = text.trim();
  if (!text) return;
  const got = read(text);
  if (got && got.no) return say('Only YouTube links work here. Find the same song on YouTube.', true);
  if (!got) {                                       // not a link: look it up on YouTube in a new tab
    window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(text)}`, '_blank', 'noopener');
    return say('Opened YouTube. Copy the link of the song you want and paste it here.');
  }
  $('link').value = '';
  say('Adding…');
  if (!got.list) { if (add([await titled(got)], ch)) say('Added.'); return; }
  const ids = await playlist(got.list);
  if (!ids.length) return say('Could not open that playlist. Is it public?', true);
  if (add(await Promise.all(ids.slice(0, MAX).map((id) => titled({ t: 'yt', id }))), ch)) say(`Added ${Math.min(ids.length, MAX)} songs.`);
}

// ---- playing ------------------------------------------------------------------------
const me = { vol: 35, off: {} };                   // off: queues you turned off just for yourself
try {
  const old = JSON.parse(localStorage.getItem('fm-music') || '{}');
  if (Number.isFinite(old.vol)) me.vol = old.vol;
  me.off = old.off && typeof old.off === 'object' ? old.off : old.on === false ? { [HALL.key]: true } : {};     // the first version had one switch for everything
} catch { /* storage may be blocked */ }
const remember = () => { try { localStorage.setItem('fm-music', JSON.stringify(me)); } catch { /* fine */ } };
const isOn = () => !me.off[here.key];
function turn(on, ch = here) { if (on) delete me.off[ch.key]; else me.off[ch.key] = true; remember(); }
let quiet = false, soft = false, talking = 0;
let yt = null, ytReady = null, loaded = null, lastCommand = 0, volume = 0, fade = null;
const audio = $('audio');
const wanted = () => (st.playing && isOn() && !quiet ? current() : undefined);
const loudness = () => me.vol * (talking > 0 ? 0.3 : soft ? 0.4 : 1);
function setVolume(v) { volume = v; audio.volume = v / 100; if (yt && yt.setVolume) yt.setVolume(Math.round(v)); }
function fadeTo(to, then) {
  clearInterval(fade);
  fade = setInterval(() => {
    const d = to - volume;
    if (Math.abs(d) < 3) { clearInterval(fade); setVolume(to); if (then) then(); } else setVolume(volume + Math.sign(d) * Math.max(3, Math.abs(d) / 5));
  }, 50);
}
const youtube = () => (ytReady = ytReady || new Promise((ok) => {
  window.onYouTubeIframeAPIReady = ok;
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.append(s);
}).then(() => new Promise((ok) => {
  yt = new YT.Player('yt', { width: '100%', height: '200', playerVars: { autoplay: 1, controls: 0, disablekb: 1, playsinline: 1, rel: 0, origin: location.origin },
    events: { onReady: ok, onStateChange: ytState, onError: ytError } });
})));
async function playlist(list) {                      // YouTube's own player can read a playlist without an API key
  await youtube();
  const holder = document.createElement('div'); $('tmp').append(holder);
  return new Promise((ok) => {
    const done = (ids) => { clearTimeout(t); try { p.destroy(); } catch { /* gone */ } $('tmp').textContent = ''; ok(ids || []); };
    const t = setTimeout(() => done([]), 9000);
    const p = new YT.Player(holder, { width: 200, height: 200, events: { onReady: () => p.cuePlaylist({ listType: 'playlist', list }), onStateChange: (e) => e.data === 5 && done(p.getPlaylist()), onError: () => done(p.getPlaylist && p.getPlaylist()) } });
  });
}
function finished(length) {
  const c = current(); if (!c || c.k !== loaded) return;     // that song belonged to a room you just left
  const end = st.at + length * 1000;                 // carry on exactly where the song ended, unless that was a while ago
  setTimeout(() => next(c.k, Date.now() - end < 30000 && end <= Date.now() ? end : 0), Math.random() * 500);
}
function ytState(e) {
  if (e.data === 0 && wanted()) finished(yt.getDuration());
  if (e.data === 1) { say(''); if (!wanted()) yt.pauseVideo(); }
  if (e.data === 2 && wanted() && Date.now() - lastCommand > 1500) { turn(false); render(); }   // you clicked the video to pause it: that is just for you
}
function ytError(e) {
  const c = current(); if (!c || c.k !== loaded) return;
  if (e.data === 153) return say('YouTube blocked the player here.', true);
  say(`"${c.title}" can't be played outside YouTube, so it was skipped.`, true);
  setTimeout(() => next(c.k, 0, true), Math.random() * 500);
}
audio.addEventListener('ended', () => finished(audio.duration));
audio.addEventListener('error', () => { const c = current(); if (c && c.t === 'audio' && c.k === loaded) { say(`Could not play "${c.title}".`, true); next(c.k, 0, true); } });

async function sync() {
  const c = wanted();
  if (!c) { fadeTo(0, () => { if (wanted()) return; lastCommand = Date.now(); if (yt && yt.pauseVideo) yt.pauseVideo(); audio.pause(); }); return; }
  if (c.t === 'yt') {
    audio.pause();
    await youtube();
    if ((wanted() || {}).k !== c.k) return;
    const s = yt.getPlayerState(), len = yt.getDuration() || 0, live = yt.getVideoData && (yt.getVideoData() || {}).isLive;
    if (loaded !== c.k) { loaded = c.k; lastCommand = Date.now(); setVolume(0); yt.loadVideoById({ videoId: c.id, startSeconds: position() }); }
    else if (s === 1 && !live && len && Math.abs(yt.getCurrentTime() - position()) > 2.5) { if (position() > len) finished(len); else yt.seekTo(position(), true); }
    else if (s === 2 || s === 5) { lastCommand = Date.now(); if (len && !live && position() > len) finished(len); else { if (!live) yt.seekTo(position(), true); yt.playVideo(); } }
  } else {
    lastCommand = Date.now(); if (yt && yt.pauseVideo) yt.pauseVideo();
    if (loaded !== c.k) { loaded = c.k; setVolume(0); audio.src = c.id; }
    const len = audio.duration;
    if (Number.isFinite(len) && position() > len) return finished(len);
    if (Number.isFinite(len) && Math.abs(audio.currentTime - position()) > 2.5) audio.currentTime = position();
    if (audio.paused) audio.play().catch(() => say('Click anywhere in this box to hear the music.'));
  }
  if (Math.abs(volume - loudness()) > 1) fadeTo(loudness());
}

// ---- the panel ---------------------------------------------------------------------------
let mode = 'pill', site = null, size = '';
const back = () => { if (document.activeElement) document.activeElement.blur(); try { window.parent.focus(); } catch { /* keep going */ } };   // hand the arrow keys back to the game
function expand(full) { mode = full ? 'full' : 'mini'; if (full && !isOn()) { turn(true); sync(); } render(); if (!full) back(); }
function render() {
  const c = current(), video = c && c.t === 'yt' && wanted() === c;
  const show = mode === 'full' ? 'full' : wanted() ? 'mini' : 'pill';
  $('box').className = `${show}${video ? '' : ' novideo'}`;
  // YouTube asks that its video stays visible (at least 200 x 200) while it plays, so the small view keeps it on screen
  const [w, h] = show === 'full' ? [320, video ? 584 : 384] : show === 'mini' ? [260, video ? 246 : 46] : [48, 48];
  if (site && size !== `${w}x${h}`) { size = `${w}x${h}`; site.size.height = `${h}px`; site.size.width = `${w}px`; }   // one at a time: setting both at once makes the width copy the height
  document.documentElement.style.setProperty('--accent', here.color);
  $('where').textContent = quiet ? 'No music in here' : `Music in ${here.name}`;
  $('pill').title = quiet ? 'Music is off in this room' : !isOn() ? 'Music is off for you' : $('where').textContent;
  $('pill').style.opacity = quiet || !isOn() ? 0.5 : 1;
  $('now').textContent = c ? c.title : 'Nothing playing';
  $('play').textContent = st.playing ? '\u23F8' : '\u25B6';
  $('mine').textContent = isOn() ? '\u{1F50A}' : '\u{1F507}';
  $('mine').title = isOn() ? 'Turn off just for me' : 'Turn on for me';
  $('loop').checked = st.loop;
  $('queue').replaceChildren(...st.queue.map((q, i) => {
    const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('b'), by = document.createElement('span'), x = document.createElement('button');
    b.className = 'song'; t.textContent = q.title; by.textContent = i ? `Added by ${q.by || 'someone'}` : `${quiet ? 'Playing outside this room' : st.playing ? 'Playing now' : 'Paused'} · added by ${q.by || 'someone'}`;
    b.title = i ? 'Play this now' : ''; b.append(t, by); b.onclick = () => { jump(q.k); back(); };
    x.className = 'ico'; x.textContent = '\u2715'; x.title = 'Remove'; x.setAttribute('aria-label', `Remove ${q.title}`); x.onclick = () => remove(q.k);
    li.append(b, x); return li;
  }));
}
$('pill').onclick = () => expand(true);
$('now').onclick = () => expand(mode !== 'full');
$('close').onclick = () => expand(false);
$('play').onclick = () => { if (current()) pauseAll(); back(); };
$('skip').onclick = () => { if (current()) next(current().k); back(); };
$('mine').onclick = () => { turn(!isOn()); render(); sync(); back(); };
$('loop').onchange = () => save({ loop: $('loop').checked });
$('vol').value = me.vol;
$('vol').oninput = () => { me.vol = Number($('vol').value); remember(); clearInterval(fade); if (wanted()) setVolume(loudness()); };
$('form').onsubmit = (e) => { e.preventDefault(); submit($('link').value).catch((err) => { console.warn('FM music:', err); say('Something went wrong. Try again.', true); }); };
document.addEventListener('click', () => { if (wanted() && audio.src && audio.paused && current().t === 'audio') sync(); });

function moved(p) {
  const q = inside(QUIET, p), s = inside(SOFT, p), grow = ([l, t, r, b], m) => [[l - m, t - m, r + m, b + m]];
  const next = STATIONS.find((c) => inside(grow(c.box, c === here ? EDGE : -EDGE), p)) || HALL;
  if (q === quiet && s === soft && next === here) return;
  if (next !== here) say('');
  quiet = q; soft = s; here = next; st = queues[here.key]; render(); sync();
}
WA.onInit().then(async () => {
  try { site = await WA.ui.website.getById(WA.iframeId); } catch (e) { console.warn('FM music: cannot resize', e); }
  for (const ch of [HALL, ...STATIONS]) {
    put(ch, WA.state[ch.key]);
    WA.state.onVariableChange(ch.key).subscribe((v) => put(ch, v));
  }
  moved(await WA.player.getPosition());
  WA.player.onPlayerMove(moved);
  setInterval(async () => { try { moved(await WA.player.getPosition()); } catch { /* next time */ } if (wanted()) sync(); }, 1000);
  try {                                                // turn down while you talk to someone
    WA.player.meetings.onJoin().subscribe((m) => { talking += 1; sync(); m.onLeave().subscribe(() => { talking = Math.max(0, talking - 1); sync(); }); });
  } catch (e) { console.warn('FM music: cannot tell when you are talking', e); }
  let prompt = null;
  for (const [spot, name] of [['jukebox', HALL.name], ...STATIONS.map((c) => [c.spot, c.name])]) {
    WA.room.area.onEnter(spot).subscribe(() => { if (prompt) prompt.remove(); prompt = WA.ui.displayActionMessage({ message: `Press SPACE to pick the music in ${name}`, callback: () => expand(true) }); });
    WA.room.area.onLeave(spot).subscribe(() => { if (prompt) prompt.remove(); prompt = null; });
  }
  render(); sync();
}).catch((e) => console.error('FM music failed to start', e));
