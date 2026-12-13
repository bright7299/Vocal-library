import * as CFG from './config.js';

// ───────────────────────── 설정 ─────────────────────────
const SUPABASE_URL = String(CFG.SUPABASE_URL || '').trim();
const SUPABASE_KEY = String(CFG.SUPABASE_KEY || '').trim();
const SITE_TITLE = String(CFG.SITE_TITLE || '미디어 서재');
const DEMO = !SUPABASE_URL || !SUPABASE_KEY;
const DRIVE_KEY = String(CFG.DRIVE_API_KEY || '').trim();
const DRIVE_FOLDER = (() => {
  const s = String(CFG.DRIVE_FOLDER || '').trim();
  const m = s.match(/\/folders\/([\w-]{10,})/) || s.match(/[?&]id=([\w-]{10,})/) || s.match(/^([\w-]{10,})$/);
  return m ? m[1] : '';
})();
const DRIVE_ON = !!(DRIVE_KEY && DRIVE_FOLDER);
const ADMIN_LINKS = (Array.isArray(CFG.ADMIN_LINKS) ? CFG.ADMIN_LINKS : []).filter((l) => l && /^https:\/\//.test(l.url || ''));
const ICONS = {
  code: '<path fill="currentColor" d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54l-.02-2.1c-3.13.68-3.8-1.33-3.8-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.68.08-.68 1.13.08 1.72 1.16 1.72 1.16 1 1.72 2.63 1.22 3.27.93.1-.73.39-1.22.71-1.5-2.5-.28-5.13-1.25-5.13-5.56 0-1.23.44-2.24 1.16-3.03-.12-.28-.5-1.43.11-2.98 0 0 .94-.3 3.09 1.16a10.72 10.72 0 0 1 5.62 0c2.15-1.46 3.09-1.16 3.09-1.16.61 1.55.23 2.7.11 2.98a4.36 4.36 0 0 1 1.16 3.03c0 4.32-2.63 5.28-5.14 5.56.4.35.76 1.03.76 2.08v3.09c0 .3.2.65.77.54A11.25 11.25 0 0 0 12 .75Z"/>',
  db: '<path fill="#3ecf8e" d="M13.3 23.4c-.5.6-1.4.3-1.4-.4V12h8.9c1 0 1.6 1.1 1 1.9Z"/><path fill="#37bd83" d="M10.7.6c.5-.6 1.4-.3 1.4.4v11H3.2c-1 0-1.6-1.1-1-1.9Z"/>',
  folder: '<path fill="#0f9d58" d="M8 2h7L7 17H0Z"/><path fill="#f4b400" d="M8 2h7l9 15h-7Z"/><path fill="#4285f4" d="M0 17h24l-3.5 6h-17Z"/>',
};
const DRIVE_ADMIN = CFG.DRIVE_ADMIN || {};
const BUCKET = 'media';
const MAX_FILE = 50 * 1024 * 1024; // Supabase 무료 요금제 파일 1개 한도

const KIND = {
  youtube: { label: '유튜브', group: 'video' },
  vimeo: { label: 'Vimeo', group: 'video' },
  drive: { label: '드라이브', group: 'video' },
  video: { label: '영상', group: 'video' },
  image: { label: '사진', group: 'image' },
  file: { label: '파일', group: 'file' },
  link: { label: '링크', group: 'link' },
  note: { label: '메모', group: 'note' },
};
const GROUPS = [['all', '전체'], ['video', '영상'], ['image', '사진'], ['file', '파일'], ['link', '링크'], ['note', '메모']];
const SIZES = ['목록', '작게', '보통', '크게', '아주 크게'];
const SORTS = [['new', '최근 등록순'], ['date', '날짜 최신순'], ['old', '날짜 오래된순'], ['title', '제목순']];
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';

// ───────────────────────── 도구 ─────────────────────────
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n ?? '').padStart(4, '0');
const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
const fmtDate = (d) => (d ? String(d).slice(0, 10).replace(/-/g, '.') : '');
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
function fmtTime(t) {
  const d = new Date(t); if (isNaN(d)) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function fmtSize(b) {
  if (!b) return '';
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))}KB`;
  return `${(b / 1024 / 1024).toFixed(1)}MB`;
}
function hue(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) % 360; return h; }

function safeUrl(u) {
  try { const x = new URL(u); return (x.protocol === 'https:' || x.protocol === 'http:') ? x.href : null; } catch { return null; }
}
function normalizeUrl(s) {
  s = String(s || '').trim();
  if (!s) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s) && /^[\w-]+(\.[\w-]+)+/.test(s)) s = 'https://' + s;
  return safeUrl(s) || '';
}
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } }

function ytInfo(u) {
  try {
    const x = new URL(u);
    const h = x.hostname.replace(/^(www|m|music)\./, '');
    let id = null;
    if (h === 'youtu.be') id = x.pathname.slice(1).split('/')[0];
    else if (h === 'youtube.com' || h === 'youtube-nocookie.com') {
      if (x.pathname === '/watch') id = x.searchParams.get('v');
      else { const m = x.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]+)/); if (m) id = m[1]; }
    }
    if (!id || !/^[\w-]{6,20}$/.test(id)) return null;
    const t = x.searchParams.get('t') || x.searchParams.get('start');
    let start = 0;
    if (t) { const m = String(t).match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/); if (m) start = (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); }
    return { id, start };
  } catch { return null; }
}
function driveId(u) {
  try {
    const x = new URL(u);
    if (x.hostname !== 'drive.google.com') return null;
    const m = x.pathname.match(/\/file\/d\/([\w-]{10,})/);
    if (m) return m[1];
    const id = x.searchParams.get('id');
    return id && /^[\w-]{10,}$/.test(id) ? id : null;
  } catch { return null; }
}
function vimeoId(u) {
  try {
    const x = new URL(u);
    if (!/(^|\.)vimeo\.com$/.test(x.hostname)) return null;
    const m = x.pathname.match(/\/(?:video\/)?(\d{5,})/);
    return m ? m[1] : null;
  } catch { return null; }
}
function kindFromUrl(u) {
  if (ytInfo(u)) return 'youtube';
  if (vimeoId(u)) return 'vimeo';
  if (driveId(u)) return 'drive';
  let p = ''; try { p = new URL(u).pathname.toLowerCase(); } catch { /* */ }
  if (/\.(mp4|webm|m4v|ogv|mov)$/.test(p)) return 'video';
  if (/\.(jpe?g|png|gif|webp|avif|svg)$/.test(p)) return 'image';
  return 'link';
}
function kindFromFile(f) {
  const t = f.type || '', n = f.name.toLowerCase();
  if (t.startsWith('video/') || /\.(mp4|webm|m4v|mov)$/.test(n)) return 'video';
  if ((t.startsWith('image/') && !/hei[cf]/.test(t)) || /\.(jpe?g|png|gif|webp|avif|svg)$/.test(n)) return 'image';
  return 'file';
}

// 게시글·댓글 속 주소를 클릭할 수 있는 링크로 바꿔요. (나머지는 모두 글자로 안전하게 표시)
function linkify(text) {
  const re = /(?:https?:\/\/|\bwww\.)[^\s<>"'ᄀ-ᇿ㄰-㆏가-힯]+/gi;
  let out = '', last = 0;
  for (const m of String(text ?? '').matchAll(re)) {
    let url = m[0], trail = '';
    while (/[.,!?;:'"\])}>]$/.test(url)) {
      const ch = url.slice(-1);
      if (ch === ')') {
        const o = (url.match(/\(/g) || []).length, c = (url.match(/\)/g) || []).length;
        if (c <= o) break;
      }
      trail = ch + trail; url = url.slice(0, -1);
    }
    const href = safeUrl(/^www\./i.test(url) ? 'https://' + url : url);
    out += esc(text.slice(last, m.index));
    out += href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow">${esc(url)}</a>` : esc(url);
    out += esc(trail);
    last = m.index + m[0].length;
  }
  return out + esc(String(text ?? '').slice(last));
}

function parseTags(s) {
  const out = [];
  for (let t of String(s || '').split(/[,，\n]/)) {
    t = t.trim().replace(/^#+/, '').trim();
    if (t && !out.includes(t)) out.push(t.slice(0, 30));
  }
  return out.slice(0, 20);
}

function niceError(e) {
  const m = String(e?.message || e || '');
  if (/row-level security|permission denied|not authorized|Unauthorized/i.test(m)) return '권한이 없어요. 관리자로 로그인했는지, SQL의 관리자 이메일이 맞는지 확인해 주세요.';
  if (/too large|maximum allowed size|Payload/i.test(m)) return '파일이 너무 커요. 파일 하나는 50MB까지 올릴 수 있어요.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return '서버에 연결하지 못했어요. 인터넷 연결이나 Supabase 프로젝트가 일시정지됐는지 확인해 주세요.';
  if (/Invalid login credentials/i.test(m)) return '이메일 또는 비밀번호가 맞지 않아요.';
  return m || '알 수 없는 오류가 났어요.';
}

// 올린 영상의 한 장면, 또는 큰 사진의 작은 버전을 표지로 만들어요.
function autoCover(file, kind) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    let finished = false;
    const done = (blob) => { if (finished) return; finished = true; clearTimeout(timer); URL.revokeObjectURL(url); resolve(blob || null); };
    const timer = setTimeout(() => done(null), 10000);
    const draw = (src, w0, h0) => {
      try {
        if (!w0 || !h0) return done(null);
        const w = Math.min(960, w0), h = Math.round(h0 * w / w0);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(src, 0, 0, w, h);
        c.toBlob((b) => done(b), 'image/jpeg', 0.82);
      } catch { done(null); }
    };
    if (kind === 'video') {
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.addEventListener('loadeddata', () => { v.currentTime = Math.min(1, (v.duration || 3) / 3); }, { once: true });
      v.addEventListener('seeked', () => draw(v, v.videoWidth, v.videoHeight), { once: true });
      v.addEventListener('error', () => done(null), { once: true });
      v.src = url;
    } else {
      const img = new Image();
      img.onload = () => draw(img, img.naturalWidth, img.naturalHeight);
      img.onerror = () => done(null);
      img.src = url;
    }
  });
}

// ───────────────────────── 저장소: Supabase ─────────────────────────
async function supabaseBackend() {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
  const chk = ({ data, error }) => { if (error) throw error; return data; };
  const COMMENT_COLS = 'id,item_id,name,body,is_owner,created_at';
  return {
    demo: false,
    async user() { const { data } = await sb.auth.getSession(); return data.session?.user ?? null; },
    async isOwner() { const { data, error } = await sb.rpc('is_owner'); return !error && data === true; },
    async signIn(email, password) { chk(await sb.auth.signInWithPassword({ email, password })); },
    async signOut() { await sb.auth.signOut(); },
    async listItems() { return chk(await sb.from('items').select('*').order('no', { ascending: false })); },
    async saveItem(row, id) {
      if (id) return chk(await sb.from('items').update({ ...row, updated_at: new Date().toISOString() }).eq('id', id).select().single());
      return chk(await sb.from('items').insert(row).select().single());
    },
    async deleteItem(it) {
      const files = [...new Set([it.file_path, it.cover_path].filter(Boolean))];
      if (files.length) chk(await sb.storage.from(BUCKET).remove(files));
      chk(await sb.from('items').delete().eq('id', it.id));
    },
    async upload(file) {
      const ext = (file.name.match(/\.([a-z0-9]{1,8})$/i)?.[1] || 'bin').toLowerCase();
      const path = `${new Date().getFullYear()}/${uuid()}.${ext}`;
      chk(await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined, cacheControl: '31536000', upsert: false }));
      return path;
    },
    publicUrl(path) { return path ? sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : ''; },
    async removeFiles(paths) { if (paths.length) await sb.storage.from(BUCKET).remove(paths); },
    async listComments(itemId) { return chk(await sb.from('comments').select(COMMENT_COLS).eq('item_id', itemId).order('created_at')); },
    async commentCounts() {
      const rows = chk(await sb.rpc('comment_counts')) || [];
      return Object.fromEntries(rows.map((r) => [r.item_id, Number(r.n)]));
    },
    async addComment(c) { chk(await sb.from('comments').insert(c)); },
    async deleteComment(id, token, asOwner) {
      if (asOwner) { chk(await sb.from('comments').delete().eq('id', id)); return; }
      const ok = chk(await sb.rpc('delete_my_comment', { cid: id, tok: token }));
      if (!ok) throw new Error('이 댓글을 지울 수 없어요.');
    },
    async hasHidden() { const { error } = await sb.from('items').select('hidden').limit(1); return !error; },
    async insertItems(rows) { return rows.length ? chk(await sb.from('items').insert(rows).select()) : []; },
    async updateItems(ids, patch) { if (ids.length) chk(await sb.from('items').update({ ...patch, updated_at: new Date().toISOString() }).in('id', ids)); },
    async listBoards() { return chk(await sb.from('boards').select('*').order('sort').order('created_at')); },
    async saveBoard(row, id) {
      if (id) return chk(await sb.from('boards').update(row).eq('id', id).select().single());
      return chk(await sb.from('boards').insert(row).select().single());
    },
    async deleteBoard(id) { chk(await sb.from('boards').delete().eq('id', id)); },
  };
}

