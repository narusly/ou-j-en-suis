// Où j'en suis : suivi d'animés, de séries et de scans.
// Appli web installable (PWA), sans serveur : la liste reste sur le téléphone (localStorage).
// Infos des titres : AniList (animés, mangas, manhwas) et TVmaze (séries), deux API publiques sans clé.

const VERSION = '1.0.0';
const KEY = 'ojes.v1';
const MIN = 60000;
const HOUR = 3600000;
const DAY = 86400000;
const REFRESH_EVERY = 3 * HOUR;

const TYPES = {
  anime: { label: 'Animé', plural: 'Animés', unit: 'Ép.', short: 'ép.', one: 'épisode', many: 'épisodes', verb: 'vu', idx: 0 },
  serie: { label: 'Série', plural: 'Séries', unit: 'É', short: 'ép.', one: 'épisode', many: 'épisodes', verb: 'vu', idx: 1 },
  scan: { label: 'Scan', plural: 'Scans', unit: 'Ch.', short: 'ch.', one: 'chapitre', many: 'chapitres', verb: 'lu', idx: 2 },
};
const STATUS = {
  current: { one: 'En cours', many: 'En cours' },
  planned: { one: 'À voir', many: 'À voir / lire', scan: 'À lire' },
  completed: { one: 'Terminé', many: 'Terminés' },
  paused: { one: 'En pause', many: 'En pause' },
  dropped: { one: 'Abandonné', many: 'Abandonnés' },
};
const STATUS_ORDER = ['current', 'planned', 'completed', 'paused', 'dropped'];
const statusLabel = (s, type) => (type === 'scan' && STATUS[s].scan) || STATUS[s].one;

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

/* ---------------------------------------------------------------- outils */

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = new Intl.NumberFormat('fr-FR');
const n = (x) => nf.format(x);
const now = () => Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const plural = (k, one, many) => `${n(k)} ${k > 1 ? many : one}`;
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
function clampInt(v, lo, hi) {
  const x = parseInt(String(v).trim(), 10);
  if (!Number.isFinite(x)) return null;
  return Math.max(lo, Math.min(hi, x));
}
function dayKey(t = now()) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const DF = {
  short: new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }),
  long: new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }),
  time: new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }),
  wd: new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }),
  date: new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }),
};
function dayDiff(t) {
  const a = new Date(t); a.setHours(0, 0, 0, 0);
  const b = new Date(); b.setHours(0, 0, 0, 0);
  return Math.round((a - b) / DAY);
}
function dayName(t, long = false) {
  const d = dayDiff(t);
  if (d === 0) return "aujourd'hui";
  if (d === 1) return 'demain';
  return (long ? DF.long : DF.short).format(t);
}
const whenText = (t, long = false) => `${dayName(t, long)} à ${DF.time.format(t)}`;
function relTime(t) {
  const ms = t - now();
  if (ms <= 0) return 'déjà sorti';
  if (ms < HOUR) return `dans ${Math.max(1, Math.round(ms / MIN))} min`;
  if (ms < DAY) return `dans ${Math.round(ms / HOUR)} h`;
  return `dans ${Math.round(ms / DAY)} j`;
}
function ago(t) {
  if (!t) return 'jamais';
  const ms = now() - t;
  if (ms < MIN) return "à l'instant";
  if (ms < HOUR) return `il y a ${Math.round(ms / MIN)} min`;
  if (ms < DAY) return `il y a ${Math.round(ms / HOUR)} h`;
  const d = Math.round(ms / DAY);
  return d < 60 ? `il y a ${d} j` : `le ${DF.date.format(t)}`;
}
function fmtDuration(min) {
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `${n(h)} h`;
  const d = Math.floor(h / 24);
  const r = h % 24;
  return r ? `${n(d)} j ${r} h` : `${n(d)} j`;
}

const svg = (d, cls = 'i sm') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  x: svg('<path d="M18 6 6 18M6 6l12 12"/>', 'i'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  ext: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  refresh: svg('<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5L20 16M20 20v-4h-4"/>', 'i'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', 'i'),
  share: svg('<path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'),
};

/* ---------------------------------------------------------------- données */

function emptyDb() {
  return { v: 1, items: [], history: {}, meta: {} };
}
function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    const d = raw ? JSON.parse(raw) : null;
    if (d && Array.isArray(d.items)) {
      d.history = isObj(d.history) ? d.history : {};
      d.meta = isObj(d.meta) ? d.meta : {};
      return d;
    }
  } catch (e) {
    // Données illisibles : on en garde une copie avant de repartir de zéro.
    try { if (raw) localStorage.setItem(`${KEY}.illisible`, raw); } catch (e2) { /* rien */ }
  }
  return emptyDb();
}

let db = load();
const ui = { tab: 'current', type: 'all', libStatus: 'all', libSort: 'recent', libQuery: '', refreshing: false, chartSel: null, persisted: false };

let saveTimer = null;
let saveWarned = false;
function save() {
  clearTimeout(saveTimer);
  saveTimer = null;
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    saveWarned = false;
  } catch (e) {
    if (!saveWarned) toast("Impossible d'enregistrer sur ce téléphone (stockage plein ou bloqué).");
    saveWarned = true;
  }
}
function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 400);
}
const byId = (id) => db.items.find((i) => i.id === id);
const touch = (it) => { it.updated = now(); save(); };

function logHistory(type, d) {
  const k = dayKey();
  const i = TYPES[type].idx;
  const arr = db.history[k] || (db.history[k] = [0, 0, 0]);
  arr[i] = Math.max(0, (arr[i] || 0) + d);
}
function pruneHistory() {
  const limit = dayKey(now() - 400 * DAY);
  for (const k of Object.keys(db.history)) if (k < limit) delete db.history[k];
}

/* ---------------------------------------------------------------- progression */

const seasonsOf = (it) => (Array.isArray(it.seasons) ? it.seasons : []);
const firstSeasonN = (it) => seasonsOf(it)[0]?.n ?? 1;

// Nombre d'épisodes ou de chapitres vus.
function watched(it) {
  if (it.type !== 'serie') return it.p || 0;
  const ss = seasonsOf(it);
  if (!ss.length) return it.w || 0;
  let w = 0;
  let found = false;
  for (const s of ss) {
    if (s.n < it.ps) w += s.c;
    else if (s.n === it.ps) { w += Math.min(it.pe || 0, s.c); found = true; }
  }
  if (!found) w += it.pe || 0;
  return w;
}

// Nombre d'épisodes déjà sortis (null si inconnu).
function available(it) {
  const t = now();
  if (it.type === 'anime') {
    if (it.next) return it.next.at <= t ? it.next.ep : it.next.ep - 1;
    return it.airing === 'FINISHED' ? it.total : null;
  }
  if (it.type === 'serie') {
    if (it.aired == null) return null;
    return it.aired + (it.next && it.next.at <= t ? 1 : 0);
  }
  return it.airing === 'FINISHED' ? it.total : null;
}
function behind(it) {
  const a = available(it);
  return a == null ? 0 : Math.max(0, a - watched(it));
}
const isAiring = (it) => !!it.airing && it.airing !== 'FINISHED' && it.airing !== 'CANCELLED';
const isCatchup = (it) => behind(it) > 0 && isAiring(it)
  && (it.status === 'current' || it.status === 'paused' || (it.status === 'completed' && it.type === 'serie'));
function isDone(it) {
  if (!it.total) return false;
  if (it.src !== 'manuel' && it.airing !== 'FINISHED') return false;
  return watched(it) >= it.total;
}

function posFromCount(ss, count) {
  let left = Math.max(0, count);
  for (const s of ss) {
    if (left <= s.c) return { ps: s.n, pe: left };
    left -= s.c;
  }
  const last = ss[ss.length - 1];
  return { ps: last.n, pe: last.c };
}
function fillToEnd(it) {
  const target = it.airing === 'FINISHED' || it.src === 'manuel' ? it.total : (available(it) ?? it.total);
  if (target == null) return;
  if (it.type === 'serie') {
    const ss = seasonsOf(it);
    if (ss.length) Object.assign(it, posFromCount(ss, target));
  } else {
    it.p = Math.max(it.p || 0, target);
  }
}

function progressText(it) {
  const T = TYPES[it.type];
  if (it.type === 'serie') {
    if (!it.pe && it.ps <= firstSeasonN(it)) return `Pas commencée${it.total ? ` · ${n(it.total)} ép.` : ''}`;
    const cur = seasonsOf(it).find((s) => s.n === it.ps);
    return `S${it.ps} · É${it.pe || 0}${cur ? ` / ${cur.c}` : ''}`;
  }
  const w = it.p || 0;
  if (!w) return `Pas commencé${it.total ? ` · ${n(it.total)} ${T.short}` : ''}`;
  return `${T.unit} ${n(w)}${it.total ? ` / ${n(it.total)}` : ''}`;
}
const progressRatio = (it) => (it.total ? Math.min(1, watched(it) / it.total) : null);
const nextLabel = (it) => (it.type === 'serie' ? `S${it.next.s} · É${it.next.ep}` : `Ép. ${it.next.ep}`);

function airingLabel(it) {
  switch (it.airing) {
    case 'RELEASING': return it.type === 'scan' ? 'parution en cours' : 'diffusion en cours';
    case 'FINISHED': return it.type === 'scan' ? 'parution terminée' : it.type === 'serie' ? 'terminée' : 'terminé';
    case 'NOT_YET_RELEASED': return 'pas encore sorti';
    case 'HIATUS': return 'en pause';
    case 'CANCELLED': return 'annulé';
    default: return '';
  }
}

