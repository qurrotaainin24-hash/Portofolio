/* Editor langsung di halaman. Dipakai hanya saat alamat memakai ?edit atau ?draft.
   Draf disimpan di browser ini; "Terbitkan" menyimpannya ke GitHub, lalu Netlify memperbarui website. */
(() => {
'use strict';
const REPO = 'qurrotaainin24-hash/Portofolio', BRANCH = 'main', FILE = 'content/site.json';
const API = 'https://api.github.com/repos/' + REPO, AUTH = 'https://api.netlify.com';
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- penyimpanan draf (IndexedDB) ---------- */
let dbp;
const db = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open('ainin-editor', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
const kvGet = k => tx('readonly', s => s.get(k)), kvSet = (k, v) => tx('readwrite', s => s.put(v, k)), kvDel = k => tx('readwrite', s => s.delete(k)), kvKeys = () => tx('readonly', s => s.getAllKeys());

let rec = null, raw = null, urls = {}, ctx = null, MODE = '';
const toText = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)));
const token = () => { try { return sessionStorage.getItem('ghToken'); } catch (e) { return null; } };
async function gh(path, opt = {}) {
  const h = {Accept:'application/vnd.github+json', ...(token() ? {Authorization:'Bearer ' + token()} : {})};
  const r = await fetch(API + path, {method:opt.method || 'GET', headers:h, cache:'no-store', body:opt.body ? JSON.stringify(opt.body) : undefined});
  if (!r.ok) { const e = new Error('GitHub ' + r.status); e.status = r.status; throw e; }
  return r.json();
}
async function remote() {
  try { const f = await gh(`/contents/${FILE}?ref=${BRANCH}`); return {json:JSON.parse(toText(f.content)), base:f.sha}; }
  catch (e) { if (e.status === 401) sessionStorage.removeItem('ghToken'); }
  if (rec) return {json:rec.json, base:rec.base};
  try { const r = await fetch(FILE, {cache:'no-store'}); if (r.ok) return {json:await r.json(), base:null}; } catch (e) { /* kosong */ }
  return null;
}
async function load(mode) {
  MODE = mode; history.scrollRestoration = 'manual';
  try {
    rec = await kvGet('draft') || null;
    for (const k of await kvKeys()) if (String(k).startsWith('img:')) { const v = await kvGet(k); if (v && v.blob) urls[k.slice(4)] = URL.createObjectURL(v.blob); }
  } catch (e) { rec = null; }
  if (rec && rec.dirty) return clone(rec.json);
  const m = await remote();
  if (m) { rec = {json:m.json, base:m.base, dirty:false, hist:[]}; return clone(m.json); }
  return null;
}
const view = o => { if (typeof o === 'string') return urls[o] || o; if (Array.isArray(o)) return o.map(view); if (o && typeof o === 'object') { for (const k in o) o[k] = view(o[k]); } return o; };

/* ---------- data ---------- */
const parts = p => p.split('.');
const get = p => parts(p).reduce((o, k) => o == null ? undefined : o[k], raw);
function set(p, v) {
  const a = parts(p); let o = raw;
  a.slice(0, -1).forEach((k, i) => { if (o[k] == null) o[k] = /^\d+$/.test(a[i + 1]) ? [] : {}; o = o[k]; });
  const last = a[a.length - 1];
  if (Array.isArray(o)) while (o.length < +last) o.push(null);
  o[last] = v;
}
let sT, snap;
async function persist() {
  clearTimeout(sT); const now = JSON.stringify(raw);
  if (now === snap) return;
  rec = rec || {base:null, hist:[]};
  rec.hist = [...(rec.hist || []), snap].slice(-25); rec.json = clone(raw); rec.dirty = true; snap = now;
  try { await kvSet('draft', rec); status(); } catch (e) { status('Browser ini menolak menyimpan draf'); }
}
const later = () => { clearTimeout(sT); sT = setTimeout(persist, 500); status('Menyimpan…'); };
async function refresh() {
  await persist();
  const c = document.querySelector('#case.open');
  sessionStorage.setItem('edPos', JSON.stringify({y:scrollY, c:c ? window.__case : null, cy:c ? c.scrollTop : 0}));
  location.reload();
}