// ───────────────────────── 저장소: 데모(이 브라우저에만 저장) ─────────────────────────
function demoBackend() {
  const KEY = 'media-library-demo-v1';
  const blobs = new Map();
  let db = null;
  try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* */ }
  if (!db) {
    const t = new Date().toISOString();
    db = {
      seq: 3,
      items: [
        { id: uuid(), no: 1, kind: 'note', title: '예시: 메모', body: '주소나 파일 없이 글만 남길 수도 있어요.\n게시글 속 링크는 바로 눌러서 열려요 → www.youtube.com\n참고 자료(https://supabase.com/docs).', collection: '예시', tags: ['예시'], item_date: today(), created_at: t },
        { id: uuid(), no: 2, kind: 'link', url: 'https://pages.github.com/', title: '예시: 웹 링크', body: '웹 주소를 붙여 넣으면 링크 카드가 돼요.', collection: '예시', tags: ['예시', '링크'], item_date: today(), created_at: t },
        { id: uuid(), no: 3, kind: 'youtube', url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', title: '예시: 유튜브 영상 (Big Buck Bunny)', body: "유튜브 '일부 공개' 영상도 이렇게 서재 안에서 바로 재생돼요.\n출처: https://peach.blender.org", collection: '예시', tags: ['예시', '영상'], item_date: today(), created_at: t },
      ],
      comments: [],
    };
    db.comments.push({ id: uuid(), item_id: db.items[2].id, name: '방문자', body: '댓글에도 링크를 남길 수 있어요: https://www.blender.org', is_owner: false, created_at: t, token: null });
  }
  db.boards = db.boards || [];
  let owner = localStorage.getItem(KEY + ':owner') === '1';
  const save = () => localStorage.setItem(KEY, JSON.stringify(db));
  save();
  return {
    demo: true,
    async user() { return owner ? { email: 'demo' } : null; },
    async isOwner() { return owner; },
    async signIn() { owner = true; localStorage.setItem(KEY + ':owner', '1'); },
    async signOut() { owner = false; localStorage.removeItem(KEY + ':owner'); },
    async listItems() { return db.items.map((x) => ({ ...x })); },
    async saveItem(row, id) {
      if (id) {
        const i = db.items.findIndex((x) => x.id === id);
        db.items[i] = { ...db.items[i], ...row };
        save(); return { ...db.items[i] };
      }
      const it = { ...row, id: uuid(), no: ++db.seq, created_at: new Date().toISOString() };
      db.items.push(it); save(); return { ...it };
    },
    async deleteItem(it) {
      db.items = db.items.filter((x) => x.id !== it.id);
      db.comments = db.comments.filter((c) => c.item_id !== it.id); save();
    },
    async upload(file) { const p = 'demo/' + uuid(); blobs.set(p, URL.createObjectURL(file)); return p; },
    publicUrl(p) { return blobs.get(p) || ''; },
    async removeFiles() { },
    async listComments(itemId) { return db.comments.filter((c) => c.item_id === itemId).map(({ token, ...c }) => c); },
    async commentCounts() { const o = {}; for (const c of db.comments) o[c.item_id] = (o[c.item_id] || 0) + 1; return o; },
    async addComment(c) { db.comments.push({ ...c, is_owner: owner, created_at: new Date().toISOString() }); save(); },
    async deleteComment(id, token, asOwner) {
      const c = db.comments.find((x) => x.id === id);
      if (!c || (!asOwner && c.token !== token)) throw new Error('이 댓글을 지울 수 없어요.');
      db.comments = db.comments.filter((x) => x.id !== id); save();
    },
    async hasHidden() { return true; },
    async insertItems(rows) {
      const out = rows.map((r) => ({ ...r, id: uuid(), no: ++db.seq, created_at: new Date().toISOString() }));
      db.items.push(...out); save(); return out.map((x) => ({ ...x }));
    },
    async updateItems(ids, patch) { for (const it of db.items) if (ids.includes(it.id)) Object.assign(it, patch); save(); },
    async listBoards() { return [...db.boards].sort((a, b) => a.sort - b.sort || a.created_at.localeCompare(b.created_at)); },
    async saveBoard(row, id) {
      if (id) { const b = db.boards.find((x) => x.id === id); Object.assign(b, row); save(); return { ...b }; }
      const b = { sort: 0, ...row, id: uuid(), created_at: new Date().toISOString() };
      db.boards.push(b); save(); return { ...b };
    },
    async deleteBoard(id) {
      db.boards = db.boards.filter((x) => x.id !== id);
      for (const it of db.items) if (it.board_id === id) it.board_id = null;
      save();
    },
  };
}

// ───────────────────────── 구글 드라이브 폴더 ─────────────────────────
// config.js에 적은 드라이브 폴더의 영상을 읽어 와요. 폴더는 '링크가 있는 모든 사용자'로 공유돼 있어야 해요.
async function driveFolderFiles() {
  if (!DRIVE_ON) return [];
  const out = [];
  let page = '';
  do {
    const p = new URLSearchParams({
      q: `'${DRIVE_FOLDER}' in parents and trashed = false and mimeType contains 'video/'`,
      fields: 'nextPageToken,files(id,name,createdTime,modifiedTime,size,thumbnailLink,videoMediaMetadata(width,height))',
      pageSize: '1000', orderBy: 'createdTime desc', key: DRIVE_KEY,
      supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
    });
    if (page) p.set('pageToken', page);
    const r = await fetch('https://www.googleapis.com/drive/v3/files?' + p);
    if (!r.ok) {
      let m = ''; try { m = (await r.json()).error?.message || ''; } catch { /* */ }
      throw new Error(`드라이브 응답 ${r.status}${m ? ' · ' + m : ''}`);
    }
    const j = await r.json();
    out.push(...(j.files || []));
    page = j.nextPageToken || '';
  } while (page && out.length < 5000);
  return out;
}
// 서재에 등록된 드라이브 영상이 드라이브에서 지워졌는지(휴지통·영구 삭제) 확인해요. 확실할 때만 true.
async function driveGone(id) {
  const p = new URLSearchParams({ fields: 'id,trashed', key: DRIVE_KEY, supportsAllDrives: 'true' });
  try {
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?` + p);
    if (r.status === 404) return true;
    if (!r.ok) return false;
    return (await r.json()).trashed === true;
  } catch { return false; }
}
function localDate(t) {
  const d = new Date(t); if (isNaN(d)) return null;
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}
// 파일 이름 속 날짜(예: '2026 12 02_…', '20261005_203054')를 찾아요.
function dateFromName(name) {
  const m = String(name || '').match(/(?:^|\D)(20\d{2})[ ._-]?(0[1-9]|1[0-2])[ ._-]?(0[1-9]|[12]\d|3[01])(?!\d)/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}
// 아직 서재에 등록하지 않은 드라이브 영상은 '드라이브 폴더' 자료로 보여 줘요. (DB에는 없음)
// 날짜는 파일 이름 속 날짜, 없으면 드라이브에 올린 날이에요.
function driveItem(f) {
  const t = f.createdTime || f.modifiedTime || new Date().toISOString();
  return {
    id: 'gd:' + f.id, gd: f.id, virtual: true, kind: 'drive',
    url: `https://drive.google.com/file/d/${f.id}/view`,
    title: (f.name || '').replace(/\.[^.]+$/, '') || f.name || '제목 없음',
    body: '', collection: '', tags: [], board_id: null,
    item_date: dateFromName(f.name) || localDate(t), created_at: t,
    file_size: Number(f.size) || null,
    thumb: f.thumbnailLink ? f.thumbnailLink.replace(/=s\d+$/, '=s800') : '',
  };
}
// 서재(DB)에 넣을 드라이브 영상 한 줄
function driveRow(f, board_id = null) {
  const it = f.virtual ? f : driveItem(f);
  const row = { kind: 'drive', title: it.title.slice(0, 200), url: it.url, item_date: it.item_date, body: '', collection: '', tags: [] };
  if (board_id && !S.boardsMissing) row.board_id = board_id;
  return row;
}
// 드라이브 영상은 사이트 자체 플레이어로 바로 받아 재생해요(로딩 표시·재생바가 잘 보이게).
// 브라우저가 재생하지 못하면 드라이브 플레이어로 바꿔요.

// ───────────────────────── 상태 ─────────────────────────
let api;
const S = {
  items: [], counts: {}, owner: false,
  kind: 'all', collection: '', tag: '', q: '',
  sort: localStorage.getItem('lib-sort') || 'new',
  size: Math.min(4, Math.max(0, parseInt(localStorage.getItem('lib-size') ?? '2', 10) || 0)),
  cardSize: Math.min(4, Math.max(1, parseInt(localStorage.getItem('lib-card-size'), 10) || 2)),
  open: null, pushed: false, ed: null, lastComment: 0,
  driveMeta: {}, boards: [], boardsMissing: false, board: '', hidden: [], hiddenOk: false, sel: null,
  days: new Set(), dayAnchor: '', calY: new Date().getFullYear(), calM: new Date().getMonth(),
};
if (S.size) S.cardSize = S.size;

const byId = (id) => S.items.find((x) => x.id === id) || S.hidden.find((x) => x.id === id);
const noLabel = (it) => (it.virtual ? '드라이브 폴더' : 'No.' + pad(it.no));
const hashOf = (it) => (it.virtual ? '#/d/' + it.gd : '#/' + it.no);
const timeOf = (it) => Date.parse(it.created_at) || 0;
const pub = (p) => (p ? api.publicUrl(p) : '');
function mediaSrc(it) {
  if (it.file_path) return pub(it.file_path);
  if (['video', 'image', 'file'].includes(it.kind)) return safeUrl(it.url) || '';
  return '';
}
function thumbUrl(it) {
  if (it.cover_path) return pub(it.cover_path);
  if (it.kind === 'youtube') { const y = ytInfo(it.url); if (y) return `https://i.ytimg.com/vi/${y.id}/hqdefault.jpg`; }
  if (it.thumb) return it.thumb;
  if (it.kind === 'drive') { const d = driveId(it.url); if (d) return S.driveMeta[d]?.thumb || `https://drive.google.com/thumbnail?id=${d}&sz=w800`; }
  if (it.kind === 'image') return mediaSrc(it);
  return '';
}
const tokens = () => { try { return JSON.parse(localStorage.getItem('lib-ctokens') || '{}'); } catch { return {}; } };
const setTokens = (o) => localStorage.setItem('lib-ctokens', JSON.stringify(o));