/* ---------------------------------------------------------------- API : AniList et TVmaze */

const AL_FIELDS = 'id siteUrl title { romaji english native } coverImage { large color } format status episodes chapters duration seasonYear startDate { year } countryOfOrigin nextAiringEpisode { episode airingAt }';
const Q_SEARCH = `query ($q: String, $type: MediaType) { Page(perPage: 20) { media(search: $q, type: $type, sort: SEARCH_MATCH, isAdult: false) { ${AL_FIELDS} } } }`;
const Q_IDS = `query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids) { ${AL_FIELDS} } } }`;

async function anilist(query, variables, signal) {
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal,
  });
  if (res.status === 429) throw new Error('AniList : trop de requêtes, réessaie dans une minute.');
  const j = await res.json().catch(() => null);
  if (!res.ok || !j || j.errors) throw new Error(j?.errors?.[0]?.message || `AniList : erreur ${res.status}`);
  return j.data;
}
const httpsOr = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : '');

function formatLabel(m) {
  if (m.format === 'MANGA') return { KR: 'Manhwa', CN: 'Manhua', TW: 'Manhua' }[m.countryOfOrigin] || 'Manga';
  return { TV: 'TV', TV_SHORT: 'Format court', MOVIE: 'Film', SPECIAL: 'Spécial', OVA: 'OAV', ONA: 'ONA', MUSIC: 'Clip', NOVEL: 'Light novel', ONE_SHOT: 'One shot' }[m.format] || '';
}
function fromAniList(m, type) {
  const title = m.title?.english || m.title?.romaji || m.title?.native || 'Sans titre';
  const sub = [m.title?.romaji, m.title?.native].find((x) => x && x !== title) || '';
  return {
    id: `al-${m.id}`, type, src: 'anilist', srcId: m.id, title, sub,
    cover: httpsOr(m.coverImage?.large), color: m.coverImage?.color || null,
    url: httpsOr(m.siteUrl), format: formatLabel(m), network: '',
    year: m.seasonYear || m.startDate?.year || null,
    airing: m.status || null,
    total: (type === 'anime' ? m.episodes : m.chapters) || null,
    runtime: m.duration || null,
    next: m.nextAiringEpisode ? { ep: m.nextAiringEpisode.episode, at: m.nextAiringEpisode.airingAt * 1000 } : null,
  };
}
async function searchAniList(q, type, signal) {
  const d = await anilist(Q_SEARCH, { q, type: type === 'anime' ? 'ANIME' : 'MANGA' }, signal);
  return d.Page.media.map((m) => fromAniList(m, type));
}

async function tvFetch(path, signal) {
  const res = await fetch(`https://api.tvmaze.com${path}`, { signal });
  if (res.status === 429) throw new Error('TVmaze : trop de requêtes, réessaie dans un instant.');
  if (!res.ok) throw new Error(`TVmaze : erreur ${res.status}`);
  return res.json();
}
const TV_STATUS = { Running: 'RELEASING', Ended: 'FINISHED', 'To Be Determined': 'HIATUS', 'In Development': 'NOT_YET_RELEASED' };
function fromTv(s) {
  return {
    id: `tv-${s.id}`, type: 'serie', src: 'tvmaze', srcId: s.id, title: s.name || 'Sans titre', sub: '',
    cover: httpsOr(s.image?.medium), color: null,
    url: httpsOr(s.url), format: '', network: s.network?.name || s.webChannel?.name || '',
    year: s.premiered ? Number(s.premiered.slice(0, 4)) : null,
    airing: TV_STATUS[s.status] || null,
    runtime: s.averageRuntime || s.runtime || null,
    total: null, next: null, seasons: null, aired: null,
  };
}
// Fiche complète d'une série : saisons, épisodes sortis, prochain épisode.
function tvDetails(show) {
  const info = fromTv(show);
  const eps = (show._embedded?.episodes || []).filter((e) => Number.isInteger(e.season) && Number.isInteger(e.number));
  const per = new Map();
  for (const e of eps) per.set(e.season, Math.max(per.get(e.season) || 0, e.number));
  info.seasons = [...per].sort((a, b) => a[0] - b[0]).map(([sn, c]) => ({ n: sn, c }));
  info.total = info.seasons.reduce((s, x) => s + x.c, 0) || null;
  const t = now();
  const stamp = (e) => (e.airstamp ? Date.parse(e.airstamp) : NaN);
  info.aired = eps.filter((e) => stamp(e) <= t).length;
  const ne = show._embedded?.nextepisode;
  const fut = ne && Number.isInteger(ne.number) ? ne : eps.filter((e) => stamp(e) > t).sort((a, b) => stamp(a) - stamp(b))[0];
  info.next = fut && fut.airstamp ? { s: fut.season, ep: fut.number, at: Date.parse(fut.airstamp) } : null;
  return info;
}
async function searchTv(q, signal) {
  const list = await tvFetch(`/search/shows?q=${encodeURIComponent(q)}`, signal);
  return list.map((x) => fromTv(x.show));
}
const tvShow = (id, signal) => tvFetch(`/shows/${id}?embed[]=episodes&embed[]=nextepisode`, signal);

const INFO_FIELDS = ['id', 'type', 'src', 'srcId', 'title', 'sub', 'cover', 'color', 'url', 'format', 'network', 'year', 'airing', 'total', 'runtime', 'next', 'seasons', 'aired'];
const REFRESH_FIELDS = ['sub', 'cover', 'color', 'url', 'format', 'network', 'year', 'airing', 'total', 'runtime', 'next', 'seasons', 'aired'];
function applyInfo(it, info) {
  for (const k of REFRESH_FIELDS) if (info[k] !== undefined) it[k] = info[k];
  it.refreshed = now();
}
const needsRefresh = (it) => it.src !== 'manuel' && it.status !== 'dropped' && it.airing !== 'FINISHED' && it.airing !== 'CANCELLED';

// Met à jour les infos (épisodes, dates de sortie). Renvoie le nombre de titres en échec.
async function refreshItems(list) {
  let errors = 0;
  const al = list.filter((i) => i.src === 'anilist');
  for (let k = 0; k < al.length; k += 50) {
    const chunk = al.slice(k, k + 50);
    try {
      const d = await anilist(Q_IDS, { ids: chunk.map((i) => i.srcId) });
      const map = new Map(d.Page.media.map((m) => [m.id, m]));
      for (const it of chunk) {
        const m = map.get(it.srcId);
        if (m) applyInfo(it, fromAniList(m, it.type)); else errors++;
      }
    } catch (e) {
      errors += chunk.length;
    }
  }
  const tv = list.filter((i) => i.src === 'tvmaze');
  for (let k = 0; k < tv.length; k++) {
    try { applyInfo(tv[k], tvDetails(await tvShow(tv[k].srcId))); } catch (e) { errors++; }
    if (k < tv.length - 1) await sleep(500); // TVmaze : 20 requêtes / 10 s au plus
  }
  return errors;
}
async function refreshAll({ quiet = true } = {}) {
  if (ui.refreshing) return;
  if (!navigator.onLine) { if (!quiet) toast('Pas de connexion internet.'); return; }
  const list = db.items.filter(needsRefresh);
  ui.refreshing = true;
  if (ui.tab === 'releases') softRender();
  let errors = 0;
  try {
    errors = await refreshItems(list);
    db.meta.lastRefresh = now();
    save();
  } finally {
    ui.refreshing = false;
  }
  softRender();
  rerenderSettings();
  if (!quiet) toast(errors ? `Actualisé, sauf ${plural(errors, 'titre', 'titres')} : réessaie plus tard.` : list.length ? 'Épisodes et sorties à jour' : 'Rien à actualiser');
}
function maybeRefresh() {
  if (now() - (db.meta.lastRefresh || 0) > REFRESH_EVERY) refreshAll();
}

/* ---------------------------------------------------------------- +1 / −1 */

const snap = (it) => ({ p: it.p, ps: it.ps, pe: it.pe, w: it.w, status: it.status, finished: it.finished, updated: it.updated });

function stepSerie(it, d) {
  const ss = seasonsOf(it);
  const pe = it.pe || 0;
  if (!ss.length) { // série ajoutée à la main : saisons inconnues
    const np = Math.max(0, pe + d);
    if (np === pe) return false;
    it.pe = np;
    it.w = Math.max(0, (it.w || 0) + d);
    return true;
  }
  const cur = ss.find((s) => s.n === it.ps);
  const nextS = ss.find((s) => s.n > it.ps);
  const prevS = [...ss].reverse().find((s) => s.n < it.ps);
  if (d > 0) {
    if (!cur || pe < cur.c) { it.pe = pe + 1; return true; }
    if (!nextS) return false;
    it.ps = nextS.n; it.pe = 1;
    return true;
  }
  if (pe > 1) { it.pe = pe - 1; return true; }
  if (pe === 1) {
    if (prevS) { it.ps = prevS.n; it.pe = prevS.c; } else it.pe = 0;
    return true;
  }
  if (prevS) { it.ps = prevS.n; it.pe = Math.max(0, prevS.c - 1); return true; }
  return false;
}

