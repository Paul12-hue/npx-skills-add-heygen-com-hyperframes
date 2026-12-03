// The player's own video for the cozy bench: picked from the device, kept in this browser
// (IndexedDB, never uploaded anywhere) and played full-screen while the fox sits there.
const DB = 'snowfall-cozy-video', KEY = 'cozy';
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('v');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  try {
    const db = await idb();
    return await new Promise((res) => {
      const t = db.transaction('v', mode), q = fn(t.objectStore('v'));
      t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => res(null);
    });
  } catch (e) { return null; }
}

export function setupCozyVideo(G) {
  const vid = document.getElementById('cozyvid'), btn = document.getElementById('vidbtn'), del = document.getElementById('viddel'), pick = document.getElementById('vidpick');
  if (!vid) return;
  let url = null;
  const set = (blob) => {
    if (url) URL.revokeObjectURL(url);
    url = blob ? URL.createObjectURL(blob) : null;
    if (url) { vid.src = url; vid.load(); } else { vid.removeAttribute('src'); vid.load(); }
    document.body.classList.toggle('hasvid', !!url);
  };
  tx('readonly', (s) => s.get(KEY)).then((b) => { if (b) set(b); });

  G.cozyVid = { playing: false };
  // called straight from the tap that sits the fox down, so iOS lets it play with sound
  G.cozyVidStart = () => {
    if (!url) return;
    G.cozyVid.playing = true; document.body.classList.add('cozyvid');
    if (typeof Sound !== 'undefined') Sound.setDucked(true);
    try { vid.currentTime = 0; } catch (e) {}
    vid.muted = false;
    const p = vid.play();
    if (p) p.catch(() => { vid.muted = true; vid.play().catch(() => {}); });
  };
  G.cozyVidStop = () => {
    if (!G.cozyVid.playing) return;
    G.cozyVid.playing = false; document.body.classList.remove('cozyvid');
    if (typeof Sound !== 'undefined') Sound.setDucked(false);
    setTimeout(() => { if (!G.cozyVid.playing) vid.pause(); }, 1600);
  };
  const tap = (el, fn) => {
    el.addEventListener('touchstart', (e) => { e.stopPropagation(); }, { passive: true });
    el.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
  };
  tap(btn, () => pick.click());
  tap(del, () => { tx('readwrite', (s) => s.delete(KEY)); G.cozyVidStop(); set(null); });
  pick.addEventListener('change', () => {
    const f = pick.files && pick.files[0]; pick.value = '';
    if (!f) return;
    set(f); tx('readwrite', (s) => s.put(f, KEY));
    if (G.cozy) { G.cozyVid.playing = false; G.cozyVidStart(); }
  });
  // a tap on the picture brings the sound back if the browser started it muted
  vid.addEventListener('click', () => { if (vid.muted) { vid.muted = false; vid.play().catch(() => {}); } });
}