// ───────────────────────── 목록 ─────────────────────────
function filtered() {
  const q = S.q.trim().toLowerCase();
  const bids = new Set(S.boards.map((b) => b.id));
  const base = S.board === 'hidden' ? S.hidden : S.items;
  return base.filter((it) => {
    if (S.board === 'hidden') { /* 숨긴 자료 전체 */ }
    else if (S.board === 'none') { if (it.board_id && bids.has(it.board_id)) return false; }
    else if (S.board && it.board_id !== S.board) return false;
    if (S.kind !== 'all' && KIND[it.kind]?.group !== S.kind) return false;
    if (S.collection && (it.collection || '') !== S.collection) return false;
    if (S.tag && !(it.tags || []).includes(S.tag)) return false;
    if (q) {
      const hay = [it.title, it.body, it.collection, (it.tags || []).join(' '), it.file_name, it.virtual ? '드라이브' : 'no.' + it.no + ' no.' + pad(it.no)].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
function sorted(list) {
  const a = [...list], d = (x) => x.item_date || '';
  const t = (x, y) => timeOf(y) - timeOf(x) || (y.no || 0) - (x.no || 0);
  if (S.sort === 'date') a.sort((x, y) => d(y).localeCompare(d(x)) || t(x, y));
  else if (S.sort === 'old') a.sort((x, y) => (d(x) || '9999').localeCompare(d(y) || '9999') || t(y, x));
  else if (S.sort === 'title') a.sort((x, y) => String(x.title).localeCompare(String(y.title), 'ko'));
  else a.sort(t);
  return a;
}

function thumbHTML(it) {
  const u = thumbUrl(it);
  if (u) return `<img src="${esc(u)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-fb>`;
  if (it.kind === 'video') { const s = mediaSrc(it); if (s) return `<video src="${esc(s)}#t=0.5" preload="metadata" muted playsinline tabindex="-1"></video>`; }
  return phHTML(it);
}
function phHTML(it) {
  const g = KIND[it.kind]?.group || 'link';
  // 영상(유튜브·드라이브 등)은 출처 글자를 쓰지 않아요.
  let inner = g === 'video' ? '' : `<span class="ph-label">${esc(KIND[it.kind]?.label || '')}</span>`;
  if (it.kind === 'note' && it.body) inner += `<p>${esc(it.body.slice(0, 160))}</p>`;
  else if (it.kind === 'link') inner += `<p class="ph-host">${esc(hostOf(it.url))}</p>`;
  else if (it.kind === 'file' && it.file_name) inner += `<p class="ph-host">${esc(it.file_name)}</p>`;
  return `<div class="ph ph-${g}">${inner}</div>`;
}
const pickCls = (it) => (S.sel ? ' sel-mode' + (S.sel.has(it.id) ? ' picked' : '') : '');
function cardHTML(it) {
  const k = KIND[it.kind] || KIND.link;
  const n = S.counts[it.id] || 0;
  const cm = n ? `<span class="cmc" title="댓글 ${n}개">댓글 ${n}</span>` : '';
  const canPlay = playable(it);
  if (S.size === 0) {
    return `<div class="row${pickCls(it)}" data-id="${it.id}">${S.sel ? '<span class="pick" aria-hidden="true"></span>' : ''}
      ${canPlay ? `<button class="r-play" data-play aria-label="여기서 재생: ${esc(it.title)}">${PLAY}</button>` : '<span class="r-sp"></span>'}
      <button class="r-main" data-open>
        <span class="r-no">${noLabel(it)}</span>
        <span class="r-kind k-${k.group}">${k.label}</span>
        <span class="r-title">${esc(it.title)}</span>
        <span class="r-coll">${esc(it.collection || '')}</span>
        <span class="r-date">${fmtDate(it.item_date)}</span>
        <span class="r-cm">${cm}</span>
      </button></div>`;
  }
  return `<article class="card${pickCls(it)}" data-id="${it.id}">${S.sel ? '<span class="pick" aria-hidden="true"></span>' : ''}
    <button class="thumb" ${canPlay ? `data-play aria-label="여기서 재생: ${esc(it.title)}"` : `data-open aria-label="${esc(it.title)} 열기"`}>${thumbHTML(it)}${canPlay ? `<span class="play">${PLAY}</span>` : ''}</button>
    <button class="cmeta" data-open>
      <span class="ctitle">${esc(it.title)}</span>
      <span class="csub"><span>${noLabel(it)}</span>${it.item_date ? `<span>${fmtDate(it.item_date)}</span>` : ''}${it.collection ? `<span>${esc(it.collection)}</span>` : ''}${cm}</span>
    </button></article>`;
}

// ── 메인 화면에서 바로 재생 ──
function playable(it) {
  if (KIND[it.kind]?.group !== 'video') return false;
  if (it.kind === 'youtube') return !!ytInfo(it.url);
  if (it.kind === 'vimeo') return !!vimeoId(it.url);
  if (it.kind === 'drive') return !!driveId(it.url);
  return !!mediaSrc(it);
}
let smallFrameObserver;
function stopInline() {
  if (!S.playing) return;
  const el = document.querySelector(`#grid [data-id="${S.playing}"]`);
  const it = byId(S.playing);
  S.playing = null;
  smallFrameObserver?.disconnect();
  stopMediaIn(el);
  if (el && it) el.outerHTML = cardHTML(it);
}
// 재생 중에는 카드 안의 제목 자리까지 플레이어로 써요.
// 영상 왼쪽 위 버튼으로 '크게(한 줄 전체)'와 '작게(썸네일 크기)'를 오가요. 플레이어를 옮기지 않고 모양만 바꿔서 끊기지 않아요.
// 작은 카드에서는 iframe의 재생 버튼과 조작 바가 들어갈 공간을 확보한 뒤 통째로 줄여요.
const ZOOM_IN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
const ZOOM_OUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';
function setZoom(card, big) {
  const th = card.querySelector('.thumb.playing');
  card.classList.toggle('inplace', !big);
  th?.classList.toggle('inplace', !big);
  const z = card.querySelector('[data-zoom]');
  if (z) { z.innerHTML = big ? ZOOM_OUT : ZOOM_IN; z.title = big ? '작게 보기' : '크게 보기'; z.setAttribute('aria-label', z.title); }
  if (big) requestAnimationFrame(() => card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
}
function playInline(el, it) {
  if (S.playing === it.id) return;
  stopInline();
  const card = document.querySelector(`#grid [data-id="${it.id}"]`) || el;
  const player = playerHTML(it);
  if (!player) { openItem(it); return; }
  S.playing = it.id;
  if (card.classList.contains('row')) {
    const bar = `<div class="pbar"><button class="btn" data-stop>■ 재생 닫기</button><button class="btn" data-open>게시글·댓글 보기</button></div>`;
    card.classList.add('playing');
    card.insertAdjacentHTML('beforeend', `<div class="row-player">${player}${bar}</div>`);
    wirePlayers(card);
    requestAnimationFrame(() => card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    return;
  }
  const th = card.querySelector('.thumb');
  const zoom = '<button class="zoom" type="button" data-zoom></button>';
  const meta = card.querySelector('.cmeta');
  const spacer = document.createElement('div');
  spacer.className = 'cmeta playing-spacer';
  spacer.innerHTML = meta.innerHTML;
  spacer.setAttribute('aria-hidden', 'true');
  meta.before(spacer);
  card.classList.add('playing');
  th.outerHTML = `<div class="thumb playing">${player}${zoom}<button class="zoom stop" type="button" data-stop title="재생 닫기" aria-label="재생 닫기">×</button><button class="zoom player-info" type="button" data-open title="게시글·댓글 보기" aria-label="게시글·댓글 보기">ⓘ</button></div>`;
  setZoom(card, false);
  wirePlayers(card);
  fitSmallFrame(card);
}
const EMBED_MIN = { width: 202, height: 202 };
// 드라이브의 하단 버튼들이 들어가도록 작은 카드에도 가로 공간을 넉넉히 줘요.
const DRIVE_PREVIEW_MIN = { width: 480, height: 270 };
function fitSmallFrame(card) {
  const pl = card.querySelector('.thumb.playing .pl');
  const fr = pl?.querySelector('iframe');
  if (!fr) return;
  const min = fr.hasAttribute('data-drive-preview') ? DRIVE_PREVIEW_MIN : EMBED_MIN;
  const fit = () => {
    const { width, height } = pl.getBoundingClientRect();
    const scale = card.classList.contains('inplace') && width && height
      ? Math.min(1, width / min.width, height / min.height)
      : 1;
    if (scale === 1) { fr.removeAttribute('style'); return; }
    fr.style.cssText = `inset:0 auto auto 0;width:${width / scale}px;height:${height / scale}px;transform:scale(${scale});transform-origin:0 0`;
  };
  if (typeof ResizeObserver !== 'undefined') {
    smallFrameObserver = new ResizeObserver(fit);
    smallFrameObserver.observe(pl);
  }
  fit();
}

function render() { renderBoards(); renderFilters(); renderGrid(); renderOwner(); }

// ── 왼쪽 게시판 ──
function renderBoards() {
  const show = S.boards.length > 0 || S.owner;
  $('#side').hidden = !show;
  $('#layout').classList.toggle('noside', !show);
  if (S.board && !['none', 'hidden'].includes(S.board) && !S.boards.some((b) => b.id === S.board)) S.board = '';
  if (S.board === 'hidden' && !S.hidden.length) S.board = '';
  const bids = new Set(S.boards.map((b) => b.id));
  const cnt = {}; let none = 0;
  for (const it of S.items) { if (it.board_id && bids.has(it.board_id)) cnt[it.board_id] = (cnt[it.board_id] || 0) + 1; else none++; }
  if (S.board === 'none' && !none) S.board = '';
  const btn = (id, label, n) => `<button class="bd${S.board === id ? ' on' : ''}" data-board="${esc(id)}"><span>${esc(label)}</span><small>${n}</small></button>`;
  let h = `<div class="bd-item">${btn('', '전체', S.items.length)}</div>`;
  h += S.boards.map((b, i) => `<div class="bd-item">${btn(b.id, b.name, cnt[b.id] || 0)}${S.owner ? `<span class="bd-ops"><button data-bup="${b.id}" title="위로 올리기" aria-label="${esc(b.name)} 위로"${i ? '' : ' disabled'}>▲</button><button data-bedit="${b.id}" title="이름 바꾸기" aria-label="${esc(b.name)} 이름 바꾸기">✎</button><button data-bdel="${b.id}" title="게시판 삭제" aria-label="${esc(b.name)} 삭제">✕</button></span>` : ''}</div>`).join('');
  if (S.boards.length && none) h += `<div class="bd-item">${btn('none', '미분류', none)}</div>`;
  if (S.owner && S.hidden.length) h += `<div class="bd-item bd-hidden">${btn('hidden', '숨긴 자료', S.hidden.length)}</div>`;
  if (S.owner && DRIVE_ON && !S.hiddenOk) h += '<p class="bd-note">드라이브 영상 자동 등록을 쓰려면 Supabase SQL Editor에서 <b>supabase_auto.sql</b>을 한 번 실행해 주세요.</p>';
  if (S.owner) h += S.boardsMissing
    ? '<p class="bd-note">게시판을 쓰려면 Supabase SQL Editor에서 <b>supabase_boards.sql</b>을 한 번 실행해 주세요.</p>'
    : '<button class="bd-add" data-badd>+ 게시판 추가</button>';
  $('#boards').innerHTML = h;
}
const boardName = (id) => S.boards.find((b) => b.id === id)?.name || '';
async function reloadBoards() { S.boards = await api.listBoards(); S.boardsMissing = false; }
async function boardAdd() {
  const name = (prompt('새 게시판 이름 (40자까지)') || '').trim().slice(0, 40);
  if (!name) return;
  try {
    const b = await api.saveBoard({ name, sort: Math.max(0, ...S.boards.map((x) => x.sort || 0)) + 1 });
    await reloadBoards(); S.board = b.id; S.days = new Set(); render(); toast('게시판을 만들었어요');
  } catch (e) { toast(niceError(e)); }
}
async function boardEdit(id) {
  const b = S.boards.find((x) => x.id === id); if (!b) return;
  const name = (prompt('게시판 이름', b.name) || '').trim().slice(0, 40);
  if (!name || name === b.name) return;
  try { await api.saveBoard({ name }, id); await reloadBoards(); render(); refreshOpen(); toast('이름을 바꿨어요'); } catch (e) { toast(niceError(e)); }
}
async function boardDel(id) {
  const b = S.boards.find((x) => x.id === id); if (!b) return;
  if (!confirm(`'${b.name}' 게시판을 지울까요?\n안에 있던 자료는 지워지지 않고 '미분류'로 옮겨져요.`)) return;
  try { await api.deleteBoard(id); if (S.board === id) S.board = ''; await reload(); toast('게시판을 지웠어요'); } catch (e) { toast(niceError(e)); }
}
async function boardUp(id) {
  const list = [...S.boards], i = list.findIndex((x) => x.id === id);
  if (i < 1) return;
  [list[i - 1], list[i]] = [list[i], list[i - 1]];
  try {
    await Promise.all(list.map((b, k) => (b.sort === k + 1 ? null : api.saveBoard({ sort: k + 1 }, b.id))));
    await reloadBoards(); render();
  } catch (e) { toast(niceError(e)); }
}

// ── 오른쪽 달력 ──
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const p2 = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
function fmtDay(k, short = false) {
  const [y, m, d] = k.split('-').map(Number);
  const w = WD[new Date(y, m - 1, d).getDay()];
  return short ? `${m}월 ${d}일 (${w})` : `${y}년 ${m}월 ${d}일 (${w})`;
}
function renderCal() {
  const y = S.calY, m = S.calM;
  const cnt = {};
  for (const it of filtered()) if (it.item_date) cnt[it.item_date] = (cnt[it.item_date] || 0) + 1;
  const td = today();
  const first = new Date(y, m, 1);
  const start = new Date(y, m, 1 - first.getDay());
  const weeks = Math.ceil((first.getDay() + new Date(y, m + 1, 0).getDate()) / 7);
  let cells = '';
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const k = ymd(d), n = cnt[k] || 0, wd = d.getDay();
    cells += `<button class="cd${d.getMonth() !== m ? ' out' : ''}${n ? ' has' : ''}${S.days.has(k) ? ' sel' : ''}${k === td ? ' today' : ''}${wd === 0 ? ' sun' : ''}${wd === 6 ? ' sat' : ''}" data-day="${k}" aria-label="${fmtDay(k)}${n ? ` 자료 ${n}개` : ''}" aria-pressed="${S.days.has(k)}"><span>${d.getDate()}</span>${n ? `<i>${n}</i>` : ''}</button>`;
  }
  const ym = `${y}-${p2(m + 1)}-`;
  const monthN = Object.entries(cnt).filter(([k]) => k.startsWith(ym)).reduce((a, [, n]) => a + n, 0);
  const years = Object.keys(cnt).map((k) => +k.slice(0, 4));
  const y0 = Math.min(y, new Date().getFullYear(), ...years) - 1, y1 = Math.max(y, new Date().getFullYear(), ...years) + 1;
  let ys = ''; for (let k = y0; k <= y1; k++) ys += `<option value="${k}"${k === y ? ' selected' : ''}>${k}년</option>`;
  let ms = ''; for (let k = 0; k < 12; k++) ms += `<option value="${k}"${k === m ? ' selected' : ''}>${k + 1}월</option>`;
  $('#cal').innerHTML = `
    <div class="cal-head">
      <button class="cal-nav" data-cal="prev" aria-label="이전 달">‹</button>
      <select id="cal-y" aria-label="년">${ys}</select><select id="cal-m" aria-label="월">${ms}</select>
      <button class="cal-nav" data-cal="next" aria-label="다음 달">›</button>
      <button class="cal-nav" data-cal-close title="달력 닫기" aria-label="달력 닫기">×</button>
    </div>
    <div class="cal-tools"><span>이 달 자료 ${monthN}개</span><button class="linkbtn" data-cal="today">오늘로</button></div>
    <div class="cal-grid">${WD.map((w, i) => `<span class="wd${i === 0 ? ' sun' : ''}${i === 6 ? ' sat' : ''}">${w}</span>`).join('')}${cells}</div>
    ${S.days.size ? `<div class="cal-sel"><b>${esc(daysLabel(true))}</b> 자료 ${[...S.days].reduce((a, k) => a + (cnt[k] || 0), 0)}개<button class="linkbtn" data-cal="clear">선택 해제</button></div>` : ''}`;
  $('#cal-toggle').textContent = S.days.size ? `달력 · ${daysLabel(true)}` : '달력';
}
// 고른 날짜를 글로: 하루 / 이어진 기간 / 몇 날
function daysLabel(short = false) {
  const ks = [...S.days].sort();
  if (!ks.length) return '';
  if (ks.length === 1) return fmtDay(ks[0], short);
  const span = daysBetween(ks[0], ks[ks.length - 1]);
  const md = (k) => { const [, m, d] = k.split('-').map(Number); return `${m}월 ${d}일`; };
  if (span.length === ks.length) return `${md(ks[0])} ~ ${md(ks[ks.length - 1])} (${ks.length}일)`;
  if (ks.length <= 3) return ks.map(md).join(', ');
  return `${md(ks[0])} 등 ${ks.length}일`;
}
function daysBetween(a, b) {
  if (a > b) [a, b] = [b, a];
  const [y, m, d] = a.split('-').map(Number);
  const out = []; const t = new Date(y, m - 1, d);
  for (let i = 0; i < 1000; i++) { const k = ymd(t); out.push(k); if (k >= b) break; t.setDate(t.getDate() + 1); }
  return out;
}
function calAction(a) {
  if (a === 'prev' || a === 'next') {
    const d = new Date(S.calY, S.calM + (a === 'prev' ? -1 : 1), 1);
    S.calY = d.getFullYear(); S.calM = d.getMonth(); renderCal(); return;
  }
  if (a === 'today') { const d = new Date(); S.calY = d.getFullYear(); S.calM = d.getMonth(); renderCal(); return; }
  if (a === 'clear') { S.days = new Set(); S.dayAnchor = ''; renderGrid(); }
}
// 날짜 고르기: 클릭 = 그날만(다시 누르면 해제), Ctrl/⌘+클릭 = 더하기·빼기, Shift+클릭 = 마지막으로 누른 날부터 기간,
// Alt+클릭 = 빼기, 끌기 = 기간(Ctrl 누르고 끌면 더하기, Alt 누르고 끌면 빼기).
function daySelection(base, start, end, mods, dragged) {
  const add = mods.ctrl;
  const set = new Set(base);
  if (dragged || mods.shift) {
    const range = daysBetween(dragged ? start : (S.dayAnchor || end), end);
    if (mods.alt) { range.forEach((k) => set.delete(k)); return set; }
    if (!add) set.clear();
    range.forEach((k) => set.add(k)); return set;
  }
  if (mods.alt) { set.delete(end); return set; }
  if (add) { set.has(end) ? set.delete(end) : set.add(end); return set; }
  return base.size === 1 && base.has(end) ? new Set() : new Set([end]);
}
// 날짜를 눌러도 화면은 움직이지 않아요(달력이 보이는 자리 그대로).
function applyDays(set, anchor) {
  S.days = set;
  if (anchor) S.dayAnchor = anchor;
  const y = window.scrollY;
  renderGrid();
  window.scrollTo({ top: y, behavior: 'instant' });
}
// 달력 크기: 오른쪽 아래 모서리를 끌어서 조절(두 번 누르면 기본 85%). 이 브라우저에 기억해요.
function wireCalendarResize() {
  const side = $('#cal-side'), cal = $('#cal'), grip = $('#cal-grip');
  if (!side || !cal || !grip) return; // index.html이 예전 것이어도 나머지는 동작하게
  const DEF = 0.85;
  const wide = () => innerWidth > 1000;
  const base = () => (wide() ? 330 : 420);
  const room = () => {
    const layout = $('#layout');
    const cs = getComputedStyle(layout);
    const width = layout.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return wide() ? width * 0.42 : width;
  };
  let z = parseFloat(localStorage.getItem('lib-calz')) || DEF;
  if (z > 3) z /= 100; // 예전 조절바는 85처럼 %로 저장했어요
  const apply = (v) => {
    const max = Math.max(0.6, Math.min(1.5, room() / base()));
    z = Math.min(max, Math.max(0.6, v));
    side.style.setProperty('--calz', z.toFixed(3));
  };
  apply(z);
  addEventListener('resize', () => apply(parseFloat(localStorage.getItem('lib-calz')) || z));
  let d = null;
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    try { grip.setPointerCapture(e.pointerId); } catch { /* 끌기 중 손가락이 이미 떨어진 경우 */ }
    const r = cal.getBoundingClientRect();
    d = { x: e.clientX, y: e.clientY, z, w: r.width, h: r.height, k: wide() ? -1 : 1 };
    document.body.classList.add('cal-resizing');
  });
  grip.addEventListener('pointermove', (e) => {
    if (!d) return;
    const wx = d.w + d.k * (e.clientX - d.x);
    const wy = d.w + (e.clientY - d.y) * (d.w / d.h);
    const w = Math.abs(wx - d.w) >= Math.abs(wy - d.w) ? wx : wy;
    apply(d.z * w / d.w);
  });
  const end = () => { if (!d) return; d = null; document.body.classList.remove('cal-resizing'); localStorage.setItem('lib-calz', z.toFixed(3)); };
  grip.addEventListener('pointerup', end);
  grip.addEventListener('pointercancel', end);
  grip.addEventListener('dblclick', () => { apply(DEF); localStorage.setItem('lib-calz', z.toFixed(3)); });
}
function wireCalendarPick() {
  const cal = $('#cal');
  let drag = null;
  const dayAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('#cal [data-day]')?.dataset.day;
  const paint = (set) => cal.querySelectorAll('[data-day]').forEach((b) => b.classList.toggle('sel', set.has(b.dataset.day)));
  cal.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-day]');
    if (!b || e.button !== 0) return;
    e.preventDefault();
    drag = { start: b.dataset.day, cur: b.dataset.day, moved: false, base: new Set(S.days), id: e.pointerId,
      mods: { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey, alt: e.altKey } };
    cal.querySelector('.cal-grid')?.classList.add('dragging');
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const k = dayAt(e);
    if (!k || k === drag.cur) return;
    drag.cur = k; drag.moved = drag.moved || k !== drag.start;
    if (drag.moved) paint(daySelection(drag.base, drag.start, k, drag.mods, true));
  });
  const finish = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    cal.querySelector('.cal-grid')?.classList.remove('dragging');
    if (e.type === 'pointercancel') { paint(S.days); return; }
    const set = daySelection(d.base, d.start, d.cur, d.mods, d.moved);
    applyDays(set, d.moved ? d.start : (d.mods.shift ? '' : d.cur));
  };
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
  // 키보드(Tab으로 옮겨 Enter/Space)로 누를 때
  cal.addEventListener('click', (e) => {
    const b = e.target.closest('[data-day]');
    if (!b || e.detail !== 0) return;
    const mods = { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey, alt: e.altKey };
    applyDays(daySelection(new Set(S.days), b.dataset.day, b.dataset.day, mods, false), mods.shift ? '' : b.dataset.day);
  });
}
// 날짜를 골랐으면 그날 자료를 맨 위에, 나머지는 아래에 따로 보여 줘요.
function ordered() {
  const list = sorted(filtered());
  if (!S.days.size) return { top: null, rest: list, all: list };
  const top = list.filter((it) => S.days.has(it.item_date));
  const rest = list.filter((it) => !S.days.has(it.item_date));
  return { top, rest, all: [...top, ...rest] };
}