/* ---------- jenis item ---------- */
const BLANK = {
  brands:() => ({name:'Nama brand', logo:''}),
  experience:() => ({when:'Tahun', role:'Nama kegiatan', org:'Organisasi', tag:'Organization', position:'Jabatan', keys:['Keyword'], desc:'Ceritakan singkat apa yang kamu kerjakan.', bg:'soft', kind:'photo', pal:raw.experience.length % 6, photos:[]}),
  'achievements.others':() => ({title:'Nama prestasi', sub:'Penyelenggara · tahun'}),
  education:() => ({school:'Nama sekolah', major:'Jurusan', detail:'Tahun'}),
  projects:() => ({title:'Judul project', pitch:'Kategori', tags:[], badge:'', kind:'ui', pal:raw.projects.length % 6, cover:''}),
  works:() => ({t:'Judul karya', cat:'branding', r:'sq', kind:'poster', pal:raw.works.length % 6, cover:''}),
  videos:() => ({t:'Judul video', type:'Reels', kind:'video', pal:raw.videos.length % 6, cover:'', preview:'', link:''}),
  photos:() => ({title:'Judul seri', pal:raw.photos.length % 6, images:[]}),
  versions:() => ({img:'', why:'Kenapa versi ini dipilih / tidak'})
};
const ADD = {brands:'Tambah logo', experience:'Tambah pengalaman', 'achievements.others':'Tambah prestasi', education:'Tambah pendidikan', projects:'Tambah project', works:'Tambah karya', videos:'Tambah video', photos:'Tambah seri foto', versions:'Tambah versi', images:'Tambah foto', brandImgs:'Tambah gambar', socialImgs:'Tambah gambar', uiImgs:'Tambah gambar'};
const kindOf = list => BLANK[list] ? list : parts(list).pop();
const isImgs = list => /(^|\.)(images|brandImgs|socialImgs|uiImgs)$/.test(list);
const FIRST_FILE = {brands:'logo', works:'cover', videos:'cover'};
const FORM = {
  experience:[['tag','Kategori','pick',['Internship','Freelance','Organization','Committee','Certification','Volunteer','Competition']],['bg','Warna kartu','sel',[['lilac','Ungu muda'],['mint','Hijau muda'],['soft','Abu muda']]]],
  projects:[['badge','Label penghargaan (boleh kosong)','text']],
  works:[['cat','Kategori','sel',[['branding','Branding'],['uiux','UI/UX'],['social','Social'],['video','Video'],['photo','Photo'],['print','Print']]],['r','Ukuran kotak','sel',[['sq','Kotak'],['tall','Tinggi'],['wide','Lebar']]],['project','Bagian dari project','proj'],['link','Link video penuh (khusus kategori Video)','url']],
  videos:[['link','Link video penuh (YouTube / Drive)','url'],['preview','Video pendek untuk pratinjau (.mp4, maks 10 MB)','file','video/mp4,video/webm']]
};

/* ---------- file ---------- */
const pick = (accept, multi) => new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !!multi; i.style.display = 'none'; i.dataset.edpick = '1'; document.body.appendChild(i); i.onchange = () => { ok([...i.files]); i.remove(); }; i.oncancel = () => { ok([]); i.remove(); }; i.click(); });
const slug = n => n.toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'file';
async function store(file) {
  let blob = file, ext = (file.name.split('.').pop() || 'bin').toLowerCase();
  if (file.type.startsWith('image/') && !/svg|gif/.test(file.type)) {
    let bmp; try { bmp = await createImageBitmap(file); } catch (e) { throw new Error(`"${file.name}" tidak bisa dibaca. Pakai JPG, PNG, atau WebP.`); }
    const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    blob = await new Promise(o => c.toBlob(o, 'image/webp', .84)); ext = blob.type === 'image/webp' ? 'webp' : 'png';
  } else if (file.size > 10 * 1048576) throw new Error(`"${file.name}" lebih dari 10 MB. Untuk video panjang, pakai link YouTube saja.`);
  const path = `img/${slug(file.name)}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.${ext}`;
  await kvSet('img:' + path, {blob, up:false}); return path;
}
async function storeAll(files) { const out = []; for (const f of files) { try { status('Memproses foto…'); out.push(await store(f)); } catch (e) { alertBox(e.message); } } status(); return out; }