function step(it, d) {
  if (!it) return;
  const T = TYPES[it.type];
  const before = snap(it);
  let moved;
  if (it.type === 'serie') {
    moved = stepSerie(it, d);
  } else {
    const cur = it.p || 0;
    const np = Math.max(0, Math.min(it.total || Infinity, cur + d));
    moved = np !== cur;
    it.p = np;
  }
  if (!moved) {
    toast(d > 0 ? `Tu as déjà tout ${T.verb} de ce qui est connu.` : 'Déjà au début.');
    return;
  }
  logHistory(it.type, d);
  let extra = '';
  if (d > 0 && it.status !== 'current' && !isDone(it)) { it.status = 'current'; extra = ' · passé en cours'; }
  it.updated = now();
  save();
  afterChange(it);

  const label = it.type === 'serie' ? `S${it.ps} · É${it.pe}` : `${T.unit} ${n(it.p)}`;
  const undo = { label: 'Annuler', fn: () => { Object.assign(it, before); logHistory(it.type, -d); save(); afterChange(it); } };
  if (d < 0) { toast(`Retour à ${label}`, undo); return; }
  if (isDone(it) && it.status !== 'completed') {
    toast(`${label} ${T.verb}`, undo);
    finishPrompt(it);
    return;
  }
  let msg = `${label} ${T.verb}${extra}`;
  const a = available(it);
  if (isAiring(it) && a != null && watched(it) >= a) msg += it.next ? ` · à jour, prochain ${relTime(it.next.at)}` : ' · à jour !';
  toast(msg, undo);
}

function finishPrompt(it) {
  let rating = it.rating || null;
  const html = () => `<h3>Terminé ?</h3>
    <p>Tu as tout ${TYPES[it.type].verb} de « ${esc(it.title)} ». Tu lui mets combien sur 10 ?</p>
    <div class="rating" role="group" aria-label="Note sur 10">${ratingButtons(rating)}</div>
    <div class="btns"><button class="btn primary" data-action="done">Marquer comme terminé</button><button class="btn" data-action="later">Pas maintenant</button></div>`;
  const dlg = dialog(html(), (a, el, close) => {
    if (a === 'rate') {
      const v = Number(el.dataset.v);
      rating = rating === v ? null : v;
      dlg.box.innerHTML = html();
      return;
    }
    close();
    if (a === 'done') {
      it.status = 'completed';
      it.finished = now();
      it.rating = rating;
      touch(it);
      afterChange(it);
      toast(`« ${it.title} » terminé`);
    }
  });
}

function setStatus(it, s) {
  if (it.status === s) return;
  it.status = s;
  if (s === 'completed') { it.finished = now(); fillToEnd(it); }
  touch(it);
  afterChange(it);
  toast(`Statut : ${statusLabel(s, it.type)}`);
}

function changeSeason(it, d) {
  const ss = seasonsOf(it);
  if (ss.length) {
    const target = d > 0 ? ss.find((s) => s.n > it.ps) : [...ss].reverse().find((s) => s.n < it.ps);
    if (!target) { toast(d > 0 ? 'Pas de saison suivante connue.' : "C'est déjà la première saison."); return; }
    it.ps = target.n;
    it.pe = d > 0 ? 0 : target.c;
  } else {
    if (d < 0 && it.ps <= 1) return;
    it.ps = (it.ps || 1) + d;
    it.pe = 0;
  }
  touch(it);
  afterChange(it);
}

async function removeItem(it) {
  const ok = await ask({
    title: 'Supprimer ce titre ?',
    text: `« ${it.title} » sera retiré de ta liste, avec ta progression et ta note.`,
    buttons: [{ label: 'Supprimer', value: true, cls: 'danger' }, { label: 'Annuler', value: false }],
  });
  if (!ok) return;
  const idx = db.items.indexOf(it);
  if (idx < 0) return;
  db.items.splice(idx, 1);
  save();
  closeSheet();
  render();
  toast(`« ${it.title} » supprimé`, { label: 'Annuler', fn: () => { db.items.splice(Math.min(idx, db.items.length), 0, it); save(); render(); } });
}

// Après une modification : met à jour la carte concernée, la fiche ouverte et le badge.
function afterChange(it) {
  updateBadge();
  if (sheet && sheet.kind === 'detail' && sheet.id === it.id) rerenderDetail();
  const el = document.querySelector(`#view .card[data-id="${it.id}"]`);
  const keep = (ui.tab === 'current' && it.status === 'current' && typeOk(it))
    || (ui.tab === 'library' && (ui.libStatus === 'all' || it.status === ui.libStatus) && typeOk(it));
  if (el && keep) {
    const tmp = document.createElement('div');
    tmp.innerHTML = cardHTML(it);
    const fresh = tmp.firstElementChild;
    fresh.classList.add('bump');
    el.replaceWith(fresh);
  } else {
    softRender();
  }
}

/* ---------------------------------------------------------------- rendu commun */

const COLOR_RE = /^#[0-9a-f]{3,8}$/i;
const initials = (t) => (String(t || '?').match(/[\p{L}\p{N}]+/gu) || ['?']).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
function coverHTML(it, cls = '') {
  const color = COLOR_RE.test(it.color || '') ? it.color : '';
  const style = color ? ` style="background-color:${color}"` : '';
  if (it.cover) return `<img class="cover ${cls}" src="${esc(it.cover)}" alt="" loading="lazy" decoding="async"${style}>`;
  return `<div class="cover cover-ph ${cls}${color ? ' tinted' : ''}"${style} aria-hidden="true">${esc(initials(it.title))}</div>`;
}

function infoHTML(it) {
  const T = TYPES[it.type];
  const b = behind(it);
  if (b > 0 && isAiring(it)) return `<div class="info hot"><span class="pip"></span>${plural(b, `${T.one} dispo`, `${T.many} dispo`)}</div>`;
  if (it.next && it.next.at > now()) return `<div class="info">${ICON.clock}<span>${esc(nextLabel(it))} · ${esc(whenText(it.next.at))}</span></div>`;
  if (it.airing === 'NOT_YET_RELEASED') return '<div class="info">Pas encore sorti</div>';
  return '';
}

function cardHTML(it) {
  const T = TYPES[it.type];
  const ratio = progressRatio(it);
  const meta = [T.label];
  if (it.status !== 'current') meta.push(statusLabel(it.status, it.type));
  if (it.rating) meta.push(`${it.rating}/10`);
  const canStep = it.status !== 'dropped' && (it.status !== 'completed' || isCatchup(it));
  return `<article class="card" data-id="${it.id}" data-action="open">
    ${coverHTML(it)}
    <div class="card-body">
      <h3 class="card-title">${esc(it.title)}</h3>
      <div class="card-meta"><span class="tdot t-${it.type}"></span><span>${esc(meta.join(' · '))}</span></div>
      <div class="card-progress">${esc(progressText(it))}</div>
      ${ratio != null ? `<div class="bar" aria-hidden="true"><span class="${it.type}-bg" style="width:${(ratio * 100).toFixed(1)}%"></span></div>` : ''}
      ${infoHTML(it)}
    </div>
    ${canStep ? `<button class="step" data-action="step" aria-label="${esc(`Plus un ${T.one} pour ${it.title}`)}">+1</button>` : '<span></span>'}
  </article>`;
}

const ratingButtons = (r) => Array.from({ length: 10 }, (_, k) => k + 1)
  .map((v) => `<button class="rate${r === v ? ' on' : r && v < r ? ' fill' : ''}" data-action="rate" data-v="${v}" aria-pressed="${r === v}" aria-label="${v} sur 10">${v}</button>`)
  .join('');

const typeOk = (it) => ui.type === 'all' || it.type === ui.type;
function typeChipsHTML(pool) {
  return `<div class="chips" role="group" aria-label="Type">${['all', 'anime', 'serie', 'scan'].map((t) => {
    const k = t === 'all' ? pool.length : pool.filter((i) => i.type === t).length;
    const on = ui.type === t;
    return `<button class="chip${on ? ' on' : ''}" data-action="type" data-v="${t}" aria-pressed="${on}">${t === 'all' ? 'Tout' : TYPES[t].plural}<span class="n">${k}</span></button>`;
  }).join('')}</div>`;
}

// Rappel de sauvegarde : seulement après quelques jours d'utilisation, puis tous les 30 jours.
function backupDue() {
  const m = db.meta;
  const firstAdded = Math.min(...db.items.map((i) => i.added || now()));
  return db.items.length >= 3
    && now() - firstAdded > 3 * DAY
    && (!m.lastBackup || now() - m.lastBackup > 30 * DAY)
    && (!m.backupSnooze || now() - m.backupSnooze > 7 * DAY);
}
function bannersHTML() {
  let h = '';
  if (isIOS && !isStandalone && !db.meta.installDismissed) {
    h += `<div class="banner"><div><b>Installe l'appli sur ton iPhone</b><br>Dans Safari, touche ${ICON.share} <b>Partager</b>, puis <b>Sur l'écran d'accueil</b>. Ouvre-la ensuite depuis l'icône : ce que tu ajoutes ici, dans Safari, ne sera pas repris dans l'appli installée.</div><button class="iconbtn" data-action="dismiss-install" aria-label="Masquer">${ICON.x}</button></div>`;
  }
  if (backupDue()) {
    h += `<div class="banner"><div><b>Pense à sauvegarder ta liste</b><br>Elle n'existe que sur ce téléphone. Dernière sauvegarde : ${esc(ago(db.meta.lastBackup))}.<div class="actions"><button class="txtbtn" data-action="backup">Sauvegarder</button><button class="txtbtn" data-action="snooze-backup">Plus tard</button></div></div></div>`;
  }
  return h;
}

/* ---------------------------------------------------------------- vues */