function renderFilters() {
  const cnt = { all: S.items.length };
  for (const it of S.items) { const g = KIND[it.kind]?.group; cnt[g] = (cnt[g] || 0) + 1; }
  $('#kind-chips').innerHTML = GROUPS.filter(([g]) => g === 'all' || cnt[g])
    .map(([g, l]) => `<button class="chip${S.kind === g ? ' on' : ''}" data-kind="${g}">${l}<small>${cnt[g] || 0}</small></button>`).join('');

  const colls = [...new Set(S.items.map((x) => x.collection).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
  if (S.collection && !colls.includes(S.collection)) S.collection = '';
  $('#collection').innerHTML = `<option value="">모든 컬렉션</option>` + colls.map((c) => `<option${c === S.collection ? ' selected' : ''}>${esc(c)}</option>`).join('');
  $('#collection').hidden = !colls.length;
  $('#coll-list').innerHTML = colls.map((c) => `<option value="${esc(c)}">`).join('');

  const tc = {};
  for (const it of S.items) for (const t of it.tags || []) tc[t] = (tc[t] || 0) + 1;
  const tags = Object.entries(tc).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko')).slice(0, 40).map(([t]) => t);
  if (S.tag && !tags.includes(S.tag)) tags.unshift(S.tag);
  $('#tag-row').innerHTML = tags.map((t) => `<button class="tag${S.tag === t ? ' on' : ''}" data-tag="${esc(t)}">#${esc(t)}</button>`).join('');
}

function renderGrid() {
  document.body.dataset.size = S.size;
  $('#size').value = S.cardSize;
  $('#size-label').textContent = SIZES[S.cardSize];
  $('#card-size').hidden = S.size === 0;
  $('#view-mode [data-view="card"]').setAttribute('aria-pressed', String(S.size !== 0));
  $('#view-mode [data-view="list"]').setAttribute('aria-pressed', String(S.size === 0));
  const { top, rest, all: list } = ordered();
  const grid = $('#grid');
  smallFrameObserver?.disconnect();
  stopMediaIn(grid);
  S.playing = null; // 목록을 다시 그리면 바로 재생 중이던 영상은 멈춰요.
  grid.className = S.size === 0 ? 'grid list' : 'grid';
  if (!S.items.length) {
    grid.innerHTML = `<div class="empty"><p>아직 등록된 자료가 없어요.</p>${S.owner ? '<p>오른쪽 위 <b>+ 자료 추가</b>를 누르거나 파일을 화면에 끌어다 놓으세요.</p>' : ''}</div>`;
  } else if (top) {
    grid.innerHTML = `<div class="sec sec-day"><b>${esc(daysLabel())}</b><span>${top.length}개</span><button class="linkbtn" data-cal="clear">선택 해제</button></div>`
      + (top.length ? top.map(cardHTML).join('') : '<div class="sec-empty">이 날짜의 자료가 없어요.</div>')
      + (rest.length ? `<div class="sec sec-rest"><b>다른 날짜</b><span>${rest.length}개</span></div>` + rest.map(cardHTML).join('') : '');
  } else if (!list.length) {
    grid.innerHTML = `<div class="empty"><p>조건에 맞는 자료가 없어요.</p></div>`;
  } else {
    grid.innerHTML = list.map(cardHTML).join('');
  }
  renderCal();
  if (S.sel) renderSelbar();
  $('#count').textContent = list.length === S.items.length ? `자료 ${S.items.length}개` : `자료 ${list.length} / ${S.items.length}개`;
}

function renderOwner() {
  const links = $('#admin-links');
  const shortcuts = S.owner ? ADMIN_LINKS.filter((l) => Object.hasOwn(ICONS, l.icon)) : [];
  links.hidden = !shortcuts.length;
  links.innerHTML = shortcuts.map((l) => {
    const label = esc(l.label);
    return `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" title="${label} 새 탭에서 열기" aria-label="${label} 새 탭에서 열기"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[l.icon]}</svg></a>`;
  }).join('');
  $('#btn-add').hidden = !S.owner;
  $('#btn-trim').hidden = !S.owner;
  $('#btn-select').hidden = !S.owner;
  $('#btn-select').textContent = S.sel ? '선택 끝내기' : '여러 개 옮기기';
  $('#btn-login').textContent = S.owner ? '로그아웃' : '관리자';
}

async function reload() {
  try {
    let driveErr = '';
    const [items0, counts, gfiles, boards, hiddenOk] = await Promise.all([
      api.listItems(),
      api.commentCounts().catch(() => ({})),
      driveFolderFiles().catch((e) => { driveErr = niceError(e); return []; }),
      api.listBoards().then((b) => { S.boardsMissing = false; return b || []; }).catch(() => { S.boardsMissing = true; return []; }),
      api.hasHidden().catch(() => false),
    ]);
    S.boards = boards; S.hiddenOk = hiddenOk;
    let items = items0 || [];
    const regOf = (list) => new Set(list.filter((x) => x.kind === 'drive').map((x) => driveId(x.url)).filter(Boolean));
    let registered = regOf(items);
    // 관리자가 사이트를 열면 드라이브 폴더의 새 영상을 자동으로 서재에 등록해요(번호·게시글·댓글 사용 가능).
    const fresh = gfiles.filter((f) => !registered.has(f.id));
    if (S.owner && hiddenOk && fresh.length) {
      try {
        const added = await api.insertItems(fresh.map((f) => driveRow(f)));
        items = [...items, ...added];
        if (added.length) toast(`드라이브 새 영상 ${added.length}개를 서재에 등록했어요`);
      } catch (e) {
        driveErr = '자동 등록을 못 했어요 · ' + niceError(e);
        items = (await api.listItems().catch(() => null)) || items;
      }
      registered = regOf(items);
    }
    // 드라이브에서 지운 영상은 사이트에서 빼요. 방문자에게는 안 보이고, 관리자가 열면 '숨긴 자료'로 옮겨요
    // (게시글·댓글은 남아서 드라이브 휴지통에서 복원하면 '다시 보이기'로 되살릴 수 있어요).
    // 폴더 목록이 비었으면 공유 설정 문제일 수 있어서 건너뛰어요.
    if (DRIVE_ON && !driveErr && gfiles.length) {
      const inFolder = new Set(gfiles.map((f) => f.id));
      const missing = items.filter((x) => x.kind === 'drive' && !x.hidden && driveId(x.url) && !inFolder.has(driveId(x.url)));
      const gone = new Set();
      await Promise.all(missing.slice(0, 50).map(async (x) => { if (await driveGone(driveId(x.url))) gone.add(x.id); }));
      if (gone.size) {
        let moved = false;
        if (S.owner && hiddenOk) {
          try { await api.updateItems([...gone], { hidden: true }); moved = true; } catch { /* 표시만 빼요 */ }
        }
        items = moved ? items.map((x) => (gone.has(x.id) ? { ...x, hidden: true } : x)) : items.filter((x) => !gone.has(x.id));
        if (moved) toast(`드라이브에서 지운 영상 ${gone.size}개를 사이트에서 뺐어요 ('숨긴 자료'로 옮김)`);
      }
    }
    S.driveMeta = Object.fromEntries(gfiles.map((f) => [f.id, { w: f.videoMediaMetadata?.width, h: f.videoMediaMetadata?.height, thumb: f.thumbnailLink ? f.thumbnailLink.replace(/=s\d+$/, '=s800') : '' }]));
    // 숨긴 자료는 관리자의 '숨긴 자료'에서만 보여요. 등록한 드라이브 영상은 한 번만 보여요.
    S.hidden = S.owner ? items.filter((x) => x.hidden) : [];
    S.items = [...items.filter((x) => !x.hidden), ...gfiles.filter((f) => !registered.has(f.id)).map(driveItem)];
    S.counts = counts || {};
    $('#status').textContent = driveErr ? '드라이브 폴더 영상을 불러오지 못했어요: ' + driveErr : '';
  } catch (e) {
    $('#status').textContent = '자료를 불러오지 못했어요: ' + niceError(e);
  }
  render();
}

// ───────────────────────── 플레이어 ─────────────────────────
// 영상 비율(세로 영상은 세로로 크게). 드라이브 영상은 드라이브가 알려 준 크기를 써요.
function arOf(it) {
  const d = it.kind === 'drive' ? S.driveMeta[driveId(it.url)] : null;
  const w = it.w || d?.w, h = it.h || d?.h;
  return w && h ? `${w} / ${h}` : '16 / 9';
}
const SPIN = '<div class="spin" aria-live="polite"><i></i><span>영상 불러오는 중…</span></div>';
function frameHTML(src, it, allow, ref = '') {
  return `<div class="stage"><div class="pl" style="--ar:16 / 9"><iframe src="${esc(src)}" title="${esc(it.title)}" allow="${allow}" allowfullscreen data-volume-provider="${it.kind}"${ref ? ` referrerpolicy="${ref}"` : ''}></iframe>${SPIN}</div></div>`;
}
function driveFrameHTML(d, it) {
  return `<div class="stage"><div class="pl" style="--ar:${arOf(it)}"><iframe data-drive-preview src="https://drive.google.com/file/d/${d}/preview" title="${esc(it.title)}" allow="autoplay; fullscreen" allowfullscreen></iframe>${SPIN}</div></div>`;
}
function videoHTML(src, it) {
  const poster = thumbUrl(it);
  return `<div class="stage"><div class="pl" style="--ar:${arOf(it)}"><video src="${esc(src)}" controls autoplay playsinline preload="auto"${poster ? ` poster="${esc(poster)}"` : ''}></video>${SPIN}</div></div>`;
}
// 외부 플레이어 API는 해당 영상이 열릴 때만 불러와요.
let youtubeAPI;
function loadYouTubeAPI() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youtubeAPI) youtubeAPI = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timeout = setTimeout(() => fail(), 12000);
    function fail() {
      clearTimeout(timeout);
      script.remove();
      reject(new Error('YouTube API'));
    }
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout);
      resolve(window.YT);
    };
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = fail;
    document.head.append(script);
  }).catch((error) => { youtubeAPI = null; throw error; });
  return youtubeAPI;
}