/* ---------- aksi ---------- */
function remap(fn) { (raw.works || []).forEach(w => { if (w.project != null && w.project !== '') { const n = fn(+w.project); if (n == null) delete w.project; else w.project = n; } }); }
async function addTo(list, files) {
  const k = kindOf(list), l = get(list) || []; if (!get(list)) set(list, l);
  if (isImgs(list)) { const f = files || await pick('image/*', true); if (!f.length) return; l.push(...await storeAll(f)); return refresh(); }
  if (BLANK[k]) { if (files && FIRST_FILE[k]) { for (const p of await storeAll(files)) { const b = BLANK[k](); b[FIRST_FILE[k]] = p; l.push(b); } } else l.push(BLANK[k]()); }
  else l.push('Teks baru');
  if (list === 'projects') sessionStorage.setItem('edProj', l.length - 1);
  refresh();
}
async function setImg(path, file) {
  const f = file || (await pick('image/*'))[0]; if (!f) return;
  const [p] = await storeAll([f]); if (!p) return; set(path, p); refresh();
}
function split(path) { const a = parts(path), i = +a.pop(); return [a.join('.'), i]; }
function removeItem(path) { const [l, i] = split(path); get(l).splice(i, 1); if (l === 'projects') remap(n => n === i ? null : n > i ? n - 1 : n); refresh(); }
function moveItem(path, d) {
  const [l, i] = split(path), a = get(l), j = i + d; if (j < 0 || j >= a.length) return;
  [a[i], a[j]] = [a[j], a[i]]; if (l === 'projects') { remap(n => n === i ? j : n === j ? i : n); sessionStorage.setItem('edProj', j); } refresh();
}
async function undo() {
  await persist(); const h = rec && rec.hist; if (!h || !h.length) return say('Belum ada yang bisa diurungkan');
  rec.json = JSON.parse(h.pop()); rec.dirty = true; raw = clone(rec.json); snap = JSON.stringify(raw); await kvSet('draft', rec); refresh();
}