function viewCurrent() {
  if (!db.items.length) {
    return `${bannersHTML()}<div class="empty"><h2>Bienvenue !</h2><p>Ajoute un animé, une série ou un scan, puis appuie sur <b>+1</b> à chaque épisode ou chapitre : l'appli retient où tu en es.</p><button class="btn primary" data-action="add">Ajouter mon premier titre</button></div>`;
  }
  const pool = db.items.filter((i) => i.status === 'current');
  const list = pool.filter(typeOk).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  let h = bannersHTML() + typeChipsHTML(pool);
  if (!list.length) {
    h += `<div class="empty"><p>${pool.length ? 'Rien en cours dans cette catégorie.' : "Rien en cours pour l'instant. Ajoute un titre avec le bouton +, ou passe-en un « En cours » depuis Ma liste."}</p></div>`;
  } else {
    h += `<div class="list">${list.map(cardHTML).join('')}</div>`;
  }
  return h;
}

function libListHTML() {
  const q = norm(ui.libQuery.trim());
  const list = db.items.filter((i) => (ui.libStatus === 'all' || i.status === ui.libStatus) && typeOk(i)
    && (!q || norm(i.title).includes(q) || norm(i.sub).includes(q)));
  const cmp = {
    recent: (a, b) => (b.updated || 0) - (a.updated || 0),
    added: (a, b) => (b.added || 0) - (a.added || 0),
    title: (a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' }),
    rating: (a, b) => (b.rating || 0) - (a.rating || 0) || (b.updated || 0) - (a.updated || 0),
  }[ui.libSort] || (() => 0);
  list.sort(cmp);
  if (!list.length) return `<p class="empty-sm">${db.items.length ? 'Aucun titre ne correspond.' : 'Ta liste est vide. Ajoute un titre avec le bouton +.'}</p>`;
  return `<div class="list">${list.map(cardHTML).join('')}</div>`;
}
function viewLibrary() {
  const sPool = db.items.filter(typeOk);
  const statusChips = ['all', ...STATUS_ORDER].map((s) => {
    const k = s === 'all' ? sPool.length : sPool.filter((i) => i.status === s).length;
    const on = ui.libStatus === s;
    return `<button class="chip${on ? ' on' : ''}" data-action="lstatus" data-v="${s}" aria-pressed="${on}">${s === 'all' ? 'Tous' : STATUS[s].many}<span class="n">${k}</span></button>`;
  }).join('');
  const tPool = db.items.filter((i) => ui.libStatus === 'all' || i.status === ui.libStatus);
  const sorts = [['recent', 'activité récente'], ['added', "date d'ajout"], ['title', 'titre'], ['rating', 'note']];
  return `<div class="searchbar">${ICON.search}<input type="search" id="lib-q" placeholder="Chercher dans ma liste" value="${esc(ui.libQuery)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-label="Chercher dans ma liste"></div>
    <div class="chips" role="group" aria-label="Statut">${statusChips}</div>
    ${typeChipsHTML(tPool)}
    <div class="sortrow"><label>Trier par <select id="lib-sort">${sorts.map(([v, l]) => `<option value="${v}"${ui.libSort === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <div id="lib-list">${libListHTML()}</div>`;
}

function viewReleases() {
  const t = now();
  const pool = db.items.filter((i) => i.status !== 'dropped');
  const catchup = pool.filter(isCatchup).sort((a, b) => behind(b) - behind(a));
  const upcoming = pool.filter((i) => i.next && i.next.at > t).sort((a, b) => a.next.at - b.next.at);
  let h = `<div class="refresh-line"><span>${ui.refreshing ? 'Actualisation…' : `Mis à jour ${esc(ago(db.meta.lastRefresh))}`}</span><button class="txtbtn" data-action="refresh"${ui.refreshing ? ' disabled' : ''}>Actualiser</button></div>`;
  if (catchup.length) h += `<h2 class="sec">À rattraper</h2><div class="list">${catchup.map(cardHTML).join('')}</div>`;
  h += '<h2 class="sec">Prochains épisodes</h2>';
  if (!upcoming.length) {
    h += `<p class="empty-sm">${db.items.length ? 'Aucune date de sortie connue pour tes animés et séries suivis.' : 'Ajoute des animés ou des séries en cours de diffusion pour voir leurs prochains épisodes ici.'}</p>`;
  } else {
    const groups = new Map();
    for (const it of upcoming) {
      const k = dayKey(it.next.at);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    }
    for (const items of groups.values()) {
      const label = capitalize(dayName(items[0].next.at, true));
      h += `<h3 class="day">${esc(label)}</h3><div class="rel-group">${items.map((it) => `<button class="rel-row" data-action="open" data-id="${it.id}">
        <span class="rel-time">${esc(DF.time.format(it.next.at))}</span>${coverHTML(it, 'xs')}
        <span class="rel-main"><span class="rel-title">${esc(it.title)}</span><span class="rel-ep"><span class="tdot t-${it.type}"></span>${esc(nextLabel(it))}${it.status === 'planned' ? ' · à voir' : ''}${it.status === 'completed' ? ' · nouvel épisode' : ''}</span></span>
      </button>`).join('')}</div>`;
    }
  }
  h += '<p class="footnote">Horaires de diffusion d\'origine (au Japon pour les animés), affichés à ton heure. Sur les plateformes de streaming, l\'épisode peut arriver un peu plus tard. Les scans n\'ont pas de calendrier fiable, ils n\'apparaissent donc pas ici.</p>';
  return h;
}

function lastDays(k = 7) {
  const out = [];
  const base = new Date();
  base.setHours(12, 0, 0, 0);
  for (let i = k - 1; i >= 0; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    const key = dayKey(d.getTime());
    out.push({ key, t: d.getTime(), v: db.history[key] || [0, 0, 0] });
  }
  return out;
}

// Histogramme des 7 derniers jours (colonnes empilées, une couleur par type).
function weekChartHTML(id, title, series, unit, days) {
  const totals = days.map((d) => series.reduce((s, se) => s + (d.v[se.idx] || 0), 0));
  const max = Math.max(1, ...totals);
  const H = 96;
  const sel = ui.chartSel && ui.chartSel.id === id ? ui.chartSel.i : null;
  const weekTotal = totals.reduce((a, b) => a + b, 0);
  const maxI = weekTotal ? totals.indexOf(Math.max(...totals)) : -1;
  const dayDetail = (i) => (series.length > 1
    ? series.map((se) => `${se.label} ${n(days[i].v[se.idx] || 0)}`).join(' · ')
    : plural(totals[i], unit[0], unit[1]));
  const readout = sel == null
    ? `${plural(weekTotal, unit[0], unit[1])} sur 7 jours`
    : `${capitalize(DF.long.format(days[sel].t))} : ${dayDetail(sel)}`;
  const cols = days.map((d, i) => {
    const vals = series.map((se) => d.v[se.idx] || 0);
    const segs = series.map((se, k) => (vals[k] > 0 ? `<span class="${se.cls}" style="height:${Math.max(3, (vals[k] / max) * H).toFixed(1)}px"></span>` : '')).join('');
    const cap = totals[i] && (i === maxI || i === sel) ? n(totals[i]) : '';
    const wd = DF.wd.format(d.t).replace('.', '');
    return `<button class="col${sel === i ? ' sel' : ''}${sel != null && sel !== i ? ' dim' : ''}" data-action="wk" data-chart="${id}" data-i="${i}" aria-label="${esc(`${DF.long.format(d.t)} : ${dayDetail(i)}`)}"><span class="plot"><span class="cap">${cap}</span><span class="stack">${segs}</span></span><span class="lab">${esc(wd)}</span></button>`;
  }).join('');
  const legend = series.length > 1 ? `<div class="legend">${series.map((se) => `<span><i class="sw ${se.cls}"></i>${esc(se.label)}</span>`).join('')}</div>` : '';
  const table = `<details class="table"><summary>Voir en tableau</summary><table><thead><tr><th>Jour</th>${series.map((se) => `<th>${esc(se.label)}</th>`).join('')}</tr></thead><tbody>${days.map((d) => `<tr><td>${esc(DF.short.format(d.t))}</td>${series.map((se) => `<td>${n(d.v[se.idx] || 0)}</td>`).join('')}</tr>`).join('')}</tbody></table></details>`;
  const hint = weekTotal ? '' : '<p class="hint">Le graphique se remplit à chaque +1.</p>';
  return `<section class="panel"><h3>${esc(title)}</h3>${legend}<div class="readout">${esc(readout)}</div><div class="vchart">${cols}</div>${hint}${table}</section>`;
}

function viewStats() {
  if (!db.items.length) return '<div class="empty"><h2>Pas encore de stats</h2><p>Ajoute des titres et avance dedans : tes stats apparaîtront ici.</p></div>';
  const of = (t) => db.items.filter((i) => i.type === t);
  const sum = (arr, f) => arr.reduce((s, i) => s + f(i), 0);
  const epA = sum(of('anime'), watched);
  const epS = sum(of('serie'), watched);
  const ch = sum(of('scan'), watched);
  const minutes = sum(of('anime'), (i) => watched(i) * (i.runtime || 24)) + sum(of('serie'), (i) => watched(i) * (i.runtime || 45));
  const done = db.items.filter((i) => i.status === 'completed').length;
  const rated = db.items.filter((i) => i.rating);
  const avg = rated.length ? rated.reduce((s, i) => s + i.rating, 0) / rated.length : null;
  const tile = (label, value, dot = '') => `<div class="tile"><div class="l">${dot ? `<span class="tdot t-${dot}"></span>` : ''}${label}</div><div class="v">${value}</div></div>`;

  const days = lastDays(7);
  const counts = STATUS_ORDER.map((s) => [s, db.items.filter((i) => i.status === s).length]);
  const cmax = Math.max(1, ...counts.map((c) => c[1]));
  const top = rated.slice().sort((a, b) => b.rating - a.rating || (b.finished || 0) - (a.finished || 0)).slice(0, 5);

  return `<section class="panel"><div class="hero-l">Temps passé devant tes animés et séries</div><div class="hero-v">${minutes ? fmtDuration(minutes) : '0 h'}</div><p class="hint">Estimé avec la durée des épisodes (24 min par défaut pour un animé, 45 min pour une série).</p></section>
    <div class="tiles">
      ${tile("Épisodes d'animés", n(epA), 'anime')}
      ${tile('Épisodes de séries', n(epS), 'serie')}
      ${tile('Chapitres lus', n(ch), 'scan')}
      ${tile('Titres terminés', n(done))}
      ${tile('Note moyenne', avg == null ? '–' : `${avg.toFixed(1).replace('.', ',')}<small> /10</small>`)}
      ${tile('Titres suivis', n(db.items.length))}
    </div>
    ${weekChartHTML('ep', 'Épisodes vus, 7 derniers jours', [{ label: 'Animés', cls: 'anime-bg', idx: 0 }, { label: 'Séries', cls: 'serie-bg', idx: 1 }], ['épisode', 'épisodes'], days)}
    ${weekChartHTML('ch', 'Chapitres lus, 7 derniers jours', [{ label: 'Scans', cls: 'scan-bg', idx: 2 }], ['chapitre', 'chapitres'], days)}
    <section class="panel"><h3>Ma liste par statut</h3><div class="hbars">${counts.map(([s, c]) => `<div class="hrow"><span>${STATUS[s].many}</span><span class="track">${c ? `<span class="fill" style="display:block;width:${((c / cmax) * 100).toFixed(1)}%"></span>` : ''}</span><span class="val">${n(c)}</span></div>`).join('')}</div></section>
    <section class="panel"><h3>Mes mieux notés</h3>${top.length ? `<div class="toplist">${top.map((it) => `<button class="toprow" data-action="open" data-id="${it.id}">${coverHTML(it, 'xs')}<span class="t">${esc(it.title)}</span><span class="r">${it.rating}/10</span></button>`).join('')}</div>` : '<p class="hint">Note tes titres depuis leur fiche pour les voir ici.</p>'}</section>`;
}

const TITLES = { current: 'En cours', library: 'Ma liste', releases: 'Sorties', stats: 'Stats' };
const VIEWS = { current: viewCurrent, library: viewLibrary, releases: viewReleases, stats: viewStats };

function render() {
  document.querySelectorAll('.tab').forEach((b) => {
    const on = b.dataset.tab === ui.tab;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('#view-title').textContent = TITLES[ui.tab];
  $('#view').innerHTML = VIEWS[ui.tab]();
  updateBadge();
}
// Ne redessine pas la vue pendant qu'on tape dans un champ de la page.
function softRender() {
  const a = document.activeElement;
  if (a && a.closest && a.closest('#view') && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) { updateBadge(); return; }
  render();
}
function updateBadge() {
  const k = db.items.filter(isCatchup).length;
  const b = $('#badge-releases');
  b.hidden = !k;
  b.textContent = k > 9 ? '9+' : String(k);
}

/* ---------------------------------------------------------------- feuilles et dialogues */

let sheet = null;
function openSheet(html, opts = {}) {
  if (sheet) closeSheet();
  const root = document.createElement('div');
  root.className = `overlay${opts.full ? ' full' : ''}`;
  root.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"${opts.label ? ` aria-label="${esc(opts.label)}"` : ''}>${html}</div>`;
  document.body.append(root);
  document.body.classList.add('locked');
  const panel = root.firstElementChild;
  sheet = { root, panel, ...opts };
  root.addEventListener('click', (e) => {
    if (e.target === root) { closeSheet(); return; }
    const el = e.target.closest('[data-action]');
    if (!el || !root.contains(el)) return;
    if (el.dataset.action === 'close') { closeSheet(); return; }
    opts.onClick?.(el.dataset.action, el, e);
  });
  if (opts.onInput) panel.addEventListener('input', opts.onInput);
  if (opts.onChange) panel.addEventListener('change', opts.onChange);
  if (opts.onKey) panel.addEventListener('keydown', opts.onKey);
  requestAnimationFrame(() => root.classList.add('open'));
  return panel;
}
function closeSheet() {
  if (!sheet) return;
  const s = sheet;
  sheet = null;
  s.onClose?.();
  s.root.style.pointerEvents = 'none';
  s.root.classList.remove('open');
  setTimeout(() => s.root.remove(), 220);
  if (!document.querySelector('.dialog-wrap')) document.body.classList.remove('locked');
}

function dialog(html, onAction) {
  const wrap = document.createElement('div');
  wrap.className = 'dialog-wrap';
  wrap.innerHTML = `<div class="dialog" role="alertdialog" aria-modal="true">${html}</div>`;
  document.body.append(wrap);
  document.body.classList.add('locked');
  requestAnimationFrame(() => wrap.classList.add('open'));
  const close = () => {
    wrap.remove();
    if (!sheet && !document.querySelector('.dialog-wrap')) document.body.classList.remove('locked');
  };
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) { onAction('dismiss', null, close); return; }
    const el = e.target.closest('[data-action]');
    if (el) onAction(el.dataset.action, el, close);
  });
  return { box: wrap.firstElementChild, close };
}
function ask({ title, text, buttons }) {
  return new Promise((resolve) => {
    const html = `<h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}<div class="btns">${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-action="b" data-i="${i}">${esc(b.label)}</button>`).join('')}</div>`;
    dialog(html, (a, el, close) => {
      close();
      resolve(a === 'b' ? buttons[Number(el.dataset.i)].value : null);
    });
  });
}

let toastTimer = null;
function toast(msg, action) {
  const el = $('#toast');
  const btn = $('#toast-btn');
  $('#toast-msg').textContent = msg;
  if (action) {
    btn.hidden = false;
    btn.textContent = action.label;
    btn.onclick = () => { hideToast(); action.fn(); };
  } else {
    btn.hidden = true;
    btn.onclick = null;
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 5000 : 3200);
}
function hideToast() { $('#toast').classList.remove('show'); }

/* ---------------------------------------------------------------- fiche d'un titre */

function detailHTML(it) {
  const T = TYPES[it.type];
  const meta = [T.label, it.format, it.network, it.year, airingLabel(it)].filter(Boolean);
  const srcName = it.src === 'anilist' ? 'AniList' : it.src === 'tvmaze' ? 'TVmaze' : '';
  const num = 'inputmode="numeric" pattern="[0-9]*" autocomplete="off"';
  let prog;
  if (it.type === 'serie') {
    const ss = seasonsOf(it);
    const cur = ss.find((s) => s.n === it.ps);
    const last = ss[ss.length - 1];
    const sOf = ss.length && ss[0].n === 1 && last.n === ss.length ? `<span class="of">/ ${ss.length}</span>` : '';
    prog = `<div class="stepper"><span class="name">Saison</span><button data-action="sdec" aria-label="Saison précédente">−</button><input id="d-ps" ${num} value="${it.ps || 1}" aria-label="Saison"${ss.length ? ' readonly' : ''}><button data-action="sinc" aria-label="Saison suivante">+</button>${sOf}</div>
      <div class="stepper"><span class="name">Épisode</span><button data-action="dec" aria-label="Épisode précédent">−</button><input id="d-pe" ${num} value="${it.pe || 0}" aria-label="Dernier épisode vu"><button class="plus" data-action="inc" aria-label="Épisode suivant">+</button>${cur ? `<span class="of">/ ${cur.c}</span>` : ''}</div>`;
  } else {
    prog = `<div class="stepper"><button data-action="dec" aria-label="Moins un">−</button><input id="d-p" ${num} value="${it.p || 0}" aria-label="Dernier ${T.one} ${T.verb}"><button class="plus" data-action="inc" aria-label="Plus un">+</button>${it.total ? `<span class="of">/ ${n(it.total)}</span>` : ''}</div>`;
  }
  const hints = [];
  const w = watched(it);
  const b = behind(it);
  if (it.type === 'serie' && it.total) hints.push(`${plural(w, 'épisode vu', 'épisodes vus')} sur ${n(it.total)}`);
  if (b > 0) hints.push(`${plural(b, `${T.one} déjà sorti`, `${T.many} déjà sortis`)} à ${it.type === 'scan' ? 'lire' : 'voir'}`);
  if (it.type === 'scan' && !it.total && it.airing === 'RELEASING') hints.push('nombre total de chapitres inconnu tant que la parution continue');
  const hint = hints.length ? `<p class="hint">${esc(capitalize(hints.join(' · ')))}.</p>` : '';
  const next = it.next && it.next.at > now()
    ? `<div class="nextbox">${ICON.clock}<div>Prochain : <b>${esc(nextLabel(it))}</b>, ${esc(whenText(it.next.at, true))} <span class="alt">(${esc(relTime(it.next.at))})</span></div></div>`
    : '';
  const status = `<div class="chips wrap">${STATUS_ORDER.map((s) => `<button class="chip${it.status === s ? ' on' : ''}" data-action="status" data-v="${s}" aria-pressed="${it.status === s}">${statusLabel(s, it.type)}</button>`).join('')}</div>`;
  const manualTotal = it.src === 'manuel'
    ? `<label class="lbl" for="d-total">Nombre total ${it.type === 'scan' ? 'de chapitres' : "d'épisodes"} (si tu le connais)</label><input class="field" id="d-total" ${num} value="${it.total || ''}">`
    : '';
  return `<div class="sheet-head"><div class="grab"></div><button class="iconbtn" data-action="close" aria-label="Fermer">${ICON.x}</button></div>
    <div class="detail-top">${coverHTML(it, 'lg')}<div>
      <h2>${esc(it.title)}</h2>${it.sub ? `<p class="alt">${esc(it.sub)}</p>` : ''}
      <p class="meta"><span class="tdot t-${it.type}"></span>${esc(meta.join(' · '))}</p>
      ${it.url ? `<a href="${esc(it.url)}" target="_blank" rel="noopener">Voir sur ${srcName} ${ICON.ext}</a>` : ''}
    </div></div>
    <section class="block"><h4>${it.type === 'serie' ? 'Dernier épisode vu' : `Dernier ${T.one} ${T.verb}`}</h4>${prog}${hint}${next}</section>
    <section class="block"><h4>Statut</h4>${status}</section>
    <section class="block"><h4>Ma note</h4><div class="rating" role="group" aria-label="Note sur 10">${ratingButtons(it.rating)}</div></section>
    <section class="block"><h4>Mon avis</h4><textarea class="field" id="d-note" rows="3" placeholder="Ce que tu en penses, où tu le regardes…">${esc(it.note || '')}</textarea></section>
    <section class="block"><h4>Titre affiché</h4><input class="field" id="d-title" value="${esc(it.title)}" autocomplete="off" aria-label="Titre affiché"><p class="hint">Tu peux mettre le titre français si tu préfères.</p>${manualTotal}</section>
    <div class="row-actions">${it.src !== 'manuel' ? `<button class="btn" data-action="refresh-one">${ICON.refresh}Actualiser</button>` : ''}<button class="btn danger" data-action="delete">${ICON.trash}Supprimer</button></div>`;
}

function openDetail(id) {
  const it = byId(id);
  if (!it) return;
  openSheet(detailHTML(it), {
    kind: 'detail', id, label: it.title,
    onClick: detailClick, onInput: detailInput, onChange: detailChange,
    onClose: () => { save(); softRender(); },
  });
}
function rerenderDetail() {
  if (!sheet || sheet.kind !== 'detail') return;
  const it = byId(sheet.id);
  if (!it) { closeSheet(); return; }
  const top = sheet.panel.scrollTop;
  sheet.panel.innerHTML = detailHTML(it);
  sheet.panel.scrollTop = top;
}
function detailClick(a, el) {
  const it = byId(sheet.id);
  if (!it) return;
  switch (a) {
    case 'inc': step(it, 1); break;
    case 'dec': step(it, -1); break;
    case 'sinc': changeSeason(it, 1); break;
    case 'sdec': changeSeason(it, -1); break;
    case 'status': setStatus(it, el.dataset.v); break;
    case 'rate': {
      const v = Number(el.dataset.v);
      it.rating = it.rating === v ? null : v;
      touch(it);
      rerenderDetail();
      break;
    }
    case 'refresh-one': refreshOne(it, el); break;
    case 'delete': removeItem(it); break;
    default: break;
  }
}
function detailInput(e) {
  const it = byId(sheet.id);
  if (!it) return;
  const t = e.target;
  if (t.id === 'd-note') { it.note = t.value; saveSoon(); return; }
  if (t.id === 'd-title') { const v = t.value.trim(); if (v) { it.title = v; saveSoon(); } return; }
  if (t.id === 'd-p') {
    const v = clampInt(t.value, 0, it.total || 1e6);
    if (v != null) { it.p = v; it.updated = now(); saveSoon(); }
  } else if (t.id === 'd-pe') {
    const cur = seasonsOf(it).find((s) => s.n === it.ps);
    const v = clampInt(t.value, 0, cur ? cur.c : 1e5);
    if (v != null) {
      if (!seasonsOf(it).length) it.w = Math.max(0, (it.w || 0) + v - (it.pe || 0));
      it.pe = v; it.updated = now(); saveSoon();
    }
  } else if (t.id === 'd-ps' && !seasonsOf(it).length) {
    const v = clampInt(t.value, 1, 1e4);
    if (v != null) { it.ps = v; saveSoon(); }
  } else if (t.id === 'd-total') {
    it.total = clampInt(t.value, 1, 1e6);
    saveSoon();
  }
}
function detailChange(e) {
  if (['d-p', 'd-pe', 'd-ps', 'd-total'].includes(e.target.id)) {
    save();
    rerenderDetail();
    updateBadge();
  }
}
async function refreshOne(it, btn) {
  if (!navigator.onLine) { toast('Pas de connexion internet.'); return; }
  btn.disabled = true;
  const errors = await refreshItems([it]);
  save();
  afterChange(it);
  toast(errors ? "Impossible d'actualiser pour l'instant." : 'Infos à jour');
}

/* ---------------------------------------------------------------- ajout d'un titre */

const add = { type: 'anime', q: '', results: null, loading: false, error: '', ctrl: null, timer: null, picked: null, form: null };
const PLACEHOLDER = { anime: "Titre de l'animé", serie: 'Titre de la série', scan: 'Titre du manga, du manhwa…' };

function openAdd() {
  if (ui.type !== 'all') add.type = ui.type;
  Object.assign(add, { q: '', results: null, loading: false, error: '', picked: null, form: null });
  const panel = openSheet(`<div class="sheet-head"><h2>Ajouter</h2><button class="iconbtn" data-action="close" aria-label="Fermer">${ICON.x}</button></div>
    <div class="seg add-types" role="group" aria-label="Type">${Object.keys(TYPES).map((t) => `<button data-action="atype" data-v="${t}" class="${add.type === t ? 'on' : ''}" aria-pressed="${add.type === t}">${TYPES[t].label}</button>`).join('')}</div>
    <div class="searchbar">${ICON.search}<input type="search" id="add-q" placeholder="${PLACEHOLDER[add.type]}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="Rechercher un titre"></div>
    <div id="add-body"></div>`, {
    kind: 'add', full: true, label: 'Ajouter un titre',
    onClick: addClick,
    onInput: addInput,
    onChange: (e) => { if (e.target.id === 'f-ps') renderAddBody(); },
    onKey: (e) => {
      if (e.key === 'Enter' && e.target.id === 'add-q') { e.preventDefault(); clearTimeout(add.timer); runSearch(); e.target.blur(); }
    },
    onClose: () => { add.ctrl?.abort(); clearTimeout(add.timer); },
  });
  renderAddBody();
  panel.querySelector('#add-q').focus();
}

function resultMeta(r) {
  const T = TYPES[r.type];
  const parts = [];
  if (r.type === 'serie') {
    parts.push(r.network, r.year, r.airing === 'RELEASING' ? 'en cours' : r.airing === 'FINISHED' ? 'terminée' : '');
  } else {
    parts.push(r.format, r.year, r.total ? `${n(r.total)} ${T.short}` : '', r.airing === 'RELEASING' ? 'en cours' : r.airing === 'NOT_YET_RELEASED' ? 'pas encore sorti' : '');
  }
  return parts.filter(Boolean).join(' · ');
}
function resultsHTML() {
  const manual = '<button class="txtbtn manual-link" data-action="manual">Pas trouvé ? Ajouter à la main</button>';
  if (add.loading) return '<div class="spinner" role="status" aria-label="Recherche en cours"></div>';
  if (add.error) return `<p class="empty-sm">${esc(add.error)}</p>${manual}`;
  if (!add.results) {
    const tip = add.type === 'serie'
      ? 'Les séries viennent de TVmaze : le titre original ou le titre français marchent souvent tous les deux.'
      : "Les animés et les scans viennent d'AniList : le titre anglais ou japonais marche mieux (« Attack on Titan » ou « Shingeki no Kyojin » plutôt que « L'Attaque des Titans »).";
    return `<p class="hint">${tip}</p>${manual}`;
  }
  if (!add.results.length) return `<p class="empty-sm">Aucun résultat pour « ${esc(add.q.trim())} ».${add.type !== 'serie' ? ' Essaie le titre anglais ou japonais.' : ''}</p>${manual}`;
  return add.results.map((r, i) => {
    const have = byId(r.id);
    return `<button class="res" data-action="${have ? 'open-existing' : 'pick'}" data-i="${i}" data-id="${r.id}">${coverHTML(r, 'sm')}<span class="res-main">
      <span class="res-title">${esc(r.title)}</span>${r.sub ? `<span class="res-sub">${esc(r.sub)}</span>` : ''}
      <span class="res-meta">${esc(resultMeta(r))}${have ? '<span class="tag">Dans ta liste</span>' : ''}</span></span></button>`;
  }).join('') + manual;
}

function progressFieldsHTML(type, f, ss, total) {
  const T = TYPES[type];
  const num = 'inputmode="numeric" pattern="[0-9]*" autocomplete="off"';
  if (type === 'serie') {
    const season = ss.length
      ? `<select class="field" id="f-ps">${ss.map((s) => `<option value="${s.n}"${s.n === f.ps ? ' selected' : ''}>Saison ${s.n} (${s.c} ép.)</option>`).join('')}</select>`
      : `<input class="field" id="f-ps" ${num} value="${f.ps || 1}">`;
    return `<label class="lbl" for="f-ps">Saison en cours</label>${season}
      <label class="lbl" for="f-pe">Dernier épisode vu dans cette saison</label><input class="field" id="f-pe" ${num} value="${f.pe || ''}" placeholder="0 si pas commencée">`;
  }
  return `<label class="lbl" for="f-p">Dernier ${T.one} ${T.verb}${total ? ` (sur ${n(total)})` : ''}</label><input class="field" id="f-p" ${num} value="${f.p || ''}" placeholder="0 si pas commencé">`;
}
function statusSegHTML(type, f) {
  return `<label class="lbl">Statut</label><div class="seg" role="group" aria-label="Statut">${['current', 'planned', 'completed'].map((s) => `<button data-action="fstatus" data-v="${s}" class="${f.status === s ? 'on' : ''}" aria-pressed="${f.status === s}">${statusLabel(s, type)}</button>`).join('')}</div>`;
}
function pickHTML() {
  const r = add.picked;
  const f = add.form;
  const back = '<button class="txtbtn" data-action="unpick">‹ Résultats</button>';
  if (r.manual) {
    const T = TYPES[r.type];
    return `${back}<h3 class="sec">Ajout à la main : ${T.label.toLowerCase()}</h3>
      <label class="lbl" for="f-title">Titre</label><input class="field" id="f-title" value="${esc(f.title)}" autocomplete="off">
      <label class="lbl" for="f-total">Nombre total ${r.type === 'scan' ? 'de chapitres' : "d'épisodes"} (facultatif)</label><input class="field" id="f-total" inputmode="numeric" pattern="[0-9]*" value="${f.total || ''}">
      ${statusSegHTML(r.type, f)}
      ${f.status === 'current' ? progressFieldsHTML(r.type, f, [], f.total) : ''}
      <button class="btn primary" style="margin-top:20px" data-action="confirm-add">Ajouter à ma liste</button>`;
  }
  if (r.loadingDetails) return `${back}<div class="spinner" role="status" aria-label="Chargement des épisodes"></div>`;
  return `${back}
    <div class="pick-top">${coverHTML(r)}<div><h3>${esc(r.title)}</h3>${r.sub ? `<p class="alt">${esc(r.sub)}</p>` : ''}<p class="hint">${esc(resultMeta(r))}</p></div></div>
    ${r.err ? '<p class="hint">Impossible de charger les épisodes pour le moment. Tu pourras actualiser plus tard depuis la fiche.</p>' : ''}
    ${statusSegHTML(r.type, f)}
    ${f.status === 'current' ? progressFieldsHTML(r.type, f, seasonsOf(r), r.total) : ''}
    <button class="btn primary" style="margin-top:20px" data-action="confirm-add">Ajouter à ma liste</button>`;
}
function renderAddBody() {
  if (!sheet || sheet.kind !== 'add') return;
  $('#add-body', sheet.panel).innerHTML = add.picked ? pickHTML() : resultsHTML();
}

async function runSearch() {
  const q = add.q.trim();
  add.ctrl?.abort();
  add.picked = null;
  if (q.length < 2) { add.results = null; add.loading = false; add.error = ''; renderAddBody(); return; }
  const ctrl = new AbortController();
  add.ctrl = ctrl;
  add.loading = true;
  add.error = '';
  renderAddBody();
  try {
    const res = add.type === 'serie' ? await searchTv(q, ctrl.signal) : await searchAniList(q, add.type, ctrl.signal);
    if (ctrl === add.ctrl) add.results = res;
  } catch (e) {
    if (e.name === 'AbortError') return;
    if (ctrl === add.ctrl) {
      add.results = null;
      add.error = navigator.onLine ? `La recherche n'a pas marché (${e.message}). Réessaie dans un instant.` : 'Pas de connexion internet.';
    }
  } finally {
    if (ctrl === add.ctrl) { add.loading = false; renderAddBody(); }
  }
}