function wireVolume(pl, media) {
  const kind = media.dataset.volumeProvider;
  const add = (initial, setVolume) => {
    if (!pl.isConnected) return null;
    pl.insertAdjacentHTML('beforeend', '<label class="pl-volume"><span aria-hidden="true">♪</span><input type="range" min="0" max="100" aria-label="볼륨" title="볼륨"></label>');
    const slider = pl.querySelector('.pl-volume input');
    slider.value = initial;
    slider.addEventListener('input', () => setVolume(Number(slider.value)));
    return slider;
  };
  if (media instanceof HTMLVideoElement) {
    const slider = add(media.muted ? 0 : media.volume * 100, (value) => {
      media.volume = value / 100;
      media.muted = value === 0;
    });
    media.addEventListener('volumechange', () => {
      if (slider) slider.value = media.muted ? 0 : media.volume * 100;
    });
  } else if (kind === 'youtube') {
    loadYouTubeAPI().then((YT) => {
      if (!media.isConnected) return;
      new YT.Player(media, { events: { onReady: ({ target }) => {
        add(target.isMuted() ? 0 : target.getVolume(), (value) => {
          target.setVolume(value);
          if (value) target.unMute();
          else target.mute();
        });
      } } });
    }).catch(() => {}); // 기본 플레이어의 볼륨 조작은 그대로 사용할 수 있어요.
  } else if (kind === 'vimeo') {
    import('https://cdn.jsdelivr.net/npm/@vimeo/player@2.30.3/+esm').then(async ({ default: Player }) => {
      if (!media.isConnected) return;
      const player = new Player(media);
      const initial = await player.getVolume();
      const slider = add(initial * 100, (value) => {
        player.setVolume(value / 100).catch(() => player.getVolume().then((v) => {
          if (slider) slider.value = v * 100;
        }).catch(() => {}));
      });
      if (slider) player.on('volumechange', ({ volume }) => { slider.value = volume * 100; });
    }).catch(() => {});
  }
}

// 로딩 표시를 붙여요.
function wirePlayers(root) {
  root.querySelectorAll('.pl:not([data-wired])').forEach((pl) => {
    pl.dataset.wired = '1';
    const spin = (on) => pl.classList.toggle('loading', on);
    spin(true);
    const fr = pl.querySelector('iframe');
    if (fr) {
      fr.addEventListener('load', () => spin(false), { once: true });
      setTimeout(() => spin(false), 12000);
      if (fr.dataset.volumeProvider) wireVolume(pl, fr);
      return;
    }
    const v = pl.querySelector('video'); if (!v) return;
    wireVolume(pl, v);
    v.addEventListener('loadedmetadata', () => {
      if (v.videoWidth && v.videoHeight) pl.style.setProperty('--ar', `${v.videoWidth} / ${v.videoHeight}`);
    });
    ['waiting', 'seeking', 'loadstart'].forEach((e) => v.addEventListener(e, () => spin(true)));
    ['playing', 'canplay', 'pause', 'ended'].forEach((e) => v.addEventListener(e, () => spin(false)));
    v.addEventListener('error', () => {
      spin(false);
      pl.insertAdjacentHTML('beforeend', '<p class="pl-note">이 브라우저가 이 영상을 열지 못했어요.</p>');
    });
  });
}
function stopMediaIn(root) {
  root?.querySelectorAll('video').forEach((v) => { try { v.pause(); v.removeAttribute('src'); v.load(); } catch { /* */ } });
}

// ───────────────────────── 보기 화면 ─────────────────────────
function playerHTML(it) {
  const src = mediaSrc(it);
  switch (it.kind) {
    case 'youtube': {
      const y = ytInfo(it.url); if (!y) break;
      const q = `autoplay=1&rel=0&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}${y.start ? '&start=' + y.start : ''}`;
      return frameHTML(`https://www.youtube.com/embed/${y.id}?${q}`, it, 'autoplay; encrypted-media; picture-in-picture; fullscreen', 'strict-origin-when-cross-origin');
    }
    case 'vimeo': {
      const v = vimeoId(it.url); if (!v) break;
      return frameHTML(`https://player.vimeo.com/video/${v}?autoplay=1`, it, 'autoplay; fullscreen; picture-in-picture');
    }
    case 'drive': {
      const d = driveId(it.url); if (!d) break;
      // 휴대폰 원본(HEVC)은 브라우저마다 못 트는 곳이 있어서, 드라이브 영상은 항상 드라이브 플레이어로 열어요.
      return driveFrameHTML(d, it);
    }
    case 'video':
      if (!src) break;
      return videoHTML(src, it);
    case 'image':
      if (!src) break;
      return `<div class="pic"><a href="${esc(src)}" target="_blank" rel="noopener"><img src="${esc(src)}" alt="${esc(it.title)}"></a></div>`;
    case 'file': {
      if (!src) break;
      const isPdf = /pdf/i.test(it.file_type || '') || /\.pdf($|\?)/i.test(it.file_name || src);
      if (isPdf) return `<div class="frame doc"><iframe src="${esc(src)}" title="${esc(it.title)}"></iframe></div>`;
      const th = thumbUrl(it);
      return th ? `<div class="pic"><img src="${esc(th)}" alt=""></div>` : '';
    }
    case 'link': {
      const u = safeUrl(it.url); if (!u) break;
      const th = thumbUrl(it);
      return `<a class="linkbox" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${th ? `<img src="${esc(th)}" alt="">` : ''}<span class="lb-host">${esc(hostOf(u))} ↗</span><span class="lb-url">${esc(u)}</span></a>`;
    }
    default: {
      const th = thumbUrl(it);
      return th ? `<div class="pic"><img src="${esc(th)}" alt=""></div>` : '';
    }
  }
  return '';
}

function ownerActions(it) {
  const drive = it.kind === 'drive' && driveId(it.url);
  const registered = !it.virtual;
  const hide = it.hidden
    ? '<button class="btn primary" data-act="unhide">다시 보이기</button>'
    : '<button class="btn" data-act="hide">게시판에서 숨기기</button>';
  return `<span class="grow"></span>
    ${registered ? '<button class="btn" data-act="edit">게시글 수정</button>' : ''}
    ${hide}
    ${drive ? '<button class="btn" data-act="drive-rename">드라이브 원본 이름 변경</button>' : ''}
    ${drive || registered ? `<button class="btn danger" data-act="delete">${drive ? '드라이브 원본 삭제' : it.file_path ? '게시글과 원본 삭제' : '게시글 삭제'}</button>` : ''}`;
}