/* ---------- tampilan editor ---------- */
const say = m => ctx.say(m);
const btn = (act, label, title, extra = '') => `<button type="button" class="edb" data-act="${act}" title="${title}" aria-label="${title}" ${extra}>${label}</button>`;
function dress(root = document) {
  root.querySelectorAll('ed-t[data-e]').forEach(n => { if (n.isContentEditable) return; n.setAttribute('contenteditable', 'plaintext-only'); if (n.contentEditable !== 'plaintext-only') n.contentEditable = 'true'; n.spellcheck = false; });
  root.querySelectorAll('[data-img]').forEach(n => {
    if (n.querySelector(':scope>.edimg')) return; const has = !!get(n.dataset.img), inList = n.dataset.item === n.dataset.img;
    n.insertAdjacentHTML('beforeend', `<span class="edui edimg ${has ? 'has' : ''}">${btn('img', n.matches('.tile') ? (has ? '↻' : '+') : has ? 'Ganti' : '+ Gambar', has ? 'Ganti gambar' : 'Pilih gambar')}${has && !inList ? btn('noimg', '×', 'Lepas gambar') : ''}</span>`);
  });
  root.querySelectorAll('[data-item]').forEach(n => {
    if (n.querySelector(':scope>.edtools')) return; const [l, i] = split(n.dataset.item), v = get(n.dataset.item), k = kindOf(l), len = (get(l) || []).length;
    const small = typeof v === 'string' && !isImgs(l);
    n.classList.add('editem');
    n.insertAdjacentHTML('beforeend', `<span class="edui edtools ${small ? 'sm' : ''}">${small ? '' : (i > 0 ? btn('left', '←', 'Geser ke depan') : '') + (i < len - 1 ? btn('right', '→', 'Geser ke belakang') : '')}${k === 'versions' ? btn('choose', '★', 'Tandai versi yang dipilih') : ''}${FORM[k] ? btn('form', 'Atur', 'Atur kategori, ukuran, link') : ''}${btn('del', '×', 'Hapus')}</span>`);
  });
  root.querySelectorAll('[data-list]').forEach(n => {
    if (n.querySelector(':scope>.edadd')) return; const l = n.dataset.list, k = kindOf(l);
    if (k === 'ideas' && (get(l) || []).length >= 6 || k === 'versions' && (get(l) || []).length >= 3) return;
    n.insertAdjacentHTML('beforeend', `<button type="button" class="edui edadd ${ADD[k] ? '' : 'sm'}" data-act="add"><b>+</b>${ADD[k] ? `<span>${ADD[k]}</span>` : ''}</button>`);
  });
}
function status(m) {
  const s = document.querySelector('#edStat'); if (!s) return;
  const d = rec && rec.dirty; s.textContent = m || (d ? 'Ada perubahan yang belum terbit' : 'Sama dengan website publik'); s.classList.toggle('dirty', !!d);
}
function modal(html) { closeModal(); const m = document.createElement('div'); m.className = 'edui edmodal'; m.innerHTML = `<div class="edcard" role="dialog" aria-modal="true">${html}</div>`; document.body.appendChild(m); const f = m.querySelector('input,select,button'); f && f.focus(); return m; }
function closeModal() { document.querySelectorAll('.edmodal').forEach(x => x.remove()); }
const alertBox = m => modal(`<h3>Info</h3><p>${esc(m)}</p><div class="edrow"><button type="button" class="edp" data-act="close">Oke</button></div>`);
function form(title, base, fields) {
  const one = ([k, label, type, opt]) => {
    const p = base + '.' + k, v = get(p) ?? '', id = 'ed-' + k; let c;
    if (type === 'sel') c = `<select id="${id}" data-f="${p}">${opt.map(o => `<option value="${o[0]}" ${o[0] === v ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>`;
    else if (type === 'proj') c = `<select id="${id}" data-f="${p}" data-num="1"><option value="">Karya lepas</option>${raw.projects.map((x, i) => `<option value="${i}" ${v !== '' && +v === i ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select>`;
    else if (type === 'pick') c = `<input id="${id}" data-f="${p}" value="${esc(v)}" list="${id}-l"><datalist id="${id}-l">${opt.map(o => `<option>${o}</option>`).join('')}</datalist>`;
    else if (type === 'file') return `<div class="edf"><span>${label}</span><div class="edrow l"><button type="button" class="eds" data-act="file" data-p="${p}" data-accept="${opt}">${v ? 'Ganti file' : 'Pilih file'}</button>${v ? `<small>${esc(String(v).split('/').pop())}</small><button type="button" class="eds" data-act="nofile" data-p="${p}">Lepas</button>` : ''}</div></div>`;
    else c = `<input id="${id}" data-f="${p}" value="${esc(v)}" ${type === 'url' ? 'inputmode="url" placeholder="https://"' : ''}>`;
    return `<label class="edf" for="${id}"><span>${label}</span>${c}</label>`;
  };
  modal(`<h3>${title}</h3>${fields.map(one).join('')}<div class="edrow"><button type="button" class="eds" data-act="close">Batal</button><button type="button" class="edp" data-act="saveform">Simpan</button></div>`);
}
function saveForm(m) {
  m.querySelectorAll('[data-f]').forEach(i => { const v = i.value.trim(); if (i.dataset.num) { if (v === '') { const [a, b] = [i.dataset.f.split('.').slice(0, -1).join('.'), 'project']; delete get(a)[b]; } else set(i.dataset.f, +v); } else set(i.dataset.f, v); });
  refresh();
}
const SETS = {
  cv:() => form('Tombol Download CV', 'site', [['cv','File CV (PDF, maks 10 MB)','file','application/pdf'],['cv','Atau tempel link CV','url']]),
  links:() => form('Link media sosial', 'site', [['instagram','Instagram','url'],['linkedin','LinkedIn','url'],['threads','Threads','url']])
};

/* ---------- terbitkan ---------- */
function login() {
  return new Promise((ok, no) => {
    const w = open(`${AUTH}/auth?provider=github&site_id=${encodeURIComponent(location.hostname)}&scope=public_repo`, 'gh-login', 'width=720,height=720');
    if (!w) return no(new Error('Jendela login diblokir browser. Izinkan pop-up untuk situs ini, lalu klik Terbitkan lagi.'));
    const hear = e => {
      if (e.origin !== AUTH || typeof e.data !== 'string') return;
      if (e.data === 'authorizing:github') return w.postMessage(e.data, e.origin);
      const m = e.data.match(/^authorization:github:(success|error):(.+)$/s); if (!m) return;
      done(); w.close(); let d = {}; try { d = JSON.parse(m[2]); } catch (x) { /* biarkan */ }
      if (m[1] === 'success' && d.token) { sessionStorage.setItem('ghToken', d.token); ok(); } else no(new Error('Login GitHub gagal. ' + (d.message || '')));
    };
    const cancel = () => { done(); no(null); }; const done = () => { removeEventListener('message', hear); removeEventListener('ed-cancel', cancel); };
    addEventListener('message', hear); addEventListener('ed-cancel', cancel);
  });
}
const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
const step = t => modal(`<h3>Menerbitkan</h3><p>${t}</p>`);
async function publish(force) {
  await persist();
  if (!(rec && rec.dirty)) return alertBox('Belum ada perubahan untuk diterbitkan.');
  try {
    if (!token()) {
      modal(`<h3>Masuk dulu</h3><p>Masuk dengan akun GitHub-mu di jendela yang terbuka. Ini memastikan hanya kamu yang bisa mengubah website.</p><p class="edm">Jendelanya error atau kosong? Berarti login GitHub belum dipasang di Netlify. Perubahanmu tetap aman di browser ini.</p><div class="edrow"><button type="button" class="eds" data-act="cancel">Batal</button></div>`);
      await login();
    }
    step('Memeriksa akses…');
    const repo = await gh(''); if (!repo.permissions || !repo.permissions.push) { sessionStorage.removeItem('ghToken'); throw new Error('Akun GitHub ini tidak punya akses ke website. Masuk dengan akun pemilik repo.'); }
    const head = (await gh(`/git/ref/heads/${BRANCH}`)).object.sha, commit = await gh(`/git/commits/${head}`);
    const cur = await gh(`/contents/${FILE}?ref=${head}`).catch(e => { if (e.status === 404) return null; throw e; });
    if (!force && cur && rec.base && cur.sha !== rec.base) return modal(`<h3>Ada versi lebih baru</h3><p>Website pernah diperbarui dari tempat lain setelah kamu mulai mengedit di sini.</p><div class="edrow"><button type="button" class="eds" data-act="takenew">Buang drafku, pakai versi terbaru</button><button type="button" class="edp" data-act="force">Terbitkan drafku</button></div>`);
    const out = clone(raw), text = () => JSON.stringify(out), tree = [];
    const files = (await kvKeys()).filter(k => String(k).startsWith('img:') && text().includes(JSON.stringify(k.slice(4)).slice(1, -1)));
    const up = []; for (const k of files) { const v = await kvGet(k); if (!v.up) up.push([k, v]); }
    let n = 0; for (const [k, v] of up) { step(`Mengunggah gambar ${++n} dari ${up.length}…`); const b = await gh('/git/blobs', {method:'POST', body:{content:await b64(v.blob), encoding:'base64'}}); tree.push({path:k.slice(4), mode:'100644', type:'blob', sha:b.sha}); }
    step('Menyimpan…');
    out._v = Date.now(); const body = JSON.stringify(out, null, 2);
    const jb = await gh('/git/blobs', {method:'POST', body:{content:body, encoding:'utf-8'}}); tree.push({path:FILE, mode:'100644', type:'blob', sha:jb.sha});
    const nt = await gh('/git/trees', {method:'POST', body:{base_tree:commit.tree.sha, tree}});
    const nc = await gh('/git/commits', {method:'POST', body:{message:'Perbarui isi website', tree:nt.sha, parents:[head]}});
    await gh(`/git/refs/heads/${BRANCH}`, {method:'PATCH', body:{sha:nc.sha}});
    for (const [k, v] of up) await kvSet(k, {...v, up:true});
    raw._v = out._v; snap = JSON.stringify(raw); rec = {json:clone(raw), base:jb.sha, dirty:false, hist:rec.hist}; await kvSet('draft', rec); status();
    modal(`<h3>Tersimpan!</h3><p id="edLive">Netlify sedang memperbarui website publik, biasanya 1–2 menit.</p><div class="edrow"><button type="button" class="edp" data-act="close">Lanjut mengedit</button></div>`); live(out._v);
  } catch (e) {
    if (!e) return closeModal();
    if (e.status === 401) sessionStorage.removeItem('ghToken');
    alertBox(e.status === 401 ? 'Login sudah habis masa berlakunya. Klik Terbitkan lagi.' : e.status === 403 || e.status === 404 ? 'GitHub menolak akses. Pastikan kamu masuk dengan akun pemilik repo, lalu coba lagi.' : (e.message || 'Gagal') + '. Perubahanmu masih aman di browser ini, coba lagi.');
  }
}
async function live(v) {
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 6000));
    try { const j = await (await fetch(FILE + '?t=' + Date.now(), {cache:'no-store'})).json(); if (j._v === v) { const l = document.querySelector('#edLive'); if (l) l.innerHTML = 'Sudah tayang di <a href="./" target="_blank">website publik</a>.'; else say('Website publik sudah diperbarui'); return; } } catch (e) { /* coba lagi */ }
  }
}