async function pick(i) {
  const r = add.results?.[i];
  if (!r) return;
  add.form = { status: 'current', p: 0, ps: 1, pe: 0 };
  if (r.type !== 'serie') { add.picked = { ...r }; renderAddBody(); return; }
  const p = { ...r, loadingDetails: true };
  add.picked = p;
  renderAddBody();
  try { Object.assign(p, tvDetails(await tvShow(r.srcId))); } catch (e) { p.err = true; }
  p.loadingDetails = false;
  add.form.ps = seasonsOf(p)[0]?.n ?? 1;
  if (add.picked === p) renderAddBody();
}

// Une recherche encore en attente ne doit pas effacer le titre choisi ou le formulaire.
function cancelPendingSearch() {
  clearTimeout(add.timer);
  add.ctrl?.abort();
}

function addClick(a, el) {
  if (a === 'pick' || a === 'manual' || a === 'open-existing') cancelPendingSearch();
  switch (a) {
    case 'atype': {
      add.type = el.dataset.v;
      sheet.panel.querySelectorAll('[data-action="atype"]').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', String(b === el)); });
      $('#add-q', sheet.panel).placeholder = PLACEHOLDER[add.type];
      add.picked = null;
      add.results = null;
      if (add.q.trim().length >= 2) runSearch(); else renderAddBody();
      break;
    }
    case 'pick': pick(Number(el.dataset.i)); break;
    case 'open-existing': { const id = el.dataset.id; closeSheet(); openDetail(id); break; }
    case 'unpick': add.picked = null; renderAddBody(); break;
    case 'manual':
      add.picked = { manual: true, type: add.type };
      add.form = { status: 'current', p: 0, ps: 1, pe: 0, total: null, title: add.q.trim() };
      renderAddBody();
      break;
    case 'fstatus': add.form.status = el.dataset.v; renderAddBody(); break;
    case 'confirm-add': confirmAdd(); break;
    default: break;
  }
}
function addInput(e) {
  const t = e.target;
  if (t.id === 'add-q') {
    add.q = t.value;
    clearTimeout(add.timer);
    add.timer = setTimeout(runSearch, 380);
    return;
  }
  const f = add.form;
  if (!f) return;
  if (t.id === 'f-p') f.p = clampInt(t.value, 0, 1e6) ?? 0;
  else if (t.id === 'f-pe') f.pe = clampInt(t.value, 0, 1e5) ?? 0;
  else if (t.id === 'f-ps') f.ps = clampInt(t.value, 1, 1e4) ?? 1;
  else if (t.id === 'f-title') f.title = t.value;
  else if (t.id === 'f-total') f.total = clampInt(t.value, 1, 1e6);
}