function viewerHTML(it) {
  const k = KIND[it.kind] || KIND.link;
  const src = mediaSrc(it);
  const orig = it.kind !== 'link' ? safeUrl(it.url) : null;
  const tags = it.tags || [];
  return `${playerHTML(it)}
  <div class="vinfo">
    <div class="vmeta"><span class="v-no">${noLabel(it)}</span><span class="v-kind k-${k.group}">${k.label}</span>${it.item_date ? `<span>${fmtDate(it.item_date)}</span>` : ''}${boardName(it.board_id) ? `<button class="v-coll" data-board="${esc(it.board_id)}">${esc(boardName(it.board_id))}</button>` : ''}${it.collection ? `<button class="v-coll" data-coll="${esc(it.collection)}">${esc(it.collection)}</button>` : ''}</div>
    <h2 class="vtitle">${esc(it.title)}</h2>
    ${tags.length ? `<div class="vtags">${tags.map((t) => `<button class="tag" data-tag="${esc(t)}">#${esc(t)}</button>`).join('')}</div>` : ''}
    <div class="vactions">
      <button class="btn" data-act="copy">링크 복사</button>
      ${orig ? `<a class="btn" href="${esc(orig)}" target="_blank" rel="noopener noreferrer">원본 열기 ↗</a>` : ''}
      ${it.file_path && src ? `<a class="btn" href="${esc(src)}" target="_blank" rel="noopener">파일 열기${it.file_size ? ` · ${fmtSize(it.file_size)}` : ''}</a>` : ''}
      ${S.owner && it.virtual ? `<span class="grow"></span><button class="btn primary" data-act="register">서재에 등록</button>` : ''}
      ${S.owner && ['drive', 'video'].includes(it.kind) ? '<button class="btn" data-act="trim">✂ 자르기</button>' : ''}
      ${S.owner ? ownerActions(it) : ''}
    </div>
    ${it.body ? `<div class="post">${linkify(it.body)}</div>` : ''}
  </div>
  ${it.virtual ? `<section class="comments"><ul class="c-list"><li class="c-empty">구글 드라이브 폴더에서 자동으로 불러온 영상이에요. ${S.owner ? '<b>서재에 등록</b>을 누르면 게시글을 쓰고 댓글을 받을 수 있어요.' : '게시자가 서재에 등록하면 댓글을 남길 수 있어요.'}</li></ul></section>` : `<section class="comments">
    <h3>댓글 <span id="c-count"></span></h3>
    <ul id="c-list" class="c-list"><li class="c-empty">불러오는 중…</li></ul>
    <form id="c-form" class="c-form" autocomplete="off">
      <input name="name" maxlength="40" placeholder="이름" required value="${esc(localStorage.getItem('lib-cname') || (S.owner ? '게시자' : ''))}">
      <textarea name="body" maxlength="2000" rows="3" placeholder="댓글을 남겨 주세요. 링크도 쓸 수 있어요." required></textarea>
      <input name="website" class="hp" tabindex="-1" aria-hidden="true">
      <div class="c-foot"><span class="c-msg" id="c-msg"></span><button class="btn primary" type="submit">댓글 등록</button></div>
    </form>
  </section>`}`;
}