/* ---------- mulai ---------- */
function css() {
  const s = document.createElement('style'); s.textContent = `
.edui,.edui *{box-sizing:border-box}
.edbar{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:300;display:flex;align-items:center;gap:8px;padding:8px 8px 8px 18px;border-radius:999px;background:#16161A;color:#fff;font:600 14px/1.2 var(--body);max-width:calc(100vw - 20px)}
.edbar button{padding:11px 16px;border-radius:999px;color:#fff;white-space:nowrap}.edbar button:hover{background:#33333B}
.edbar .go,.edbar .go:hover{background:var(--lime);color:#16161A}
#edStat{font-weight:500;color:#D5D5DC;margin-right:6px}#edStat.dirty{color:var(--lime)}
.ed body{padding-bottom:90px}
.ed ed-t{outline:1.5px dashed transparent;outline-offset:3px;border-radius:4px;cursor:text;min-width:1ch;transition:outline-color .15s;user-select:text;-webkit-user-select:text}
.ed ed-t:hover{outline-color:var(--violet)}.ed ed-t:focus{outline:2px solid var(--violet);background:rgba(255,255,255,.75);color:#16161A}
.ed ed-t:empty::before{content:"ketik di sini";opacity:.5}
.ed #cur,.ed .orbit{display:none}
.ed .float,.ed .track{animation:none!important}.ed .float{translate:none}
.ed .marquee{padding:0 28px}.ed .track{flex-wrap:wrap;width:auto}
.ed .band .track{justify-content:center}
.logo-ed{width:150px;display:flex;flex-direction:column;gap:8px;align-items:center;text-align:center;font-size:13px;font-weight:600}
.ed .logo-pill{height:92px;width:100%;position:relative;cursor:pointer}
.editem{position:relative}.ed .cf-card.editem{position:absolute}
[data-img]{cursor:pointer}.ed .tile[data-img],.ed .slot,.ed .ver,.ed .cmp,.ed .phone,.ed .case-cover{position:relative}.ed .xph .tile{position:absolute}
.edb{height:30px;min-width:30px;padding:0 9px;border-radius:999px;background:#16161A;color:#fff;font:700 12px/1 var(--body)}
.edb:hover,.edb:focus-visible{background:var(--violet)}
.edimg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;gap:4px;z-index:6;white-space:nowrap}
.edimg.has{opacity:0;transition:opacity .15s}[data-img]:hover>.edimg.has,[data-img]:focus-within>.edimg.has{opacity:1}
.edtools{position:absolute;right:8px;top:8px;display:flex;gap:4px;z-index:7}
.xp>.edtools{top:auto;bottom:16px;right:16px}
.edtools.sm{position:static;display:inline-flex;margin-left:6px;vertical-align:middle}.edtools.sm .edb{height:20px;min-width:20px;padding:0;background:rgba(22,22,26,.16);color:#16161A}
.w>.edtools,.vc>.edtools{top:44px;right:10px}.th>.edtools,.phone>.edtools,.cmp>.edtools{top:6px;right:6px}.logo-ed>.edtools{top:-10px;right:-6px}
.ed .w,.ed .vc{transform:none!important}.ed .w .edimg,.ed .vc .edimg{top:42%}.ed .w>.edtools{top:8px}.ed .w .pl{display:none}.ed .w .org{max-width:42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ed .vc .play{display:none}.ed .vc>.edtools{top:8px}
.ed .cf-card:not(.cur) .edui{display:none}.ed .cf-card .gb{top:48px}
.edadd{display:flex;align-items:center;justify-content:center;gap:10px;min-height:92px;padding:14px 20px;border-radius:22px;border:2px dashed var(--violet);color:#4B2FA8;font:700 15px/1.2 var(--body);background:rgba(111,79,209,.07)}
.edadd:hover{background:rgba(111,79,209,.16)}.edadd b{font-size:24px;line-height:1}
.edadd.sm{display:inline-flex;min-height:0;width:34px;height:34px;padding:0;border-radius:50%;border-width:1.5px}.edadd.sm b{font-size:18px}
.track>.edadd{width:150px;height:92px;flex-direction:column;gap:4px;font-size:13px}.proj-ctas>.edadd{min-height:0;border-radius:999px;padding:10px 20px;border-color:#16161A;color:#16161A;background:transparent}
.vgrid>.edadd{grid-column:span 2}
.edadd.drop,[data-img].drop{outline:4px solid var(--violet);outline-offset:-4px}
#stkEdit:not([hidden]){grid-column:1/-1;align-items:center}
.thumbs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.th{position:relative;aspect-ratio:1;border-radius:12px;overflow:hidden}.th img{width:100%;height:100%;object-fit:cover}.th .edimg{display:none}.th .edb{height:26px;min-width:26px;padding:0 6px}.thumbs>.edadd{min-height:0;aspect-ratio:1;padding:4px;flex-direction:column;gap:2px;font-size:11px;border-radius:12px}
.snl{display:flex;flex-wrap:wrap;gap:12px;align-items:center}.snl .sn{position:relative;cursor:default;height:auto;min-height:94px}
.ol{display:flex;flex-direction:column;gap:8px;align-items:flex-start}
.ed figure{margin:0;font-size:14px;color:var(--mute)}.slot{height:240px;border-radius:14px;overflow:hidden;background:var(--soft);margin-bottom:8px}.ed .ver{margin-bottom:8px}
.ed .kw{align-items:center}.ed .chips{align-items:center}.ed .xkw{align-items:center}.ed .xkw span{opacity:1;transform:none}.ed .xkw .edtools.sm{padding:0;background:none}
.ed .vers .edtools{top:8px}.ed .phone,.ed .cmp{overflow:hidden}
.edmodal{position:fixed;inset:0;z-index:400;background:rgba(14,14,18,.5);display:grid;place-items:center;padding:16px;font:400 15px/1.5 var(--body);color:#16161A}
.edcard{width:min(440px,100%);max-height:90vh;overflow:auto;background:#fff;border-radius:26px;padding:26px;display:flex;flex-direction:column;gap:14px}.edcard h3{font:600 24px/1.2 var(--display)}
.edf{display:flex;flex-direction:column;gap:6px;font-weight:600;font-size:14px}.edf input,.edf select{font:400 16px/1.3 var(--body);padding:12px 14px;border-radius:14px;border:1.5px solid var(--line);background:#fff;color:#16161A;width:100%}
.edrow{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;align-items:center}.edrow.l{justify-content:flex-start}
.edp,.eds{padding:12px 20px;border-radius:999px;font-weight:700;font-size:14px}.edp{background:#16161A;color:#fff}.eds{background:var(--soft)}.edm{font-size:13px;color:var(--mute)}
.ed .ver>.edimg{left:50%;top:58%;padding:0;background:none}.ed .ver{background:var(--soft);cursor:pointer}.ed .ver img{opacity:1}
.ed .chips .edtools,.ed .kw .edtools{padding:0;background:none}
.ed .xph .tile:nth-child(-n+2)>.edimg{left:28px}.ed .xph .edb{padding:0 6px}
@media(max-width:700px){.logo-ed{width:calc(50% - 8px)}.track>.edadd{width:calc(50% - 8px)}.ed .marquee{padding:12px 16px 0}}
@media(hover:none){.edimg.has{opacity:1}}
@media(max-width:700px){.edbar{padding:6px;flex-wrap:nowrap}#edStat{display:none}.edbar button{padding:11px 13px;font-size:13px}}
`; document.head.appendChild(s);
}
function bar(html) { const b = document.createElement('div'); b.className = 'edui edbar'; b.innerHTML = html; document.body.appendChild(b); }
let down = null;
const ACT = {
  img:t => setImg(t.closest('[data-img]').dataset.img), noimg:t => { set(t.closest('[data-img]').dataset.img, ''); refresh(); },
  add:t => addTo(t.closest('[data-list]').dataset.list), del:t => removeItem(t.closest('[data-item]').dataset.item),
  left:t => moveItem(t.closest('[data-item]').dataset.item, -1), right:t => moveItem(t.closest('[data-item]').dataset.item, 1),
  form:t => { const p = t.closest('[data-item]').dataset.item; form('Atur', p, FORM[kindOf(split(p)[0])]); },
  choose:t => { const [l, i] = split(t.closest('[data-item]').dataset.item); get(l).forEach((v, k) => { v.chosen = k === i; }); refresh(); },
  file:async t => { const f = (await pick(t.dataset.accept))[0]; if (!f) return; const [p] = await storeAll([f]); if (p) { set(t.dataset.p, p); refresh(); } },
  nofile:t => { set(t.dataset.p, ''); refresh(); },
  saveform:t => saveForm(t.closest('.edmodal')), close:closeModal, cancel:() => { dispatchEvent(new Event('ed-cancel')); closeModal(); },
  undo, publish:() => publish(false), force:() => publish(true),
  takenew:async () => { await kvDel('draft'); rec = null; location.reload(); },
  draft:async () => { await persist(); location.href = '?draft'; }, edit:() => { location.href = '?edit'; }
};
function start(c) {
  ctx = c; raw = c.raw; css();
  if (MODE === 'draft') { bar(`<span>Pratinjau draf</span><button type="button" class="go" data-act="edit">← Kembali edit</button>`); addEventListener('click', e => { const t = e.target.closest('.edbar [data-act]'); if (t) ACT[t.dataset.act](t); }, true); return; }
  snap = JSON.stringify(raw);
  bar(`<span id="edStat" role="status"></span><button type="button" data-act="undo">Urungkan</button><button type="button" data-act="draft">Lihat hasil</button><button type="button" class="go" data-act="publish">Terbitkan</button>`);
  dress(); status();
  /* klik: teks → ketik, gambar → pilih file, tombol editor → aksi. Selebihnya jalan seperti biasa. */
  addEventListener('pointerdown', e => { const t = e.target.closest ? e.target : null; down = {x:e.clientX, y:e.clientY}; if (t && t.closest('.edui,ed-t[data-e]')) e.stopPropagation(); }, true);
  addEventListener('click', e => {
    const t = e.target; if (!t.closest || t.dataset.edpick) return;
    const a = t.closest('.edui [data-act],.edui[data-act]'); if (a) { e.preventDefault(); e.stopPropagation(); ACT[a.dataset.act](a); return; }
    if (t.closest('.edui')) { if (t.classList.contains('edmodal') && t.querySelector('[data-act=close]')) closeModal(); if (!t.closest('a')) e.stopPropagation(); return; }
    if (t.closest('ed-t[data-e]')) { e.preventDefault(); e.stopPropagation(); return; }
    const s = t.closest('[data-set]'); if (s) { e.preventDefault(); e.stopPropagation(); return SETS[s.dataset.set](); }
    const m = t.closest('[data-img]');
    if (m) { if (m.matches('.cf-card:not(.cur)')) return; if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return; e.preventDefault(); e.stopPropagation(); setImg(m.dataset.img); }
  }, true);
  addEventListener('input', e => { const n = e.target.closest && e.target.closest('ed-t[data-e]'); if (!n) return; const v = n.textContent.replace(/\u00a0/g, ' ').replace(/\s*\n\s*/g, ' '); set(n.dataset.e, v); if (!v) n.textContent = ''; document.querySelectorAll(`ed-t[data-e="${n.dataset.e}"]`).forEach(o => { if (o !== n) o.textContent = v; }); later(); }, true);
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.querySelector('.edmodal')) { e.stopPropagation(); dispatchEvent(new Event('ed-cancel')); return closeModal(); }
    const n = e.target.closest && e.target.closest('ed-t[data-e]'); if (n) { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); n.blur(); } }
    else if (e.key === 'Enter' && e.target.matches && e.target.matches('.edmodal input')) saveForm(e.target.closest('.edmodal'));
  }, true);
  addEventListener('paste', e => { const n = e.target.closest && e.target.closest('ed-t[data-e]'); if (!n || n.contentEditable === 'plaintext-only') return; e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }, true);
  /* seret foto dari folder langsung ke kotaknya */
  const zone = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files') && e.target.closest ? e.target.closest('[data-img],.edadd') : null;
  const clear = () => document.querySelectorAll('.drop').forEach(x => x.classList.remove('drop'));
  addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); const z = zone(e); clear(); if (z) z.classList.add('drop'); });
  addEventListener('dragleave', clear);
  addEventListener('drop', e => { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); clear(); const z = zone(e), f = [...e.dataTransfer.files].filter(x => x.type.startsWith('image/')); if (!z || !f.length) return; if (z.dataset.img) setImg(z.dataset.img, f[0]); else addTo(z.closest('[data-list]').dataset.list, f); });
  addEventListener('beforeunload', () => { if (snap !== JSON.stringify(raw)) persist(); });
  addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
  const pr = sessionStorage.getItem('edProj'); if (pr !== null) { sessionStorage.removeItem('edProj'); for (let i = 0; i < +pr; i++) document.querySelector('#cfNext').click(); }
  let pos = null; try { pos = JSON.parse(sessionStorage.getItem('edPos')); } catch (e) { /* biarkan */ } sessionStorage.removeItem('edPos');
  if (pos) { const go = () => scrollTo({top:pos.y, behavior:'instant'}); go(); requestAnimationFrame(go); if (pos.c !== null) { ctx.openCase(pos.c); document.querySelector('#case').scrollTop = pos.cy; } }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
window.AininEditor = {load, view, start, dress};
})();