function confirmAdd() {
  const r = add.picked;
  const f = add.form;
  if (!r || r.loadingDetails) return;
  const t = now();
  let it;
  if (r.manual) {
    const title = (f.title || '').trim();
    if (!title) { toast('Donne un titre.'); return; }
    it = {
      id: `mn-${t.toString(36)}${Math.random().toString(36).slice(2, 7)}`, type: r.type, src: 'manuel', srcId: null,
      title, sub: '', cover: '', color: null, url: '', format: '', network: '', year: null, airing: null,
      total: f.total || null, runtime: null, next: null, seasons: [], aired: null,
    };
  } else {
    if (byId(r.id)) { closeSheet(); openDetail(r.id); return; }
    it = Object.fromEntries(INFO_FIELDS.map((k) => [k, r[k] ?? null]));
  }
  Object.assign(it, { status: f.status, p: 0, ps: firstSeasonN(it), pe: 0, w: 0, rating: null, note: '', added: t, updated: t, refreshed: t });
  if (f.status === 'current') {
    if (it.type === 'serie') {
      const ss = seasonsOf(it);
      it.ps = ss.length ? (ss.find((s) => s.n === f.ps) || ss[0]).n : Math.max(1, f.ps || 1);
      const cur = ss.find((s) => s.n === it.ps);
      it.pe = Math.max(0, Math.min(cur ? cur.c : 1e5, f.pe || 0));
      if (!ss.length) it.w = it.pe;
    } else {
      it.p = Math.max(0, Math.min(it.total || 1e6, f.p || 0));
    }
  } else if (f.status === 'completed') {
    it.finished = t;
    fillToEnd(it);
  }
  db.items.unshift(it);
  save();
  closeSheet();
  render();
  toast(`Ajouté : ${it.title}${f.status !== 'current' ? ` (${statusLabel(f.status, it.type).toLowerCase()})` : ''}`);
}

