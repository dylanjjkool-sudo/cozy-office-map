// FM's shared music player. Everyone sees one queue and hears the same moment of the same song.
// Shared by the whole room (WA.state.fmMusic): what is queued, playing or paused, and when it started.
// Personal: volume, "off for me", and silence while you are in a quiet room.
const QUIET = [[78, 64, 398, 416], [398, 64, 718, 416], [718, 64, 1038, 416], [1038, 64, 1358, 416], [1486, 544, 1888, 928]];          // pixel boxes with no music: the four rooms and the presentation room
const SOFT = [[878, 1216, 1344, 1536], [1408, 224, 1856, 416]];            // turned down here so calls stay clear: meeting table and loft table
const MAX = 60, KEY = 'fmMusic';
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
let st = clean();
const current = () => st.queue[0];
const position = () => (st.playing ? Math.max(0, (Date.now() - st.at) / 1000) : st.pos);
const key = () => Math.random().toString(36).slice(2, 10);
const say = (text, bad) => { $('msg').textContent = text || ''; $('msg').className = bad ? 'bad' : ''; };
function save(change) {
  st = clean({ ...st, ...change });
  WA.state.saveVariable(KEY, st).catch((e) => { console.warn('FM music: could not share', e); say('Could not update the shared queue. Try again.', true); });
  render(); sync();
}
function add(songs) {
  const room = MAX - st.queue.length;
  if (room <= 0) return say(`The queue is full (${MAX} songs).`, true);
  me.on = true; remember();
  const fresh = !st.queue.length;
  save({ queue: [...st.queue, ...songs.slice(0, room)], ...(fresh ? { playing: true, at: Date.now(), pos: 0 } : {}) });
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
  if (!got.list) { add([await titled(got)]); return say('Added.'); }
  const ids = await playlist(got.list);
  if (!ids.length) return say('Could not open that playlist. Is it public?', true);
  add(await Promise.all(ids.slice(0, MAX).map((id) => titled({ t: 'yt', id }))));
  say(`Added ${Math.min(ids.length, MAX)} songs.`);
}

// ---- playing ------------------------------------------------------------------------
const me = { on: true, vol: 35 };
try { Object.assign(me, JSON.parse(localStorage.getItem('fm-music') || '{}')); } catch { /* storage may be blocked */ }
const remember = () => { try { localStorage.setItem('fm-music', JSON.stringify(me)); } catch { /* fine */ } };
let quiet = false, soft = false, talking = 0;
let yt = null, ytReady = null, loaded = null, lastCommand = 0, volume = 0, fade = null;
const audio = $('audio');
const wanted = () => (st.playing && me.on && !quiet ? current() : undefined);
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
  const c = current(); if (!c) return;
  const end = st.at + length * 1000;                 // carry on exactly where the song ended, unless that was a while ago
  setTimeout(() => next(c.k, Date.now() - end < 30000 && end <= Date.now() ? end : 0), Math.random() * 500);
}
function ytState(e) {
  if (e.data === 0 && wanted()) finished(yt.getDuration());
  if (e.data === 1) { say(''); if (!wanted()) yt.pauseVideo(); }
  if (e.data === 2 && wanted() && Date.now() - lastCommand > 1500) { me.on = false; remember(); render(); }   // you clicked the video to pause it: that is just for you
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
function expand(full) { mode = full ? 'full' : 'mini'; if (full && !me.on) { me.on = true; remember(); sync(); } render(); if (!full) back(); }
function render() {
  const c = current(), video = c && c.t === 'yt' && wanted() === c;
  const show = mode === 'full' ? 'full' : wanted() ? 'mini' : 'pill';
  $('box').className = `${show}${video ? '' : ' novideo'}`;
  // YouTube asks that its video stays visible (at least 200 x 200) while it plays, so the small view keeps it on screen
  const [w, h] = show === 'full' ? [320, video ? 560 : 360] : show === 'mini' ? [260, video ? 246 : 46] : [48, 48];
  if (site && size !== `${w}x${h}`) { size = `${w}x${h}`; site.size = { width: `${w}px`, height: `${h}px` }; }
  $('pill').title = quiet ? 'Music is off in this room' : !me.on ? 'Music is off for you' : 'Music';
  $('pill').style.opacity = quiet || !me.on ? 0.5 : 1;
  $('now').textContent = c ? c.title : 'Nothing playing';
  $('play').textContent = st.playing ? '\u23F8' : '\u25B6';
  $('mine').textContent = me.on ? '\u{1F50A}' : '\u{1F507}';
  $('mine').title = me.on ? 'Turn off just for me' : 'Turn on for me';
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
$('mine').onclick = () => { me.on = !me.on; remember(); render(); sync(); back(); };
$('loop').onchange = () => save({ loop: $('loop').checked });
$('vol').value = me.vol;
$('vol').oninput = () => { me.vol = Number($('vol').value); remember(); clearInterval(fade); if (wanted()) setVolume(loudness()); };
$('form').onsubmit = (e) => { e.preventDefault(); submit($('link').value).catch((err) => { console.warn('FM music:', err); say('Something went wrong. Try again.', true); }); };
document.addEventListener('click', () => { if (wanted() && audio.src && audio.paused && current().t === 'audio') sync(); });

function moved(p) {
  const q = inside(QUIET, p), s = inside(SOFT, p);
  if (q === quiet && s === soft) return;
  quiet = q; soft = s; render(); sync();
}
WA.onInit().then(async () => {
  try { site = await WA.ui.website.getById(WA.iframeId); } catch (e) { console.warn('FM music: cannot resize', e); }
  st = clean(WA.state[KEY]);
  WA.state.onVariableChange(KEY).subscribe((v) => { st = clean(v); render(); sync(); });
  moved(await WA.player.getPosition());
  WA.player.onPlayerMove(moved);
  setInterval(async () => { try { moved(await WA.player.getPosition()); } catch { /* next time */ } if (wanted()) sync(); }, 1000);
  try {                                                // turn down while you talk to someone
    WA.player.meetings.onJoin().subscribe((m) => { talking += 1; sync(); m.onLeave().subscribe(() => { talking = Math.max(0, talking - 1); sync(); }); });
  } catch (e) { console.warn('FM music: cannot tell when you are talking', e); }
  try { WA.ui.actionBar.addButton({ id: 'fm-music', label: 'Music', callback: () => expand(mode !== 'full') }); } catch (e) { console.warn('FM music: no button', e); }
  let prompt = null;
  WA.room.area.onEnter('jukebox').subscribe(() => { prompt = WA.ui.displayActionMessage({ message: 'Press SPACE to pick the music', callback: () => expand(true) }); });
  WA.room.area.onLeave('jukebox').subscribe(() => { if (prompt) prompt.remove(); prompt = null; });
  render(); sync();
}).catch((e) => console.error('FM music failed to start', e));
