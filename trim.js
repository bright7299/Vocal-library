// ───────────────────────── 영상 자르기 (관리자 전용) ─────────────────────────
// 브라우저 안에서 ffmpeg.wasm으로 자르기 때문에 서버가 필요 없어요. 영상은 내 PC 밖으로 나가지 않아요.
// 편집 도구(약 30MB)는 처음 열 때 한 번 받아요(jsDelivr CDN).
// - 빠르게 자르기: 다시 인코딩하지 않아 빠르지만, 자르는 지점이 가까운 키프레임에 맞춰져 1~2초 어긋날 수 있어요.
// - 정확하게 자르기: H.264(MP4)로 다시 인코딩해요. 느리지만 정확하고, 어느 브라우저에서나 재생돼요.
const FF_VER = '0.12.15';
const CORE_VER = '0.12.10';
const FF_BASE = `https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@${FF_VER}/dist/esm`;
const CORE_BASE = `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${CORE_VER}/dist/esm`;
const UPLOAD_MAX = 50 * 1024 * 1024;

let ff = null; // 불러온 ffmpeg (한 번만)
let ffLoading = null;
let workerTasks = Promise.resolve();
let logs = [];
let T = null; // 지금 열린 자르기 창 상태

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtSize = (n) => (n >= 1e9 ? (n / 1e9).toFixed(2) + 'GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1e3)) + 'KB');
const EDGES = [['left', '왼쪽'], ['right', '오른쪽'], ['top', '위'], ['bottom', '아래']];
const MAX_CROP = 90;

function queueWorker(action) {
  const next = workerTasks.then(action);
  workerTasks = next.catch(() => {});
  return next;
}

export function cropFilter({ left, right, top, bottom }) {
  if (!(left || right || top || bottom)) return '';
  const even = (axis, percent) => `floor(${axis}*${percent}/200)*2`;
  const offset = (axis, percent) => percent ? even(axis, percent) : 0;
  const size = (axis, percent) => `max(2\\,${even(axis, percent)})`;
  return `crop=${size('iw', 100 - left - right)}:${size('ih', 100 - top - bottom)}:${offset('iw', left)}:${offset('ih', top)}`;
}
export function fmtT(t) {
  if (!isFinite(t) || t < 0) t = 0;
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t - h * 3600 - m * 60;
  const ss = s.toFixed(1).padStart(4, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
// '1:23.4', '83.4', '1:02:03' → 초
export function parseT(v) {
  const s = String(v ?? '').trim().replace(/,/g, '.');
  if (!s) return NaN;
  if (!/^\d+(:\d+){0,2}(\.\d+)?$/.test(s) && !/^\d*\.\d+$/.test(s)) return NaN;
  return s.split(':').reduce((a, p) => a * 60 + Number(p), 0);
}
// 남길 구간 [s,e]에서 빼낼 구간들을 뺀 나머지 구간들
export function keepSegments(s, e, cuts) {
  let segs = [[s, e]];
  for (const [a, b] of [...cuts].sort((x, y) => x[0] - y[0])) {
    segs = segs.flatMap(([x, y]) => (b <= x || a >= y ? [[x, y]] : [[x, Math.max(x, a)], [Math.min(y, b), y]]));
  }
  return segs.filter(([x, y]) => y - x >= 0.05);
}

async function fetchBlob(url, type, onProg, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`받기 실패 (${r.status})`);
  const total = Number(r.headers.get('content-length')) || 0;
  if (!r.body || !onProg) {
    const blob = await r.blob();
    return blob.type === type ? blob : blob.slice(0, blob.size, type);
  }
  const reader = r.body.getReader(); const parts = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onProg(got, total); }
  return new Blob(parts, { type });
}
async function loadFF(onProg) {
  if (ff) return ff;
  if (ffLoading) return ffLoading;
  ffLoading = (async () => {
    const [library, core, wasm] = await Promise.all([
      import(`${FF_BASE}/index.js`),
      fetchBlob(`${CORE_BASE}/ffmpeg-core.js`, 'text/javascript'),
      fetchBlob(`${CORE_BASE}/ffmpeg-core.wasm`, 'application/wasm', onProg),
    ]);
    // 작업용 워커는 같은 출처여야 해서, CDN 워커를 불러오는 작은 워커를 만들어요.
    const workerURL = URL.createObjectURL(new Blob([`import '${FF_BASE}/worker.js';`], { type: 'text/javascript' }));
    const coreURL = URL.createObjectURL(core);
    const wasmURL = URL.createObjectURL(wasm);
    const f = new library.FFmpeg();
    f.on('log', ({ message }) => { logs.push(message); if (logs.length > 400) logs.splice(0, 200); });
    f.on('progress', ({ progress }) => T?.onProgress?.(progress));
    try { await f.load({ coreURL, wasmURL, classWorkerURL: workerURL }); }
    catch (error) { f.terminate(); throw error; }
    finally { [workerURL, coreURL, wasmURL].forEach((url) => URL.revokeObjectURL(url)); }
    ff = f;
    return f;
  })();
  try { return await ffLoading; } finally { ffLoading = null; }
}
function resetFF() { try { ff?.terminate(); } catch { /* */ } ff = null; }

const $t = (sel) => document.querySelector('#trimmer ' + sel);

// opts: { file?: File, source?: { name, url, size }, onUpload?: (file) => void, toast?: (msg) => void }
export function openTrimmer(opts = {}) {
  let box = document.getElementById('trimmer');
  if (!box) { box = document.createElement('div'); box.id = 'trimmer'; box.className = 'overlay'; document.body.appendChild(box); }
  if (T) return;
  const state = T = { opts, file: null, dur: 0, playable: false, cuts: [], busy: false, out: null, frameTimer: 0, frameSeq: 0, url: '' };
  box.innerHTML = `
  <div class="sheet ed-sheet tr-sheet" role="dialog" aria-modal="true" aria-label="영상 자르기">
    <div class="ed-head"><h2>영상 자르기</h2><button type="button" class="xbtn" data-tr="close" aria-label="닫기">✕</button></div>
    <div class="tr-src">
      <button type="button" class="btn" data-tr="pick">내 PC에서 영상 고르기</button>
      <input type="file" id="tr-file" accept="video/*,.mov,.mkv" hidden>
      <span id="tr-info" class="tr-info">영상을 고르면 여기에 길이와 크기가 나와요.</span>
    </div>
    <div id="tr-stage" class="tr-stage" hidden>
      <div id="tr-preview" class="tr-preview">
        <video id="tr-video" controls playsinline preload="metadata"></video>
        <img id="tr-frame" alt="선택한 시간의 장면" hidden>
        <div id="tr-mask" class="tr-mask" hidden aria-hidden="true"></div>
      </div>
      <div id="tr-scrub" class="tr-scrub" hidden>
        <p class="hint">이 브라우저에서 바로 재생이 안 되는 영상이에요. 아래 막대나 시간 칸을 바꾸면 그 시간의 장면을 보여 줘요.</p>
        <input id="tr-pos" type="range" min="0" step="0.1" value="0" aria-label="장면 위치">
        <span id="tr-pos-t" class="tr-postime">0:00.0</span>
      </div>
    </div>
    <div id="tr-form" class="tr-form" hidden>
      <div class="tr-row"><b>남길 구간</b>
        <label>시작 <input id="tr-s" class="tr-time" inputmode="decimal" value="0:00.0"></label><button type="button" class="btn sm" data-tr="here" data-k="s">현재 위치</button>
        <label>끝 <input id="tr-e" class="tr-time" inputmode="decimal"></label><button type="button" class="btn sm" data-tr="here" data-k="e">현재 위치</button>
      </div>
      <div class="tr-row tr-cuts-h"><b>중간에서 빼낼 구간</b><button type="button" class="btn sm" data-tr="addcut">+ 구간 추가</button></div>
      <div id="tr-cuts" class="tr-cuts"></div>
      <p class="hint">시간은 <code>1:23.4</code>(1분 23.4초)나 <code>83.4</code>처럼 적어요. '현재 위치'는 위 영상(또는 막대)의 지금 시간이에요.</p>
      <fieldset class="tr-crop">
        <legend>화면 자르기</legend>
        <div class="tr-crop-fields">${EDGES.map(([edge, label]) => `<label>${label}<input type="range" min="0" max="${MAX_CROP}" value="0" data-crop="${edge}" aria-label="${label} 자를 비율"><output>0%</output></label>`).join('')}</div>
        <button type="button" class="btn sm" data-tr="crop-reset" disabled>화면 자르기 초기화</button>
      </fieldset>
      <label class="tr-check"><input type="checkbox" id="tr-exact"> 정확하게 자르기 <span class="hint">(다시 인코딩 · 느림 · 결과는 MP4라 어느 브라우저에서나 재생)</span></label>
      <div id="tr-sum" class="tr-sum"></div>
      <div class="ed-btns"><button type="button" class="btn" data-tr="stop" hidden>멈추기</button><button type="button" class="btn primary" data-tr="run">자르기</button></div>
    </div>
    <div id="tr-prog" class="tr-prog" hidden><div class="tr-bar"><i id="tr-bar"></i></div><span id="tr-msg"></span></div>
    <div id="tr-out" class="tr-out" hidden></div>
    <p class="hint">원본 파일은 바뀌지 않아요. 잘린 영상을 저장해서 드라이브 폴더에 올리면 사이트에 나타나요.</p>
  </div>`;
  box.hidden = false;
  document.body.classList.add('lock');
  if (!box.dataset.wired) { box.dataset.wired = '1'; wire(box); }
  if (typeof ResizeObserver !== 'undefined') {
    state.previewObserver = new ResizeObserver(updateCropPreview);
    state.previewObserver.observe($t('#tr-preview'));
  }
  if (opts.file) setFile(opts.file);
  else if (opts.source) loadSource(opts.source);
  loadFF().catch(() => {}); // 영상을 불러오는 동안 편집 도구도 미리 받아요.
}

function closeTrimmer() {
  if (!T) return;
  if (T.busy && !confirm('자르는 중이에요. 멈추고 닫을까요?')) return;
  if (T.busy) resetFF();
  T.sourceDownload?.abort();
  T.previewObserver?.disconnect();
  clearTimeout(T.frameTimer);
  if (T.frameURL) URL.revokeObjectURL(T.frameURL);
  if (T.url) URL.revokeObjectURL(T.url);
  if (T.out?.url) URL.revokeObjectURL(T.out.url);
  const v = $t('#tr-video'); if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
  const box = document.getElementById('trimmer'); box.hidden = true; box.innerHTML = '';
  T = null;
  if (['#viewer', '#editor', '#login'].every((s) => document.querySelector(s)?.hidden !== false)) document.body.classList.remove('lock');
}

function msg(text, bad = false) {
  const p = $t('#tr-prog'); if (!p) return;
  p.hidden = !text; $t('#tr-msg').textContent = text || ''; p.classList.toggle('bad', !!bad);
  if (!T?.busy) $t('#tr-bar').style.width = '0';
}
function bar(frac) { const b = $t('#tr-bar'); if (b) b.style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%'; }

async function loadSource(src) {
  const state = T;
  const download = new AbortController();
  state.sourceDownload = download;
  $t('#tr-info').textContent = `${src.name} 받는 중…`;
  try {
    const blob = await fetchBlob(src.url, 'video/mp4', (got, total) => {
      if (T !== state || download.signal.aborted) return;
      const t = total || src.size || 0;
      $t('#tr-info').textContent = `${src.name} 받는 중… ${t ? Math.round((got / t) * 100) + '%' : ''} (${fmtSize(got)}${t ? ' / ' + fmtSize(t) : ''})`;
    }, download.signal);
    if (T !== state || download.signal.aborted) return;
    state.sourceDownload = null;
    setFile(new File([blob], src.name, { type: blob.type }));
  } catch (e) {
    if (T !== state || download.signal.aborted) return;
    state.sourceDownload = null;
    $t('#tr-info').textContent = `영상을 받지 못했어요 (${e?.message || e}). 드라이브에서 영상을 내 PC에 내려받은 뒤 '내 PC에서 영상 고르기'로 열어 주세요.`;
  }
}

function setFile(file) {
  const state = T;
  state.sourceDownload?.abort();
  state.sourceDownload = null;
  clearTimeout(state.frameTimer);
  state.frameSeq++;
  if (state.frameURL) URL.revokeObjectURL(state.frameURL);
  state.frameURL = '';
  state.codec = '';
  state.probeFile = null;
  state.probed = false;
  if (T.out?.url) URL.revokeObjectURL(T.out.url);
  if (T.url) URL.revokeObjectURL(T.url);
  T.file = file; T.dur = 0; T.cuts = []; T.out = null; T.playable = false;
  T.url = URL.createObjectURL(file);
  $t('#tr-info').textContent = `${file.name} · ${fmtSize(file.size)} · 길이 확인 중…`;
  $t('#tr-out').hidden = true; $t('#tr-out').innerHTML = '';
  $t('#tr-stage').hidden = false; $t('#tr-form').hidden = true;
  const img = $t('#tr-frame');
  img.hidden = true; img.removeAttribute('src');
  img.onload = updateCropPreview;
  resetCrop();
  const v = $t('#tr-video'); v.hidden = false; $t('#tr-scrub').hidden = true;
  v.onloadedmetadata = () => {
    if (T !== state || state.file !== file) return;
    if (!v.videoWidth || !Number.isFinite(v.duration) || v.duration <= 0) { noPlay(); return; }
    state.playable = true;
    setDur(v.duration);
    updateCropPreview();
  };
  v.onerror = () => { if (T === state && state.file === file) noPlay(); };
  v.src = T.url;
}
async function noPlay() {
  const state = T;
  const file = state?.file;
  if (!file || state.probeFile === file) return;
  state.playable = false;
  state.probeFile = file;
  const v = $t('#tr-video'); v.pause(); v.hidden = true;
  $t('#tr-scrub').hidden = false;
  try {
    msg('장면 미리보기를 준비하는 중…');
    await loadFF();
    await queueWorker(async () => {
      if (T === state && state.file === file && !state.busy) await probe();
    });
    if (T !== state || state.file !== file || state.busy) return;
    msg('');
    if (state.dur) showFrame(0);
  } catch (error) {
    if (T === state && state.file === file && !state.busy) msg('영상 정보를 읽지 못했어요: ' + (error?.message || error), true);
  }
}

// ffmpeg로 길이와 형식을 읽어요.
async function probe() {
  const state = T, file = state.file;
  if (state.probed) return;
  await mountInput(state, file);
  if (T !== state || state.file !== file) return;
  logs = [];
  await ff.exec(['-hide_banner', '-i', state.inPath]);
  if (T !== state || state.file !== file) return;
  const all = logs.join('\n');
  const m = all.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  state.codec = (all.match(/Video:\s*([a-z0-9_]+)/i) || [])[1] || '';
  state.probed = true;
  if (m) setDur(+m[1] * 3600 + +m[2] * 60 + +m[3]);
  else if (!state.dur) throw new Error('영상 길이를 읽지 못했어요.');
}
async function mountInput(state, file) {
  if (state.mounted === file) return;
  try { await ff.unmount('/in'); } catch { /* 처음엔 없음 */ }
  try { await ff.createDir('/in'); } catch { /* 이미 있음 */ }
  const ext = (file.name.match(/\.([a-z0-9]{2,4})$/i) || [, 'mp4'])[1].toLowerCase();
  // 원본을 메모리로 복사하지 않고 그대로 읽어요(큰 파일도 열 수 있게).
  const f = new File([file], 'input.' + ext, { type: file.type });
  await ff.mount('WORKERFS', { files: [f] }, '/in');
  state.inPath = '/in/input.' + ext; state.ext = ext; state.mounted = file;
}

function setDur(d) {
  if (T.dur) return;
  T.dur = d;
  $t('#tr-info').textContent = `${T.file.name} · ${fmtSize(T.file.size)} · 길이 ${fmtT(d)}${T.codec ? ' · ' + T.codec.toUpperCase() : ''}`;
  $t('#tr-form').hidden = false;
  $t('#tr-e').value = fmtT(d);
  const pos = $t('#tr-pos'); pos.max = String(d);
  renderCuts(); summary();
}

function curPos() { return T.playable ? $t('#tr-video').currentTime : Number($t('#tr-pos').value) || 0; }

function cropValues() {
  return Object.fromEntries(EDGES.map(([edge]) => [edge, Number($t(`[data-crop="${edge}"]`).value)]));
}

function resetCrop() {
  for (const [edge] of EDGES) $t(`[data-crop="${edge}"]`).value = 0;
  updateCropPreview();
}

function updateCropPreview() {
  if (!T) return;
  const crop = cropValues();
  for (const [edge, opposite] of [['left', 'right'], ['right', 'left'], ['top', 'bottom'], ['bottom', 'top']]) {
    const input = $t(`[data-crop="${edge}"]`);
    input.max = MAX_CROP - crop[opposite];
    const output = input.nextElementSibling;
    output.value = `${input.value}%`;
    input.setAttribute('aria-valuetext', output.value);
  }
  const active = EDGES.some(([edge]) => crop[edge]);
  $t('[data-tr="crop-reset"]').disabled = !active;
  const media = $t(T.playable ? '#tr-video' : '#tr-frame');
  const width = media.videoWidth || media.naturalWidth;
  const height = media.videoHeight || media.naturalHeight;
  const mask = $t('#tr-mask');
  mask.hidden = !active || !width || !height || media.hidden;
  if (mask.hidden) return;
  const scale = Math.min(media.clientWidth / width, media.clientHeight / height);
  const w = width * scale, h = height * scale;
  const area = $t('#tr-preview').getBoundingClientRect();
  const bounds = media.getBoundingClientRect();
  const x = bounds.left - area.left + (bounds.width - w) / 2;
  const y = bounds.top - area.top + (bounds.height - h) / 2;
  mask.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
  mask.style.setProperty('--crop-left', `${crop.left}%`);
  mask.style.setProperty('--crop-right', `${crop.right}%`);
  mask.style.setProperty('--crop-top', `${crop.top}%`);
  mask.style.setProperty('--crop-bottom', `${crop.bottom}%`);
}

function showFrame(t) {
  if (!T || T.playable) return;
  $t('#tr-pos').value = String(t); $t('#tr-pos-t').textContent = fmtT(t);
  const state = T, file = state.file, seq = ++state.frameSeq;
  const current = () => T === state && state.frameSeq === seq && !state.playable && !state.busy;
  clearTimeout(state.frameTimer);
  state.frameTimer = setTimeout(() => queueWorker(async () => {
    if (!ff || !file || !current()) return;
    try {
      await mountInput(state, file);
      if (!current()) return;
      const result = await ff.exec(['-hide_banner', '-loglevel', 'error', '-ss', String(t), '-i', state.inPath, '-frames:v', '1', '-vf', 'scale=min(480\\,iw):-2', '-q:v', '5', '-y', '/frame.jpg']);
      if (result || !current()) return;
      const data = await ff.readFile('/frame.jpg');
      if (!current()) return;
      const img = $t('#tr-frame');
      if (state.frameURL) URL.revokeObjectURL(state.frameURL);
      state.frameURL = URL.createObjectURL(new Blob([data], { type: 'image/jpeg' }));
      img.hidden = false;
      img.src = state.frameURL;
    } catch { /* 장면을 못 뽑아도 자르기는 돼요 */ }
  }), 250);
}

function renderCuts() {
  $t('#tr-cuts').innerHTML = T.cuts.map((c, i) => `
    <div class="tr-row tr-cut" data-i="${i}">
      <label>부터 <input class="tr-time" data-c="a" value="${esc(c.a)}"></label><button type="button" class="btn sm" data-tr="here" data-k="a">현재 위치</button>
      <label>까지 <input class="tr-time" data-c="b" value="${esc(c.b)}"></label><button type="button" class="btn sm" data-tr="here" data-k="b">현재 위치</button>
      <button type="button" class="xbtn sm" data-tr="delcut" aria-label="이 구간 지우기">✕</button>
    </div>`).join('') || '<p class="hint">앞뒤만 자를 때는 비워 두세요.</p>';
}

// 입력한 시간을 검사하고 남길 구간들을 계산해요.
function plan() {
  const s = parseT($t('#tr-s').value), e = parseT($t('#tr-e').value);
  if (!isFinite(s) || !isFinite(e)) return { err: '시작·끝 시간을 1:23.4 처럼 적어 주세요.' };
  if (s >= e) return { err: '끝 시간이 시작 시간보다 뒤여야 해요.' };
  if (e > T.dur + 0.05) return { err: `끝 시간이 영상 길이(${fmtT(T.dur)})보다 길어요.` };
  const cuts = [];
  for (const c of T.cuts) {
    const a = parseT(c.a), b = parseT(c.b);
    if (!String(c.a).trim() && !String(c.b).trim()) continue;
    if (!isFinite(a) || !isFinite(b)) return { err: '빼낼 구간의 시간을 1:23.4 처럼 적어 주세요.' };
    if (a >= b) return { err: '빼낼 구간은 \'까지\'가 \'부터\'보다 뒤여야 해요.' };
    cuts.push([a, b]);
  }
  const segs = keepSegments(s, Math.min(e, T.dur), cuts);
  if (!segs.length) return { err: '남는 부분이 없어요.' };
  return { segs, total: segs.reduce((n, [a, b]) => n + (b - a), 0) };
}
function summary() {
  const p = plan(); const el = $t('#tr-sum');
  el.classList.toggle('bad', !!p.err);
  el.textContent = p.err || `결과 길이 ${fmtT(p.total)} (원래 ${fmtT(T.dur)}) · 이어 붙일 부분 ${p.segs.length}개${cropFilter(cropValues()) ? ' · 화면 자르기는 영상 재인코딩' : ''}`;
  $t('[data-tr="run"]').disabled = !!p.err || T.busy;
  return p;
}

async function run() {
  const p = summary(); if (p.err || T.busy) return;
  const crop = cropFilter(cropValues());
  const exact = $t('#tr-exact').checked || !!crop;
  const state = T, fileInput = state.file;
  if (state.out?.url) URL.revokeObjectURL(state.out.url);
  state.busy = true; state.cancelled = false; state.out = null;
  $t('[data-tr="run"]').disabled = true; $t('[data-tr="stop"]').hidden = false;
  $t('#tr-out').hidden = true;
  const total = p.total; let done = 0; let cur = 0;
  state.onProgress = (f) => bar((done + Math.max(0, Math.min(1, f)) * cur) / total);
  const t0 = Date.now();
  try {
    msg('편집 도구 준비 중…');
    const worker = await loadFF();
    await queueWorker(async () => {
      if (T !== state || state.cancelled) return;
      await mountInput(state, fileInput);
      const outExt = exact ? 'mp4' : (['webm', 'mkv'].includes(state.ext) ? state.ext : 'mp4');
      if (!exact && outExt === 'mp4') await probe();
      const parts = [];
      const files = new Set();
      try {
        for (let i = 0; i < p.segs.length; i++) {
          if (T !== state || state.cancelled) return;
          const [a, b] = p.segs[i]; cur = b - a;
          msg(`${exact ? '정확하게 ' : ''}자르는 중… ${i + 1}/${p.segs.length} (${fmtT(a)} ~ ${fmtT(b)})`);
          const name = `/part${i}.${outExt}`;
          const args = ['-hide_banner', '-ss', a.toFixed(3), '-i', state.inPath, '-t', (b - a).toFixed(3), '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn'];
          if (crop) args.push('-vf', crop);
          if (exact) args.push('-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '22', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k');
          else args.push('-c', 'copy', '-avoid_negative_ts', 'make_zero');
          if (outExt === 'mp4' && !exact && /hevc|h265/i.test(state.codec || '')) args.push('-tag:v', 'hvc1');
          args.push('-y', name);
          files.add(name);
          logs = [];
          const code = await worker.exec(args);
          if (code !== 0) throw new Error('자르기 실패 · ' + (logs.slice(-3).join(' ') || code));
          parts.push(name); done += cur;
        }
        let outName = parts[0];
        if (parts.length > 1) {
          msg('이어 붙이는 중…');
          files.add('/list.txt');
          await worker.writeFile('/list.txt', parts.map((n) => `file '${n}'`).join('\n'));
          outName = `/out.${outExt}`;
          files.add(outName);
          logs = [];
          const code = await worker.exec(['-hide_banner', '-f', 'concat', '-safe', '0', '-i', '/list.txt', '-c', 'copy', '-y', outName]);
          if (code !== 0) throw new Error('이어 붙이기 실패 · ' + logs.slice(-3).join(' '));
        }
        const data = await worker.readFile(outName);
        if (T !== state || state.cancelled) return;
        const base = fileInput.name.replace(/\.[^.]+$/, '');
        const mime = outExt === 'webm' ? 'video/webm' : outExt === 'mkv' ? 'video/x-matroska' : 'video/mp4';
        const file = new File([data], `${base}_자름.${outExt}`, { type: mime });
        state.out = { file, url: URL.createObjectURL(file) };
        bar(1);
        msg(`끝났어요 · ${fmtSize(file.size)} · ${Math.round((Date.now() - t0) / 1000)}초 걸림`);
        showOut();
      } finally {
        for (const name of files) { try { await worker.deleteFile(name); } catch { /* 작업을 중단했으면 워커와 함께 정리돼요 */ } }
      }
    });
  } catch (e) {
    if (T !== state) return;
    const m = String(e?.message || e);
    if (/terminate|called FFmpeg.terminate/i.test(m)) msg('멈췄어요.');
    else msg(`자르지 못했어요: ${m}${fileInput.size > 1.5e9 ? ' (파일이 커서 브라우저 메모리가 모자랐을 수 있어요)' : ''}`, true);
  } finally {
    if (T === state) {
      if (state.cancelled) msg('멈췄어요.');
      state.busy = false;
      state.onProgress = null;
      $t('[data-tr="stop"]').hidden = true;
      summary();
    }
  }
}

function showOut() {
  const o = T.out; const el = $t('#tr-out');
  const canUp = T.opts.onUpload && o.file.size <= UPLOAD_MAX;
  el.innerHTML = `
    <video src="${o.url}" controls playsinline preload="metadata"></video>
    <div class="tr-row">
      <a class="btn primary" href="${o.url}" download="${esc(o.file.name)}">내 PC에 저장 (${esc(fmtSize(o.file.size))})</a>
      ${canUp ? '<button type="button" class="btn" data-tr="upload">서재에 새 자료로 올리기</button>' : ''}
    </div>
    <p class="hint">${esc(o.file.name)}${o.file.size > UPLOAD_MAX ? ' · 50MB가 넘어서 서재에 직접 올릴 수는 없어요. 드라이브 폴더에 올려 주세요.' : ''}</p>`;
  el.hidden = false;
  el.querySelector('video').onerror = () => { el.querySelector('video').hidden = true; };
}

function wire(box) {
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tr]'); if (!b || !T) return;
    const act = b.dataset.tr;
    if (act === 'close') closeTrimmer();
    else if (act === 'pick') $t('#tr-file').click();
    else if (act === 'addcut') {
      const t = curPos();
      T.cuts.push({ a: fmtT(t), b: fmtT(Math.min(T.dur, t + 5)) });
      renderCuts(); summary();
    } else if (act === 'delcut') { T.cuts.splice(Number(b.closest('.tr-cut').dataset.i), 1); renderCuts(); summary(); }
    else if (act === 'here') {
      const t = fmtT(curPos()); const k = b.dataset.k;
      if (k === 's' || k === 'e') $t('#tr-' + k).value = t;
      else { const i = Number(b.closest('.tr-cut').dataset.i); T.cuts[i][k] = t; b.closest('.tr-cut').querySelector(`[data-c="${k}"]`).value = t; }
      summary();
    } else if (act === 'run') run();
    else if (act === 'crop-reset') { resetCrop(); summary(); }
    else if (act === 'stop' && T.busy) { T.cancelled = true; resetFF(); T.mounted = null; }
    else if (act === 'upload' && T.out) { const f = T.out.file; const up = T.opts.onUpload; closeTrimmer(); up(f); }
  });
  box.addEventListener('change', (e) => {
    if (!T) return;
    if (e.target.id === 'tr-file' && e.target.files[0]) { if (!T.busy) setFile(e.target.files[0]); e.target.value = ''; }
    else if (e.target.id === 'tr-pos') showFrame(Number(e.target.value));
    else if (e.target.classList.contains('tr-time')) {
      const t = parseT(e.target.value);
      if (isFinite(t)) { e.target.value = fmtT(t); if (!T.playable) showFrame(Math.min(t, T.dur)); else $t('#tr-video').currentTime = Math.min(t, T.dur); }
    }
  });
  box.addEventListener('input', (e) => {
    if (!T) return;
    if (e.target.id === 'tr-pos') $t('#tr-pos-t').textContent = fmtT(Number(e.target.value));
    else if (e.target.dataset.crop) { updateCropPreview(); summary(); }
    else if (e.target.dataset.c) { const i = Number(e.target.closest('.tr-cut').dataset.i); T.cuts[i][e.target.dataset.c] = e.target.value; summary(); }
    else if (e.target.classList.contains('tr-time')) summary();
  });
}