/* ---------------------------------------------------------------- réglages, sauvegarde */

function settingsHTML() {
  let bytes = 0;
  try { bytes = new Blob([localStorage.getItem(KEY) || '']).size; } catch (e) { /* rien */ }
  const install = isIOS && !isStandalone
    ? `<section class="block"><h4>Installer sur l'iPhone</h4><p class="hint lead">1. Ouvre cette page dans <b>Safari</b>.<br>2. Touche ${ICON.share} <b>Partager</b>.<br>3. Choisis <b>Sur l'écran d'accueil</b>, puis <b>Ajouter</b>.<br>Ouvre ensuite l'appli depuis son icône. Ce que tu ajoutes dans Safari n'est pas repris dans l'appli installée.</p></section>`
    : '';
  return `<div class="sheet-head"><h2>Réglages</h2><button class="iconbtn" data-action="close" aria-label="Fermer">${ICON.x}</button></div>
    <section class="block"><h4>Sauvegarde</h4>
      <p class="hint lead">Ta liste est enregistrée seulement sur ce téléphone. Exporte de temps en temps une sauvegarde (un petit fichier à garder dans Fichiers ou iCloud Drive) : elle te permettra de tout récupérer si tu changes de téléphone. Dernière sauvegarde : <b>${esc(ago(db.meta.lastBackup))}</b>.</p>
      <button class="btn primary" data-action="export">Exporter une sauvegarde</button>
      <button class="btn" data-action="import">Importer une sauvegarde</button>
      <input type="file" id="imp" accept=".json,application/json,text/plain" hidden>
    </section>
    ${install}
    <section class="block"><h4>Épisodes et sorties</h4>
      <p class="hint lead">L'appli met à jour les épisodes et les dates de sortie quand tu l'ouvres, au plus toutes les 3 h. Dernière mise à jour : <b>${esc(ago(db.meta.lastRefresh))}</b>.</p>
      <button class="btn" data-action="refresh"${ui.refreshing ? ' disabled' : ''}>${ui.refreshing ? 'Actualisation…' : 'Actualiser maintenant'}</button>
    </section>
    <section class="block"><h4>Stockage</h4>
      <p class="hint lead">${plural(db.items.length, 'titre', 'titres')} · ${n(Math.max(1, Math.round(bytes / 1024)))} Ko${ui.persisted ? " · protégé contre l'effacement automatique" : ''}.</p>
      <button class="btn danger" data-action="wipe">Tout effacer</button>
    </section>
    <section class="block"><h4>À propos</h4><p class="hint lead">Où j'en suis ${VERSION}. Infos des titres : <a href="https://anilist.co" target="_blank" rel="noopener">AniList</a> (animés et scans) et <a href="https://www.tvmaze.com" target="_blank" rel="noopener">TVmaze</a> (séries, licence CC BY-SA). Seuls tes recherches et les numéros des titres à mettre à jour sont envoyés à ces deux services : ta liste, tes notes et tes avis restent sur le téléphone.</p></section>`;
}
function openSettings() {
  openSheet(settingsHTML(), {
    kind: 'settings', label: 'Réglages',
    onClick: (a) => {
      if (a === 'export') exportBackup();
      else if (a === 'import') $('#imp', sheet.panel).click();
      else if (a === 'refresh') { refreshAll({ quiet: false }); rerenderSettings(); }
      else if (a === 'wipe') wipeAll();
    },
    onChange: (e) => {
      if (e.target.id === 'imp') { const file = e.target.files?.[0]; e.target.value = ''; importFile(file); }
    },
  });
}
function rerenderSettings() {
  if (!sheet || sheet.kind !== 'settings') return;
  const top = sheet.panel.scrollTop;
  sheet.panel.innerHTML = settingsHTML();
  sheet.panel.scrollTop = top;
}