function navList() {
  const f = ordered().all;
  return f.some((x) => x.id === S.open) ? f : sorted(S.items);
}
function showViewer(it) {
  stopInline();
  S.open = it.id;
  const list = navList(), i = list.findIndex((x) => x.id === it.id);
  $('#vpos').textContent = i >= 0 ? `${i + 1} / ${list.length}` : '';
  $('#viewer [data-act="prev"]').disabled = i <= 0;
  $('#viewer [data-act="next"]').disabled = i < 0 || i >= list.length - 1;
  stopMediaIn($('#vbody'));
  $('#vbody').innerHTML = viewerHTML(it);
  wirePlayers($('#vbody'));
  $('#viewer').hidden = false;
  document.body.classList.add('lock');
  $('#viewer .sheet').scrollTop = 0;
  document.title = `${it.title} · ${SITE_TITLE}`;
  if (!it.virtual) loadComments(it.id);
}
function hideViewer() {
  if ($('#viewer').hidden) return;
  stopMediaIn($('#vbody'));
  $('#vbody').innerHTML = ''; // 재생 멈춤
  $('#viewer').hidden = true;
  document.body.classList.remove('lock');
  document.title = SITE_TITLE;
  S.open = null; S.pushed = false;
}
function itemFromHash() {
  const m = location.hash.match(/^#\/(\d+)$/);
  if (m) return [...S.items, ...S.hidden].find((x) => !x.virtual && String(x.no) === m[1]) || null;
  // 드라이브 폴더 영상 링크(#/d/파일ID). 나중에 서재에 등록해도 같은 링크로 열려요.
  const g = location.hash.match(/^#\/d\/([\w-]{10,})$/);
  if (g) return S.items.find((x) => x.gd === g[1]) || S.items.find((x) => x.kind === 'drive' && driveId(x.url) === g[1]) || null;
  return null;
}
function syncHash() { const it = itemFromHash(); if (it) showViewer(it); else hideViewer(); }
function openItem(it) {
  if (itemFromHash()?.id === it.id) { showViewer(it); return; }
  S.pushed = true;
  location.hash = hashOf(it);
}
function closeViewer() {
  if (S.pushed) { S.pushed = false; history.back(); return; }
  history.replaceState(null, '', location.pathname + location.search);
  hideViewer();
}
function step(d) {
  const list = navList(), i = list.findIndex((x) => x.id === S.open);
  const nx = list[i + d];
  if (!nx) return;
  history.replaceState(null, '', hashOf(nx));
  showViewer(nx);
}

async function loadComments(itemId) {
  const ul = $('#c-list'); if (!ul) return;
  try {
    const list = await api.listComments(itemId);
    if (S.open !== itemId || !$('#c-list')) return;
    S.counts[itemId] = list.length;
    $('#c-count').textContent = list.length ? list.length : '';
    const tk = tokens();
    $('#c-list').innerHTML = list.length ? list.map((c) => {
      const canDel = S.owner || tk[c.id];
      return `<li class="c-item">
        <div class="c-av" style="--h:${hue(c.name)}">${esc((c.name || '?').trim().slice(0, 1).toUpperCase())}</div>
        <div class="c-main">
          <div class="c-head"><b>${esc(c.name)}</b>${c.is_owner ? '<span class="c-badge">게시자</span>' : ''}<time>${fmtTime(c.created_at)}</time>${canDel ? `<button class="linkbtn" data-cdel="${esc(c.id)}">삭제</button>` : ''}</div>
          <div class="c-body">${linkify(c.body)}</div>
        </div></li>`;
    }).join('') : '<li class="c-empty">첫 댓글을 남겨 보세요.</li>';
  } catch (e) {
    if ($('#c-list')) $('#c-list').innerHTML = `<li class="c-empty">댓글을 불러오지 못했어요: ${esc(niceError(e))}</li>`;
  }
}

async function submitComment(form) {
  const msg = $('#c-msg');
  const name = form.name.value.trim(), body = form.body.value.trim();
  if (form.website.value) return; // 스팸 봇
  if (!name || !body) { msg.textContent = '이름과 내용을 적어 주세요.'; return; }
  if (Date.now() - S.lastComment < 8000) { msg.textContent = '조금 뒤에 다시 등록해 주세요.'; return; }
  const btn = form.querySelector('button[type=submit]');
  btn.disabled = true; msg.textContent = '등록 중…';
  const id = uuid(), token = uuid() + uuid();
  try {
    await api.addComment({ id, item_id: S.open, name, body, token });
    const tk = tokens(); tk[id] = token; setTokens(tk);
    localStorage.setItem('lib-cname', name);
    S.lastComment = Date.now();
    form.body.value = ''; msg.textContent = '';
    await loadComments(S.open);
    renderGrid();
  } catch (e) {
    msg.textContent = niceError(e);
  } finally { btn.disabled = false; }
}

async function deleteComment(id) {
  if (!confirm('이 댓글을 지울까요?')) return;
  try {
    await api.deleteComment(id, tokens()[id], S.owner);
    const tk = tokens(); delete tk[id]; setTokens(tk);
    await loadComments(S.open);
    renderGrid();
  } catch (e) { toast(niceError(e)); }
}

async function copyLink(it) {
  const url = location.origin + location.pathname + hashOf(it);
  try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요'); }
  catch { prompt('이 링크를 복사하세요', url); }
}

const originalOperations = new Set();
const trashedOriginals = new Set();
let driveAdminModule;

async function withOriginalOperation(it, action) {
  const isDrive = it.kind === 'drive';
  const key = isDrive ? driveId(it.url) : it.id;
  const lock = isDrive ? 'drive' : key;
  if (!S.owner || !key || originalOperations.has(lock)) return;
  originalOperations.add(lock);
  try { await action(key); }
  catch (e) { toast(niceError(e)); }
  finally { originalOperations.delete(lock); }
}

async function driveOriginal(it, id) {
  if (api.demo && !DRIVE_ADMIN.clientId) {
    throw new Error('데모에서는 실제 드라이브 파일을 바꾸지 않아요.');
  }
  if (!DRIVE_ADMIN.clientId || !DRIVE_ADMIN.projectNumber || !DRIVE_ADMIN.pickerKey) {
    throw new Error('드라이브 원본 관리를 쓰려면 먼저 Google Cloud 연결 설정을 해 주세요.');
  }
  const address = new URL('./drive-admin.js' + new URL(import.meta.url).search, import.meta.url);
  driveAdminModule ||= await import(address.href);
  if (!S.owner) return null;
  return driveAdminModule.openDriveOriginal(DRIVE_ADMIN, { id, folder: S.driveMeta[id] ? DRIVE_FOLDER : '' });
}

async function renameOriginal(it) {
  await withOriginalOperation(it, async (id) => {
    const original = await driveOriginal(it, id);
    if (!original || !S.owner) return;
    if (!original.file.capabilities?.canRename) throw new Error('이 구글 계정에는 파일 이름 변경 권한이 없어요.');
    const name = prompt('새 드라이브 파일명 (확장자 포함)', original.file.name)?.trim();
    if (!name || name === original.file.name) return;
    await original.rename(name);
    await reload();
    refreshOpen();
    toast('드라이브 원본 파일명을 바꿨어요');
  });
}

async function removeItem(it) {
  await withOriginalOperation(it, async (id) => {
    if (it.kind === 'drive') {
      if (!trashedOriginals.has(id)) {
        const original = await driveOriginal(it, id);
        if (!original || !S.owner) return;
        if (!original.file.trashed && !original.file.capabilities?.canTrash) {
          throw new Error('이 구글 계정에는 파일을 휴지통으로 옮길 권한이 없어요.');
        }
        if (!confirm(`‘${original.file.name}’을(를) 드라이브 휴지통으로 옮길까요?\n서재 게시글과 댓글도 삭제됩니다.`)) return;
        if (!original.file.trashed) await original.trash();
        trashedOriginals.add(id);
      }
    } else {
      const contents = it.file_path ? '올린 원본 파일, 게시글, 댓글' : '게시글과 댓글';
      if (!confirm(`‘${it.title}’의 ${contents}을(를) 삭제할까요?\n삭제한 내용은 되돌릴 수 없어요.`)) return;
    }
    try {
      if (!it.virtual) await api.deleteItem(it);
    } catch (error) {
      if (it.kind !== 'drive') throw error;
      throw new Error('드라이브 원본은 휴지통으로 옮겼어요. 이 화면에서 삭제 버튼을 다시 눌러 게시글 삭제를 마쳐 주세요.');
    }
    trashedOriginals.delete(id);
    closeViewer();
    await reload();
    toast(it.kind === 'drive' ? '드라이브 휴지통으로 옮기고 서재에서 삭제했어요' : '삭제했어요');
  });
}

async function setHidden(it, hidden) {
  await withOriginalOperation(it, async () => {
    if (!S.hiddenOk) throw new Error('Supabase SQL Editor에서 supabase_auto.sql을 먼저 실행해 주세요.');
    if (it.virtual) await api.saveItem({ ...driveRow(it), hidden: true });
    else await api.updateItems([it.id], { hidden });
    closeViewer();
    await reload();
    toast(hidden ? "숨겼어요. 왼쪽 ‘숨긴 자료’에서 다시 보이게 할 수 있어요" : '다시 보이게 했어요');
  });
}

// ───────────────────────── 영상 자르기 (관리자 전용, trim.js) ─────────────────────────
// 처음 누를 때만 trim.js를 불러와요. 드라이브 영상은 드라이브에서 받아 와서 자르고, 결과는 내 PC에 저장해요.
async function openTrim(it = null) {
  let mod;
  try { mod = await import(new URL('./trim.js' + new URL(import.meta.url).search, import.meta.url).href); }
  catch (e) { toast('자르기 도구를 불러오지 못했어요 · ' + niceError(e)); return; }
  let source = null;
  if (it?.kind === 'drive') {
    const d = driveId(it.url);
    if (d) source = { name: `${it.title}.mp4`, size: it.file_size || 0, url: `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(d)}?alt=media&supportsAllDrives=true&key=${encodeURIComponent(DRIVE_KEY)}` };
  } else if (it?.kind === 'video') {
    const u = mediaSrc(it);
    if (u) source = { name: (it.file_path || '').split('/').pop() || `${it.title}.mp4`, size: it.file_size || 0, url: u };
  }
  mod.openTrimmer({ source, onUpload: (f) => openEditor(null, f), toast });
}

// ───────────────────────── 여러 개 골라 게시판으로 옮기기 ─────────────────────────
function startSelect() { stopInline(); S.sel = new Set(); renderGrid(); renderOwner(); renderSelbar(); }
function endSelect() { S.sel = null; renderGrid(); renderOwner(); renderSelbar(); }
function togglePick(id) {
  if (S.sel.has(id)) S.sel.delete(id); else S.sel.add(id);
  const el = document.querySelector(`#grid [data-id="${CSS.escape(id)}"]`);
  el?.classList.toggle('picked', S.sel.has(id));
  renderSelbar();
}
function renderSelbar() {
  const bar = $('#selbar');
  if (!S.sel) { bar.hidden = true; bar.innerHTML = ''; document.body.classList.remove('selecting'); return; }
  document.body.classList.add('selecting');
  const n = S.sel.size, vis = ordered().all.length;
  const keep = $('#sel-board')?.value;
  const def = keep !== undefined ? keep : (S.board && !['none', 'hidden'].includes(S.board) ? S.board : (S.boards[0]?.id || ''));
  bar.hidden = false;
  bar.innerHTML = `
    <div class="sb-l"><b>${n}개 선택</b>
      ${S.days.size ? `<button class="linkbtn" data-sel="day">${esc(daysLabel(true))} 자료 모두 선택 (${ordered().top.length})</button>` : ''}
      <button class="linkbtn" data-sel="all">보이는 자료 모두 선택 (${vis})</button>
      ${n ? '<button class="linkbtn" data-sel="none">선택 해제</button>' : ''}</div>
    <div class="sb-r">
      ${S.boardsMissing ? '<span class="sb-msg">게시판을 쓰려면 supabase_boards.sql을 먼저 실행해 주세요</span>' : `
      <select id="sel-board" aria-label="옮길 게시판"><option value="">미분류</option>${S.boards.map((b) => `<option value="${esc(b.id)}"${b.id === def ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
      <button class="btn primary" data-sel="move"${n ? '' : ' disabled'}>게시판으로 옮기기</button>`}
      <button class="btn" data-sel="done">끝내기</button>
    </div>
    <p class="sb-hint">카드를 누르면 골라져요. 날짜·게시판·검색으로 먼저 거른 뒤 '모두 선택'을 쓰면 빨라요.</p>`;
}
async function moveSelected() {
  const ids = [...S.sel];
  if (!ids.length) return;
  const bid = $('#sel-board').value || null;
  const picked = ids.map(byId).filter(Boolean);
  const real = picked.filter((x) => !x.virtual).map((x) => x.id);
  const virt = picked.filter((x) => x.virtual);
  const btn = $('#selbar [data-sel="move"]'); btn.disabled = true; btn.textContent = '옮기는 중…';
  try {
    await api.updateItems(real, { board_id: bid });
    if (virt.length) await api.insertItems(virt.map((v) => ({ ...driveRow(v), board_id: bid })));
    S.sel = new Set();
    await reload();
    renderSelbar();
    toast(`${picked.length}개를 '${bid ? boardName(bid) : '미분류'}'(으)로 옮겼어요`);
  } catch (e) { toast('옮기지 못했어요: ' + niceError(e)); renderSelbar(); }
}

// ───────────────────────── 등록·수정 ─────────────────────────
function edKind() {
  const ed = S.ed, f = $('#edform');
  if (ed.file) return kindFromFile(ed.file);
  const u = normalizeUrl(f.url.value);
  if (u) return kindFromUrl(u);
  if (ed.item?.file_path && !ed.dropFile) return ed.item.kind;
  return 'note';
}
function edUpdate() {
  const ed = S.ed, f = $('#edform');
  const raw = f.url.value.trim(), u = normalizeUrl(raw);
  const kind = edKind();
  let txt = '', bad = false;
  if (ed.file) {
    bad = ed.file.size > MAX_FILE;
    txt = bad ? `파일이 ${fmtSize(ed.file.size)}라 너무 커요. 50MB까지 올릴 수 있어요. 긴 영상은 유튜브에 '일부 공개'로 올리고 주소를 붙여 넣으세요.`
      : `${KIND[kind].label} 파일 · ${fmtSize(ed.file.size)}${kind === 'video' ? ' · 서재 안에서 바로 재생돼요' : ''}`;
  } else if (raw && !u) { bad = true; txt = '주소 형식을 확인해 주세요. (https://… 로 시작)'; }
  else if (u) {
    txt = {
      youtube: "유튜브 영상 · 서재 안에서 바로 재생돼요 (공개 또는 '일부 공개' 영상)",
      vimeo: 'Vimeo 영상 · 서재 안에서 바로 재생돼요',
      drive: "구글 드라이브 · 서재 안에서 바로 재생돼요 (드라이브 공유를 '링크가 있는 모든 사용자'로 해 주세요)",
      video: '영상 주소 · 서재 안에서 바로 재생돼요',
      image: '사진 주소',
      link: `웹 링크 · ${hostOf(u)}`,
    }[kind];
  } else if (ed.item?.file_path && !ed.dropFile) txt = `현재 파일 유지: ${ed.item.file_name || ''} ${fmtSize(ed.item.file_size)}`;
  else txt = '메모 · 주소나 파일 없이 글만 남겨요';
  const box = $('#ed-kind');
  box.textContent = txt; box.classList.toggle('bad', bad);
  $('#ed-file-name').innerHTML = ed.file ? `${esc(ed.file.name)} <button type="button" class="linkbtn" data-ed="unfile">빼기</button>`
    : (ed.item?.file_path && !ed.dropFile ? `${esc(ed.item.file_name || '현재 파일')} <button type="button" class="linkbtn" data-ed="dropfile">파일 빼기</button>` : '');
  return !bad;
}
function edCover() {
  const ed = S.ed;
  const cur = ed.cover ? URL.createObjectURL(ed.cover) : (!ed.removeCover && ed.item?.cover_path ? pub(ed.item.cover_path) : '');
  $('#ed-cover-prev').innerHTML = cur ? `<img src="${esc(cur)}" alt=""><button type="button" class="linkbtn" data-ed="nocover">표지 빼기</button>` : '';
}
function setEdFile(file) {
  const ed = S.ed, f = $('#edform');
  ed.file = file;
  if (file && !f.title.value.trim()) f.title.value = file.name.replace(/\.[^.]+$/, '').slice(0, 200);
  if (file) f.url.value = '';
  edUpdate();
}

function openEditor(item = null, file = null, preset = null) {
  S.ed = { item, file: null, cover: null, removeCover: false, dropFile: false, busy: false };
  const it = item || preset || {};
  const edBoard = item ? (it.board_id || '') : (S.board && S.board !== 'none' ? S.board : '');
  $('#editor').innerHTML = `
  <form id="edform" class="sheet ed-sheet" novalidate>
    <div class="ed-head"><h2>${item ? `자료 수정 <small>No.${pad(it.no)}</small>` : '자료 추가'}</h2><button type="button" class="xbtn" data-ed="cancel" aria-label="닫기">✕</button></div>
    <label class="fld"><span>유튜브 · 구글 드라이브 · 웹 주소</span>
      <input name="url" type="text" inputmode="url" placeholder="https://youtu.be/…  또는  https://drive.google.com/file/d/…" value="${esc(it.url || '')}"></label>
    <div class="or"><span>또는 파일 올리기</span></div>
    <div class="drop" id="ed-drop">
      <input type="file" id="ed-file" hidden>
      <p>영상 · 사진 · 파일을 여기로 끌어다 놓거나 <button type="button" class="linkbtn" data-ed="pick">파일 선택</button></p>
      <p class="hint">파일 하나 50MB까지 · 긴 영상은 유튜브 '일부 공개' 주소가 좋아요</p>
      <p id="ed-file-name" class="ed-file-name"></p>
    </div>
    <div id="ed-kind" class="ed-kind"></div>
    <label class="fld"><span>제목 *</span><input name="title" maxlength="200" required value="${esc(it.title || '')}"></label>
    <label class="fld"><span>게시글</span><textarea name="body" rows="7" maxlength="20000" placeholder="설명, 기록, 참고 링크를 자유롭게 적어 주세요. 주소는 자동으로 링크가 돼요.">${esc(it.body || '')}</textarea></label>
    <div class="fld3">
      <label class="fld"><span>게시판</span><select name="board"${S.boardsMissing ? ' disabled title="supabase_boards.sql을 실행하면 쓸 수 있어요"' : ''}>
        <option value="">미분류</option>${S.boards.map((b) => `<option value="${esc(b.id)}"${b.id === edBoard ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
      <label class="fld"><span>컬렉션</span><input name="collection" list="coll-list" maxlength="60" value="${esc(it.collection || '')}"></label>
      <label class="fld"><span>날짜</span><input name="item_date" type="date" value="${esc(it.item_date || (item ? '' : today()))}"></label>
    </div>
    <label class="fld"><span>태그 (쉼표로 구분)</span><input name="tags" maxlength="400" placeholder="예: 참고, 배경, 2026" value="${esc((it.tags || []).join(', '))}"></label>
    <div class="fld"><span>표지 이미지 (선택)</span>
      <div class="cover-row"><div id="ed-cover-prev" class="cover-prev"></div><button type="button" class="btn" data-ed="pickcover">이미지 고르기</button><input type="file" id="ed-cover" accept="image/*" hidden></div>
      <p class="hint">비워 두면 유튜브·드라이브는 자동 썸네일, 올린 영상은 장면 하나, 사진은 작은 버전을 자동으로 만들어요.</p>
    </div>
    <div id="ed-msg" class="ed-msg"></div>
    <div class="ed-btns"><button type="button" class="btn" data-ed="cancel">취소</button><button type="submit" class="btn primary">저장</button></div>
  </form>`;
  $('#editor').hidden = false;
  document.body.classList.add('lock');
  const f = $('#edform');
  if (file) setEdFile(file); else edUpdate();
  edCover();
  f.url.addEventListener('input', () => {
    if (f.url.value.trim()) S.ed.file = null;
    edUpdate();
    maybeYoutubeTitle();
  });
  $('#ed-file').addEventListener('change', (e) => { if (e.target.files[0]) setEdFile(e.target.files[0]); });
  $('#ed-cover').addEventListener('change', (e) => { if (e.target.files[0]) { S.ed.cover = e.target.files[0]; S.ed.removeCover = false; edCover(); } });
  f.addEventListener('submit', (e) => { e.preventDefault(); saveEditor(); });
  setTimeout(() => (file ? f.title : f.url).focus(), 30);
}
let ytTitleTimer;
function maybeYoutubeTitle() {
  clearTimeout(ytTitleTimer);
  ytTitleTimer = setTimeout(async () => {
    const f = $('#edform'); if (!f) return;
    const u = normalizeUrl(f.url.value);
    if (!u || f.title.value.trim() || !(ytInfo(u) || vimeoId(u))) return;
    const ep = ytInfo(u) ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(u)}` : `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(u)}`;
    try {
      const r = await fetch(ep); if (!r.ok) return;
      const j = await r.json();
      const f2 = $('#edform');
      if (f2 && !f2.title.value.trim() && j.title) f2.title.value = String(j.title).slice(0, 200);
    } catch { /* 제목 자동 입력은 실패해도 괜찮아요 */ }
  }, 400);
}
function closeEditor() {
  if (S.ed?.busy) return;
  $('#editor').hidden = true; $('#editor').innerHTML = '';
  S.ed = null;
  if ($('#viewer').hidden && $('#login').hidden) document.body.classList.remove('lock');
}

async function saveEditor() {
  const ed = S.ed, f = $('#edform'), msg = $('#ed-msg');
  if (!ed || ed.busy) return;
  if (!edUpdate()) { msg.textContent = '주소나 파일을 확인해 주세요.'; return; }
  const title = f.title.value.trim();
  if (!title) { msg.textContent = '제목을 적어 주세요.'; f.title.focus(); return; }
  const it = ed.item || {};
  const kind = edKind();
  const url = normalizeUrl(f.url.value);
  ed.busy = true;
  const btns = [...f.querySelectorAll('button')]; btns.forEach((b) => (b.disabled = true));
  const uploaded = [], toRemove = [];
  try {
    let { file_path = null, file_name = null, file_type = null, file_size = null, cover_path = null } = it;
    if (ed.file) {
      msg.textContent = `파일 올리는 중… (${fmtSize(ed.file.size)})`;
      const p = await api.upload(ed.file); uploaded.push(p);
      if (file_path) toRemove.push(file_path);
      file_path = p; file_name = ed.file.name; file_type = ed.file.type || null; file_size = ed.file.size;
    } else if (url || ed.dropFile) {
      if (file_path) toRemove.push(file_path);
      file_path = file_name = file_type = file_size = null;
    }
    if (ed.cover) {
      msg.textContent = '표지 올리는 중…';
      const p = await api.upload(ed.cover); uploaded.push(p);
      if (cover_path) toRemove.push(cover_path);
      cover_path = p;
    } else if (ed.removeCover && cover_path) {
      toRemove.push(cover_path); cover_path = null;
    }
    if (ed.file && !ed.cover && (kind === 'video' || (kind === 'image' && !/gif|svg/i.test(ed.file.type)))) {
      msg.textContent = '표지 만드는 중…';
      const blob = await autoCover(ed.file, kind);
      if (blob) {
        const p = await api.upload(new File([blob], 'cover.jpg', { type: 'image/jpeg' })); uploaded.push(p);
        if (cover_path) toRemove.push(cover_path);
        cover_path = p;
      }
    }
    msg.textContent = '저장 중…';
    const row = {
      kind, title,
      url: ed.file ? null : (url || null),
      file_path, file_name, file_type, file_size, cover_path,
      body: f.body.value.replace(/\s+$/, ''),
      collection: f.collection.value.trim(),
      tags: parseTags(f.tags.value),
      item_date: f.item_date.value || null,
      ...(S.boardsMissing ? {} : { board_id: f.board.value || null }),
    };
    const saved = await api.saveItem(row, ed.item?.id);
    api.removeFiles(toRemove.filter((p) => !uploaded.includes(p))).catch(() => { });
    ed.busy = false;
    closeEditor();
    await reload();
    toast(ed.item ? '수정했어요' : '등록했어요');
    const fresh = byId(saved.id);
    if (fresh) { if (ed.item && S.open === fresh.id) showViewer(fresh); else openItem(fresh); }
  } catch (e) {
    api.removeFiles(uploaded).catch(() => { });
    msg.textContent = '저장하지 못했어요: ' + niceError(e);
    ed.busy = false;
    btns.forEach((b) => (b.disabled = false));
  }
}

// ───────────────────────── 로그인 ─────────────────────────
async function openLogin() {
  if (api.demo) {
    await api.signIn();
    S.owner = true; await reload();
    toast('데모 모드: 관리자로 전환했어요');
    return;
  }
  $('#login').innerHTML = `
  <form id="loginform" class="sheet small-sheet">
    <div class="ed-head"><h2>관리자 로그인</h2><button type="button" class="xbtn" data-close aria-label="닫기">✕</button></div>
    <label class="fld"><span>이메일</span><input name="email" type="email" required autocomplete="username"></label>
    <label class="fld"><span>비밀번호</span><input name="password" type="password" required autocomplete="current-password"></label>
    <div class="ed-msg" id="login-msg"></div>
    <div class="ed-btns"><button type="button" class="btn" data-close>취소</button><button class="btn primary" type="submit">로그인</button></div>
  </form>`;
  $('#login').hidden = false;
  document.body.classList.add('lock');
  const f = $('#loginform');
  f.email.focus();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const m = $('#login-msg'); m.textContent = '확인 중…';
    try {
      await api.signIn(f.email.value.trim(), f.password.value);
      if (!(await api.isOwner())) {
        await api.signOut();
        m.textContent = '로그인은 됐지만 관리자 권한이 없어요. supabase.sql 맨 위의 관리자 이메일을 확인해 주세요.';
        return;
      }
      S.owner = true; closeLogin(); await reload(); refreshOpen();
      toast('관리자로 로그인했어요');
    } catch (err) { m.textContent = niceError(err); }
  });
}
function closeLogin() {
  $('#login').hidden = true; $('#login').innerHTML = '';
  if ($('#viewer').hidden && $('#editor').hidden) document.body.classList.remove('lock');
}
async function logout() {
  await api.signOut();
  driveAdminModule?.clearDriveConnection();
  if (byId(S.open)?.hidden) closeViewer();
  S.owner = false; S.sel = null; S.board = S.board === 'hidden' ? '' : S.board; await reload(); renderSelbar(); refreshOpen();
  toast('로그아웃했어요');
}
function refreshOpen() { const it = S.open && byId(S.open); if (it) showViewer(it); }

// ───────────────────────── 기타 UI ─────────────────────────
function toast(m) {
  const t = $('#toast'); t.textContent = m; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2600);
}
function banner(html) { const b = $('#banner'); b.innerHTML = html; b.hidden = false; }

function bindUI() {
  $('#kind-chips').addEventListener('click', (e) => { const b = e.target.closest('[data-kind]'); if (b) { S.kind = b.dataset.kind; render(); } });
  $('#collection').addEventListener('change', (e) => { S.collection = e.target.value; render(); });
  $('#sort').innerHTML = SORTS.map(([v, l]) => `<option value="${v}"${v === S.sort ? ' selected' : ''}>${l}</option>`).join('');
  $('#sort').addEventListener('change', (e) => { S.sort = e.target.value; localStorage.setItem('lib-sort', S.sort); renderGrid(); });
  $('#tag-row').addEventListener('click', (e) => { const b = e.target.closest('[data-tag]'); if (b) { S.tag = S.tag === b.dataset.tag ? '' : b.dataset.tag; render(); } });
  $('#q').addEventListener('input', (e) => { S.q = e.target.value; renderGrid(); });
  $('#size').addEventListener('input', (e) => {
    S.size = S.cardSize = Number(e.target.value);
    localStorage.setItem('lib-card-size', S.cardSize);
    localStorage.setItem('lib-size', S.size);
    renderGrid();
  });
  $('#view-mode').addEventListener('click', (e) => {
    const mode = e.target.closest('[data-view]');
    if (!mode) return;
    const size = mode.dataset.view === 'list' ? 0 : S.cardSize;
    if (size === S.size) return;
    S.size = size;
    localStorage.setItem('lib-card-size', S.cardSize);
    localStorage.setItem('lib-size', S.size);
    renderGrid();
  });
  $('#grid').addEventListener('click', (e) => {
    const c = e.target.closest('[data-id]'); const it = c && byId(c.dataset.id);
    if (!it) return;
    if (S.sel) { togglePick(it.id); return; }
    if (e.target.closest('[data-zoom]')) setZoom(c, c.classList.contains('inplace'));
    else if (e.target.closest('[data-stop]')) stopInline();
    else if (e.target.closest('[data-play]')) playInline(c, it);
    else if (e.target.closest('[data-open]')) openItem(it);
  });
  $('#grid').addEventListener('click', (e) => { const a = e.target.closest('[data-cal]'); if (a) calAction(a.dataset.cal); });
  $('#boards').addEventListener('click', (e) => {
    const t = e.target;
    const b = t.closest('[data-board]');
    if (b) { S.board = b.dataset.board; render(); if (innerWidth <= 1000) $('#grid').scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    if (t.closest('[data-badd]')) { boardAdd(); return; }
    const up = t.closest('[data-bup]'); if (up) { boardUp(up.dataset.bup); return; }
    const ed = t.closest('[data-bedit]'); if (ed) { boardEdit(ed.dataset.bedit); return; }
    const del = t.closest('[data-bdel]'); if (del) boardDel(del.dataset.bdel);
  });
  $('#cal').addEventListener('click', (e) => {
    const a = e.target.closest('[data-cal]'); if (a) { calAction(a.dataset.cal); return; }
  });
  $('#cal').addEventListener('change', (e) => {
    if (e.target.id === 'cal-y') S.calY = +e.target.value;
    else if (e.target.id === 'cal-m') S.calM = +e.target.value;
    else return;
    renderCal();
  });
  wireCalendarPick();
  wireCalendarResize();
  const calToggle = $('#cal-toggle');
  const calSide = $('#cal-side');
  const desktop = matchMedia('(min-width: 1001px)');
  let calendarChoice = null;
  const showCalendar = (open) => {
    calSide.hidden = !open;
    $('#layout').classList.toggle('cal-open', open);
    calToggle.setAttribute('aria-expanded', String(open));
  };
  showCalendar(desktop.matches);
  desktop.addEventListener('change', () => showCalendar(calendarChoice ?? desktop.matches));
  calToggle.addEventListener('click', () => showCalendar(calendarChoice = calSide.hidden));
  $('#cal').addEventListener('click', (e) => {
    if (!e.target.closest('[data-cal-close]')) return;
    showCalendar(calendarChoice = false);
    calToggle.focus();
  });
  $('#btn-add').addEventListener('click', () => openEditor());
  $('#btn-trim').addEventListener('click', () => openTrim());
  $('#btn-select').addEventListener('click', () => (S.sel ? endSelect() : startSelect()));
  $('#selbar').addEventListener('click', (e) => {
    const a = e.target.closest('[data-sel]')?.dataset.sel; if (!a) return;
    if (a === 'all' || a === 'day') { const o = ordered(); for (const it of (a === 'day' ? o.top : o.all)) S.sel.add(it.id); renderGrid(); renderSelbar(); }
    else if (a === 'none') { S.sel.clear(); renderGrid(); renderSelbar(); }
    else if (a === 'move') moveSelected();
    else if (a === 'done') endSelect();
  });
  $('#btn-login').addEventListener('click', () => (S.owner ? logout() : openLogin()));

  $('#viewer').addEventListener('click', (e) => {
    if (e.target.id === 'viewer') { closeViewer(); return; }
    const it = byId(S.open);
    const a = e.target.closest('[data-act]');
    if (a) {
      const act = a.dataset.act;
      if (act === 'close') closeViewer();
      else if (act === 'prev') step(-1);
      else if (act === 'next') step(1);
      else if (act === 'copy' && it) copyLink(it);
      else if (act === 'edit' && it && !it.virtual) openEditor(it);
      else if (act === 'trim' && it && S.owner) { closeViewer(); openTrim(it); }
      else if (act === 'register' && it?.virtual) openEditor(null, null, { url: it.url, title: it.title, item_date: it.item_date });
      else if (act === 'hide' && it && !it.hidden) setHidden(it, true);
      else if (act === 'unhide' && it?.hidden) setHidden(it, false);
      else if (act === 'drive-rename' && it?.kind === 'drive') renameOriginal(it);
      else if (act === 'delete' && it) removeItem(it);
      return;
    }
    const t = e.target.closest('[data-tag]');
    if (t) { S.tag = t.dataset.tag; S.kind = 'all'; S.collection = ''; closeViewer(); render(); return; }
    const c = e.target.closest('[data-coll]');
    if (c) { S.collection = c.dataset.coll; S.kind = 'all'; S.tag = ''; closeViewer(); render(); return; }
    const bd = e.target.closest('[data-board]');
    if (bd) { S.board = bd.dataset.board; S.days = new Set(); closeViewer(); render(); return; }
    const d = e.target.closest('[data-cdel]');
    if (d) deleteComment(d.dataset.cdel);
  });
  $('#viewer').addEventListener('submit', (e) => { if (e.target.id === 'c-form') { e.preventDefault(); submitComment(e.target); } });

  $('#editor').addEventListener('click', (e) => {
    if (e.target.id === 'editor') { closeEditor(); return; }
    const b = e.target.closest('[data-ed]'); if (!b || !S.ed) return;
    const a = b.dataset.ed;
    if (a === 'cancel') closeEditor();
    else if (a === 'pick') $('#ed-file').click();
    else if (a === 'pickcover') $('#ed-cover').click();
    else if (a === 'unfile') { S.ed.file = null; $('#ed-file').value = ''; edUpdate(); }
    else if (a === 'dropfile') { S.ed.dropFile = true; edUpdate(); }
    else if (a === 'nocover') { S.ed.cover = null; S.ed.removeCover = true; $('#ed-cover').value = ''; edCover(); }
  });
  $('#login').addEventListener('click', (e) => { if (e.target.id === 'login' || e.target.closest('[data-close]')) closeLogin(); });

  document.addEventListener('keydown', (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
    if (e.key === 'Escape' && S.sel && $('#editor').hidden && $('#viewer').hidden) { endSelect(); return; }
    if (e.key === 'Escape') {
      if (!$('#editor').hidden) closeEditor();
      else if (!$('#login').hidden) closeLogin();
      else if (!$('#viewer').hidden) closeViewer();
      return;
    }
    if (!$('#viewer').hidden && $('#editor').hidden && !typing) {
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    }
  });
  window.addEventListener('hashchange', syncHash);

  // 썸네일을 못 불러오면 대체 그림으로 바꿔요.
  document.addEventListener('error', (e) => {
    const el = e.target;
    if (el?.tagName === 'IMG' && el.hasAttribute('data-fb')) {
      const card = el.closest('[data-id]'); const it = card && byId(card.dataset.id);
      const ph = document.createElement('div'); ph.innerHTML = it ? phHTML(it) : '';
      el.replaceWith(ph.firstElementChild || document.createElement('span'));
    }
  }, true);

  // 관리자는 파일을 화면 아무 데나 끌어다 놓아 올릴 수 있어요.
  let depth = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  window.addEventListener('dragenter', (e) => { if (!S.owner || !hasFiles(e)) return; depth++; if ($('#editor').hidden) $('#dropzone').hidden = false; });
  window.addEventListener('dragleave', (e) => { if (!S.owner || !hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) $('#dropzone').hidden = true; });
  window.addEventListener('dragover', (e) => { if (S.owner && hasFiles(e)) e.preventDefault(); });
  window.addEventListener('drop', (e) => {
    if (!S.owner || !hasFiles(e)) return;
    e.preventDefault(); depth = 0; $('#dropzone').hidden = true;
    const file = e.dataTransfer.files[0]; if (!file) return;
    if (S.ed) { if (e.target.closest?.('.cover-row')) { S.ed.cover = file; edCover(); } else setEdFile(file); }
    else openEditor(null, file);
  });
}

// ───────────────────────── 시작 ─────────────────────────
async function init() {
  document.title = SITE_TITLE;
  $('#site-title').textContent = SITE_TITLE;
  bindUI();
  try {
    api = DEMO ? demoBackend() : await supabaseBackend();
  } catch (e) {
    $('#status').textContent = 'Supabase에 연결하지 못했어요: ' + niceError(e);
    return;
  }
  if (api.demo) banner('<b>데모 모드</b> · config.js에 Supabase 정보를 넣기 전까지는 이 브라우저에만 임시로 저장돼요. 아래 <b>관리자</b>를 누르면 편집 화면을 미리 볼 수 있어요.');
  try { S.owner = (await api.user()) ? await api.isOwner() : false; } catch { S.owner = false; }
  $('#status').textContent = '불러오는 중…';
  await reload();
  syncHash();
}
init();