async function exportBackup() {
  const data = { app: 'ou-j-en-suis', v: 1, exported: new Date().toISOString(), items: db.items, history: db.history };
  const name = `ou-j-en-suis-${dayKey()}.json`;
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  let file = null;
  try { file = new File([blob], name, { type: 'application/json' }); } catch (e) { /* vieux navigateur */ }
  if (file && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      backupDone();
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  backupDone();
}
function backupDone() {
  db.meta.lastBackup = now();
  save();
  rerenderSettings();
  softRender();
  toast('Sauvegarde exportée');
}

function cleanItem(raw) {
  if (!isObj(raw) || typeof raw.id !== 'string' || !/^[a-z]{2}-[a-z0-9]+$/i.test(raw.id)) return null;
  if (!TYPES[raw.type] || !STATUS[raw.status] || typeof raw.title !== 'string' || !raw.title.trim()) return null;
  const it = { ...raw };
  it.cover = httpsOr(it.cover);
  it.url = httpsOr(it.url);
  for (const k of ['p', 'ps', 'pe', 'w']) it[k] = Number.isFinite(it[k]) ? Math.max(0, Math.floor(it[k])) : (k === 'ps' ? 1 : 0);
  it.rating = Number.isInteger(it.rating) && it.rating >= 1 && it.rating <= 10 ? it.rating : null;
  it.seasons = Array.isArray(it.seasons) ? it.seasons.filter((s) => isObj(s) && Number.isInteger(s.n) && Number.isInteger(s.c)) : [];
  if (it.next && !(Number.isFinite(it.next.at) && Number.isFinite(it.next.ep))) it.next = null;
  return it;
}
async function importFile(file) {
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch (e) { toast("Ce fichier n'est pas une sauvegarde valide."); return; }
  if (!isObj(data) || data.app !== 'ou-j-en-suis' || !Array.isArray(data.items)) { toast("Ce fichier n'est pas une sauvegarde d'Où j'en suis."); return; }
  const items = data.items.map(cleanItem).filter(Boolean);
  let mode = 'replace';
  if (db.items.length) {
    mode = await ask({
      title: 'Importer la sauvegarde',
      text: `Elle contient ${plural(items.length, 'titre', 'titres')}, ta liste actuelle ${plural(db.items.length, 'titre', 'titres')}.`,
      buttons: [{ label: 'Fusionner avec ma liste', value: 'merge', cls: 'primary' }, { label: 'Remplacer ma liste', value: 'replace', cls: 'danger' }, { label: 'Annuler', value: null }],
    });
    if (!mode) return;
  }
  const hist = {};
  if (isObj(data.history)) {
    for (const [k, v] of Object.entries(data.history)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(v)) hist[k] = [0, 1, 2].map((i) => Math.max(0, Math.floor(Number(v[i]) || 0)));
    }
  }
  if (mode === 'replace') {
    db.items = items;
    db.history = hist;
  } else {
    const map = new Map(db.items.map((i) => [i.id, i]));
    for (const it of items) {
      const cur = map.get(it.id);
      if (!cur || (it.updated || 0) > (cur.updated || 0)) map.set(it.id, it);
    }
    db.items = [...map.values()];
    for (const [k, v] of Object.entries(hist)) {
      const cur = db.history[k] || [0, 0, 0];
      db.history[k] = cur.map((x, i) => Math.max(x, v[i]));
    }
  }
  db.meta.lastRefresh = 0;
  save();
  closeSheet();
  render();
  toast(`Sauvegarde importée : ${plural(items.length, 'titre', 'titres')}`);
  maybeRefresh();
}

async function wipeAll() {
  const ok = await ask({
    title: 'Tout effacer ?',
    text: `${plural(db.items.length, 'titre', 'titres')}, tes notes et tes stats seront supprimés de ce téléphone. Exporte d'abord une sauvegarde si tu veux pouvoir revenir en arrière.`,
    buttons: [{ label: 'Tout effacer', value: true, cls: 'danger' }, { label: 'Annuler', value: false }],
  });
  if (!ok) return;
  const keep = { installDismissed: db.meta.installDismissed };
  db = emptyDb();
  db.meta = keep;
  save();
  closeSheet();
  render();
  toast('Liste effacée');
}

/* ---------------------------------------------------------------- démarrage */

function onViewClick(e) {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const id = el.dataset.id || el.closest('[data-id]')?.dataset.id;
  switch (el.dataset.action) {
    case 'step': step(byId(id), 1); break;
    case 'open': openDetail(id); break;
    case 'type': ui.type = el.dataset.v; render(); break;
    case 'lstatus': ui.libStatus = el.dataset.v; render(); break;
    case 'add': openAdd(); break;
    case 'refresh': refreshAll({ quiet: false }); break;
    case 'backup': exportBackup(); break;
    case 'snooze-backup': db.meta.backupSnooze = now(); save(); render(); break;
    case 'dismiss-install': db.meta.installDismissed = true; save(); render(); break;
    case 'wk': {
      const i = Number(el.dataset.i);
      const c = el.dataset.chart;
      ui.chartSel = ui.chartSel && ui.chartSel.id === c && ui.chartSel.i === i ? null : { id: c, i };
      render();
      break;
    }
    default: break;
  }
}

function wire() {
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
    if (ui.tab === b.dataset.tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    ui.tab = b.dataset.tab;
    ui.chartSel = null;
    render();
    window.scrollTo(0, 0);
    if (ui.tab === 'releases') maybeRefresh();
  }));
  $('#fab').addEventListener('click', openAdd);
  $('#btn-settings').addEventListener('click', openSettings);
  const view = $('#view');
  view.addEventListener('click', onViewClick);
  view.addEventListener('input', (e) => {
    if (e.target.id === 'lib-q') { ui.libQuery = e.target.value; $('#lib-list').innerHTML = libListHTML(); }
  });
  view.addEventListener('change', (e) => {
    if (e.target.id === 'lib-sort') { ui.libSort = e.target.value; $('#lib-list').innerHTML = libListHTML(); }
  });
  document.addEventListener('error', (e) => { if (e.target instanceof HTMLImageElement) e.target.classList.add('broken'); }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const d = document.querySelector('.dialog-wrap');
    if (d) d.click(); else closeSheet();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { if (saveTimer) save(); return; }
    maybeRefresh();
    softRender();
  });
  window.addEventListener('pagehide', () => { if (saveTimer) save(); });
  window.addEventListener('online', maybeRefresh);
}

function init() {
  pruneHistory();
  wire();
  render();
  if (navigator.storage?.persist) {
    navigator.storage.persisted()
      .then((p) => p || navigator.storage.persist())
      .then((p) => { ui.persisted = !!p; })
      .catch(() => {});
  }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  setTimeout(maybeRefresh, 600);
}

init();
