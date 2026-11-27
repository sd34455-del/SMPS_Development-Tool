"use strict";
/* =====================================================================
   데이터시트 보관함 (PDF / 이미지)
   - 저장: 브라우저 IndexedDB (이 PC의 브라우저 안에만 저장)
   - 불러오기: 끌어다 놓기(드래그&드롭) 또는 [불러오기] 버튼
   - 번역: PDF → pdf.js 로 텍스트 추출 / 이미지 → Tesseract OCR 후 한국어로 번역
   ===================================================================== */
const DSDB = (() => {
  let dbp;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open("smps-ds", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files", { keyPath: "id", autoIncrement: true });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction("files", mode), rq = fn(t.objectStore("files"));
      t.oncomplete = () => res(rq && rq.result); t.onerror = t.onabort = () => rej(t.error);
    });
  };
  return { all: () => tx("readonly", s => s.getAll()), get: id => tx("readonly", s => s.get(id)),
           add: r => tx("readwrite", s => s.add(r)), put: r => tx("readwrite", s => s.put(r)), del: id => tx("readwrite", s => s.delete(id)) };
})();

const LIBS = {
  pdf: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
  pdfWorker: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js",
  tess: "https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.1.1/tesseract.min.js",
};
const _loaded = {};
const loadScript = src => _loaded[src] || (_loaded[src] = new Promise((res, rej) => {
  const s = document.createElement("script"); s.src = src; s.onload = res;
  s.onerror = () => { delete _loaded[src]; rej(new Error("라이브러리를 불러오지 못했습니다(인터넷 연결 필요)")); };
  document.head.appendChild(s);
}));

const LANGS = { en: ["영어", "eng"], ja: ["일본어", "jpn"], zh: ["중국어(간체)", "chi_sim"], de: ["독일어", "deu"] };
const kindOf = r => {
  const n = (r.name || "").toLowerCase();
  if ((r.type || "").includes("pdf") || n.endsWith(".pdf")) return "pdf";
  if ((r.type || "").startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|svg)$/.test(n)) return "img";
  return "other";
};
const sizeStr = b => b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";
const dateStr = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in (attrs || {})) { if (k === "class") e.className = attrs[k]; else if (k.startsWith("on")) e[k] = attrs[k]; else e.setAttribute(k, attrs[k]); }
  kids.flat().forEach(c => e.append(c));
  return e;
}

/* ---------- 텍스트 추출 ---------- */
async function ensurePdfjs() {
  await loadScript(LIBS.pdf);
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    const code = await (await fetch(LIBS.pdfWorker)).text();
    pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
  }
}
/* PDF 를 캔버스 + 투명 텍스트 레이어로 그려서 글자를 드래그(선택)할 수 있게 한다 */
async function mountPdf(host, blob, scale) {
  await ensurePdfjs();
  host.innerHTML = "<div class='u' style='padding:12px;color:#fff'>PDF 불러오는 중…</div>";
  const doc = await pdfjsLib.getDocument({ data: await blob.arrayBuffer() }).promise;
  const p1 = await doc.getPage(1), v1 = p1.getViewport({ scale: 1 });
  if (!scale) scale = Math.max(.5, (host.clientWidth - 28) / v1.width);
  host.innerHTML = "";
  const dpr = window.devicePixelRatio || 1;
  const io = new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting && !en.target._done) { en.target._done = true; draw(en.target).catch(() => {}); }
  }), { root: host, rootMargin: "800px" });
  async function draw(pg) {
    const page = await doc.getPage(pg._n), vp = page.getViewport({ scale });
    const cv = el("canvas"), tl = el("div", { class: "textLayer" });
    cv.width = vp.width * dpr; cv.height = vp.height * dpr; cv.style.width = vp.width + "px"; cv.style.height = vp.height + "px";
    pg.style.width = vp.width + "px"; pg.style.height = vp.height + "px"; pg.innerHTML = ""; pg.append(cv, tl);
    await page.render({ canvasContext: cv.getContext("2d"), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }).promise;
    tl.style.setProperty("--scale-factor", vp.scale);
    const tc = await page.getTextContent();
    await pdfjsLib.renderTextLayer({ textContentSource: tc, textContent: tc, container: tl, viewport: vp, textDivs: [] }).promise;
  }
  for (let i = 1; i <= doc.numPages; i++) {
    const pg = el("div", { class: "pg" }); pg._n = i;
    pg.style.width = v1.width * scale + "px"; pg.style.height = v1.height * scale + "px";
    host.append(pg); io.observe(pg);
  }
  return scale;
}
async function pdfPages(blob, onProg) {
  await ensurePdfjs();
  const doc = await pdfjsLib.getDocument({ data: await blob.arrayBuffer() }).promise, pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    onProg && onProg(`텍스트 추출 중… ${i}/${doc.numPages}`);
    const tc = await (await doc.getPage(i)).getTextContent(), lines = [];
    let line = "", lastY = null, lastEnd = null;
    for (const it of tc.items) {
      if (!it.str) continue;
      const y = it.transform[5], x = it.transform[4], fs = Math.abs(it.transform[0]) || 10;
      if (lastY !== null && Math.abs(y - lastY) > fs * 0.5) { lines.push(line.replace(/\s+$/, "")); line = ""; lastEnd = null; }
      if (lastEnd !== null && line) {
        const gap = x - lastEnd;
        if (gap > fs * 1.5) line += "    ";
        else if (gap > fs * 0.15 && !/\s$/.test(line) && !/^\s/.test(it.str)) line += " ";
      }
      line += it.str; lastY = y; lastEnd = x + (it.width || 0);
    }
    lines.push(line.replace(/\s+$/, "")); pages.push(lines.join("\n"));
  }
  return pages;
}
/* 표/캡처 이미지를 OCR 이 잘 읽도록 보정: 확대 → 흑백 이진화 → 표 테두리 선 제거 */
async function prepImage(blob) {
  const bmp = await createImageBitmap(blob), pad = 24;
  let k = Math.min(4, Math.max(1.5, 2400 / bmp.width));
  k = Math.max(1, Math.min(k, Math.sqrt(16e6 / (bmp.width * bmp.height))));
  const W = Math.round(bmp.width * k) + pad * 2, H = Math.round(bmp.height * k) + pad * 2;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, pad, pad, W - pad * 2, H - pad * 2);
  const im = ctx.getImageData(0, 0, W, H), d = im.data, N = W * H, g = new Uint8Array(N), hist = new Array(256).fill(0);
  for (let i = 0; i < N; i++) { const v = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) | 0; g[i] = v; hist[v]++; }
  let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t];       // Otsu 임계값
  let wB = 0, sB = 0, best = 0, th = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue; const wF = N - wB; if (!wF) break;
    sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
    if (v > best) { best = v; th = t; }
  }
  const bin = new Uint8Array(N); let dark = 0;
  for (let i = 0; i < N; i++) { if (g[i] <= th) { bin[i] = 1; dark++; } }
  if (dark > N * 0.5) for (let i = 0; i < N; i++) bin[i] ^= 1;          // 어두운 배경이면 반전
  const rm = new Uint8Array(N), hMin = Math.max(60, W * 0.2), vMin = Math.max(60, H * 0.25);
  for (let y = 0; y < H; y++) {                                          // 가로 선
    let x = 0; while (x < W) { if (!bin[y * W + x]) { x++; continue; } let e = x; while (e < W && bin[y * W + e]) e++; if (e - x >= hMin) for (let q = x; q < e; q++) rm[y * W + q] = 1; x = e; }
  }
  for (let x = 0; x < W; x++) {                                          // 세로 선
    let y = 0; while (y < H) { if (!bin[y * W + x]) { y++; continue; } let e = y; while (e < H && bin[e * W + x]) e++; if (e - y >= vMin) for (let q = y; q < e; q++) rm[q * W + x] = 1; y = e; }
  }
  for (let i = 0; i < N; i++) { const v = bin[i] && !rm[i] ? 0 : 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  ctx.putImageData(im, 0, 0);
  return cv;
}
const _ocrW = {};
async function ocr(blob, lang, onProg, psm = "6") {
  await loadScript(LIBS.tess);
  onProg && onProg("이미지 보정 중…");
  const img = await prepImage(blob);
  onProg && onProg("글자 인식(OCR) 중… 처음엔 언어 데이터를 내려받느라 오래 걸릴 수 있습니다");
  if (!_ocrW[lang]) _ocrW[lang] = Tesseract.createWorker(LANGS[lang][1], 1, {}).catch(e => { delete _ocrW[lang]; throw e; });
  const w = await _ocrW[lang];
  await w.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: "1" });   // 6: 표처럼 한 덩어리, 열 간격 유지
  const r = await w.recognize(img);
  const text = r.data.text.replace(/[|¦]/g, " ").split("\n").map(l => l.replace(/\s+$/, "")).filter(l => l.trim()).join("\n");
  let grid = null; try { grid = buildGrid(r.data); } catch (e) { /* 표 인식 실패 시 일반 텍스트로 */ }
  return { text, grid };
}

/* OCR 단어 좌표로 표(행/열) 복원: 줄 안에서 간격이 큰 곳 = 칸 경계, 모든 줄의 칸을 가로로 겹쳐 열을 정한다 */
function buildGrid(data) {
  const lines = (data.lines || []).map(l => (l.words || []).filter(w => w.text && w.text.trim() && !/^[|¦]+$/.test(w.text.trim()))).filter(ws => ws.length);
  if (lines.length < 2) return null;
  const hs = lines.flat().map(w => w.bbox.y1 - w.bbox.y0).sort((a, b) => a - b), mh = hs[hs.length >> 1] || 20, thr = mh * 1.2;
  const rows = lines.map(ws => {
    ws = ws.slice().sort((a, b) => a.bbox.x0 - b.bbox.x0);
    const cells = []; let c = null;
    for (const w of ws) {
      if (c && w.bbox.x0 - c.x1 <= thr) { c.t += " " + w.text; c.x1 = w.bbox.x1; }
      else { c = { t: w.text, x0: w.bbox.x0, x1: w.bbox.x1 }; cells.push(c); }
    }
    return cells;
  });
  const all = rows.flat().sort((a, b) => a.x0 - b.x0), cols = [];
  for (const c of all) { const l = cols[cols.length - 1]; if (l && c.x0 <= l.x1) l.x1 = Math.max(l.x1, c.x1); else cols.push({ x0: c.x0, x1: c.x1 }); }
  if (cols.length < 2 || cols.length > 12) return null;
  const grid = rows.map(cells => {
    const r = cols.map(() => "");
    for (const c of cells) { const m = (c.x0 + c.x1) / 2; let ci = cols.findIndex(k => m >= k.x0 && m <= k.x1); if (ci < 0) ci = 0; r[ci] = r[ci] ? r[ci] + " " + c.t : c.t; }
    return r;
  });
  const merged = [];                                      // 첫 칸이 빈 줄 = 윗 줄에서 이어진 줄 → 윗 줄에 합침
  for (const r of grid) {
    if (merged.length && !r[0] && r.some(x => x)) { const p = merged[merged.length - 1]; r.forEach((x, i) => { if (x) p[i] = p[i] ? p[i] + " " + x : x; }); }
    else merged.push(r);
  }
  return merged.filter(r => r.filter(x => x).length >= 2).length >= 2 ? merged : null;
}

/* ---------- 번역 ---------- */
async function makeTranslator(sl) {
  if ("Translator" in self) {
    try {
      const a = await Translator.availability({ sourceLanguage: sl, targetLanguage: "ko" });
      if (a !== "unavailable") {
        const t = await Translator.create({ sourceLanguage: sl, targetLanguage: "ko" });
        return { name: "브라우저 내장 번역(기기 내 처리)", fn: s => t.translate(s) };
      }
    } catch (e) { /* 아래 온라인 방식으로 */ }
  }
  if (!confirm("이 브라우저에는 내장 번역 기능이 없습니다.\n온라인 번역(Google)을 쓰면 데이터시트 텍스트가 외부 서버로 전송됩니다.\n계속할까요?")) return null;
  return { name: "Google 온라인 번역", fn: async s => {
    const r = await fetch("https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&tl=ko&sl=" + sl + "&q=" + encodeURIComponent(s));
    if (!r.ok) throw new Error("번역 서버 응답 오류 " + r.status);
    return (await r.json())[0].map(x => x[0]).join("");
  } };
}
function chunk(text, max = 1200) {
  const out = []; let cur = "";
  for (const ln of text.split("\n")) {
    if (cur.length + ln.length + 1 > max && cur) { out.push(cur); cur = ""; }
    if (ln.length > max) { for (let i = 0; i < ln.length; i += max) out.push(ln.slice(i, i + max)); continue; }
    cur += (cur ? "\n" : "") + ln;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

/* 영어가 들어 있는 줄만 번역하고, 나머지(숫자·기호·부품번호·한글 등)와 줄 구조는 원문 그대로 둔다 */
const needT = ln => !/[가-힣]/.test(ln) && (ln.match(/[A-Za-z]{3,}/g) || []).some(w => /[a-z]/.test(w) || w.length >= 5);
async function translatePage(text, tr, onUpdate) {
  const parts = text.split("\n").map(l => l.split(/(\s{3,})/));     // 홀수 칸 = 구분 공백(표의 열 간격)
  const todo = [];
  parts.forEach((p, i) => p.forEach((seg, k) => { if (k % 2 === 0 && needT(seg)) todo.push([i, k]); }));
  const batches = []; let cur = [], len = 0;
  for (const t of todo) {
    const L = parts[t[0]][t[1]].length;
    if (len + L > 1000 && cur.length) { batches.push(cur); cur = []; len = 0; }
    cur.push(t); len += L + 1;
  }
  if (cur.length) batches.push(cur);
  const joined = () => parts.map(p => p.join("")).join("\n");
  for (let b = 0; b < batches.length; b++) {
    const ids = batches[b], src = ids.map(([i, k]) => parts[i][k].trim());
    let res = (await tr.fn(src.join("\n"))).split("\n").map(x => x.trim());
    if (res.length !== src.length) { res = []; for (const t of src) res.push((await tr.fn(t)).replace(/\s*\n\s*/g, " ").trim()); }
    ids.forEach(([i, k], n) => { const o = parts[i][k]; parts[i][k] = o.match(/^\s*/)[0] + res[n] + o.match(/\s*$/)[0]; });
    onUpdate && onUpdate(joined(), b + 1, batches.length);
  }
  return joined();
}

/* 표의 칸 단위 번역: 영어가 들어 있는 칸만 번역, 숫자·기호 칸은 그대로 */
async function translateGrid(grid, tr, onProg) {
  const out = grid.map(r => r.slice()), todo = [];
  grid.forEach((r, i) => r.forEach((c, k) => { if (c && needT(c)) todo.push([i, k]); }));
  const batches = []; let cur = [], len = 0;
  for (const t of todo) {
    const L = grid[t[0]][t[1]].length;
    if (len + L > 1000 && cur.length) { batches.push(cur); cur = []; len = 0; }
    cur.push(t); len += L + 1;
  }
  if (cur.length) batches.push(cur);
  for (let b = 0; b < batches.length; b++) {
    const ids = batches[b], src = ids.map(([i, k]) => grid[i][k].replace(/\s*\n\s*/g, " ").trim());
    let res = (await tr.fn(src.join("\n"))).split("\n").map(x => x.trim());
    if (res.length !== src.length) { res = []; for (const t of src) res.push((await tr.fn(t)).replace(/\s*\n\s*/g, " ").trim()); }
    ids.forEach(([i, k], n) => { out[i][k] = res[n]; });
    onProg && onProg(b + 1, batches.length);
  }
  return out;
}
const renderTable = grid => el("table", { class: "otbl" }, el("tbody", {}, grid.map(r => el("tr", {}, r.map(c => el("td", {}, c))))));

/* ---------- 화면 ---------- */
let _dsUrl = null, _selHandler = null, _mm = null, _mu = null, _pasteHandler = null;
function renderDatasheet(main) {
  const root = el("div"); main.appendChild(root);
  const revoke = () => {
    if (_dsUrl) { URL.revokeObjectURL(_dsUrl); _dsUrl = null; }
    if (_selHandler) { document.removeEventListener("selectionchange", _selHandler); _selHandler = null; }
    if (_pasteHandler) { document.removeEventListener("paste", _pasteHandler); _pasteHandler = null; }
    if (_mm) { window.removeEventListener("mousemove", _mm); _mm = null; }
    if (_mu) { window.removeEventListener("mouseup", _mu); _mu = null; }
  };

  async function addFiles(files) {
    const bad = [];
    for (const f of files) {
      if (kindOf(f) === "other") { bad.push(f.name); continue; }
      await DSDB.add({ name: f.name, type: f.type, size: f.size, added: Date.now(), blob: f });
    }
    if (bad.length) alert("PDF 또는 이미지 파일만 넣을 수 있습니다:\n" + bad.join("\n"));
    showList();
  }
  main.ondragover = e => { e.preventDefault(); };
  main.ondrop = e => { e.preventDefault(); if (e.dataTransfer.files.length && root.querySelector(".dz")) addFiles([...e.dataTransfer.files]); };

  async function showList(q = "") {
    revoke(); root.innerHTML = "";
    root.append(el("h1", {}, "📎 데이터시트 보관함"));
    const input = el("input", { type: "file", multiple: "", accept: ".pdf,image/*", hidden: "" });
    input.onchange = () => { if (input.files.length) addFiles([...input.files]); };
    const dz = el("div", { class: "dz" }, el("div", {}, "여기로 PDF / 이미지 파일을 끌어다 놓으세요"),
      el("div", { class: "u" }, "또는"), el("button", { class: "chip primary", onclick: () => input.click() }, "📂 불러오기"), input);
    dz.ondragover = e => { e.preventDefault(); dz.classList.add("over"); };
    dz.ondragleave = () => dz.classList.remove("over");
    dz.ondrop = () => dz.classList.remove("over");
    const search = el("input", { class: "search", type: "search", placeholder: "파일 이름 검색…", value: q });
    root.append(dz, search);
    const list = el("div", { class: "dslist" }); root.append(list);
    let files = [];
    try { files = await DSDB.all(); } catch (e) { list.append(el("div", { class: "hint" }, "이 브라우저에서는 파일 저장소(IndexedDB)를 사용할 수 없습니다.")); return; }
    const draw = () => {
      list.innerHTML = "";
      const f = files.filter(r => r.name.toLowerCase().includes(search.value.trim().toLowerCase())).sort((a, b) => b.added - a.added);
      if (!f.length) list.append(el("div", { class: "hint" }, files.length ? "검색 결과가 없습니다." : "아직 저장된 파일이 없습니다."));
      f.forEach(r => {
        const row = el("div", { class: "dsrow" },
          el("span", { class: "ico" }, kindOf(r) === "pdf" ? "📄" : "🖼"),
          el("div", { class: "nm", onclick: () => showViewer(r.id), title: "열기" }, el("b", {}, r.name),
             el("div", { class: "u" }, `${sizeStr(r.size)} · ${dateStr(r.added)}${r.trans ? " · 번역됨" : ""}`)),
          el("button", { class: "chip primary", onclick: () => showViewer(r.id) }, "열기"),
          el("button", { class: "chip", onclick: async () => { const n = prompt("새 이름", r.name); if (n && n.trim()) { r.name = n.trim(); await DSDB.put(r); showList(search.value); } } }, "이름변경"),
          el("button", { class: "chip", onclick: async () => { if (confirm(`"${r.name}" 파일을 삭제할까요?`)) { await DSDB.del(r.id); showList(search.value); } } }, "삭제"));
        list.append(row);
      });
    };
    search.oninput = draw; draw();
  }

  async function showViewer(id) {
    const rec = await DSDB.get(id); if (!rec) return showList();
    revoke(); root.innerHTML = "";
    const kind = kindOf(rec);
    let sel = null, mode = "trans"; const selLog = [];
    const lang = el("select", { class: "date" }, Object.entries(LANGS).map(([k, v]) => el("option", { value: k }, "원문: " + v[0])));
    lang.value = localStorage.getItem("smps.dslang") || "en"; lang.onchange = () => localStorage.setItem("smps.dslang", lang.value);
    const status = el("span", { class: "u" });
    const tbtn = el("button", { class: "chip primary" });
    tbtn.onmousedown = e => e.preventDefault();           // 클릭해도 드래그 선택이 풀리지 않게
    const setBtn = () => { tbtn.textContent = sel ? (sel.kind === "text" ? "🌐 선택 부분 번역" : "🌐 선택 영역 번역") : (rec.trans && rec.transVer === 2 ? "🌐 전체 다시 번역" : "🌐 전체 번역"); };
    setBtn();
    const bar = el("div", { class: "vbar" }, el("button", { class: "chip", onclick: () => showList() }, "← 목록"),
      el("b", { class: "vt" }, rec.name), el("span", { class: "spacer" }), lang, tbtn);

    /* ----- 원본 표시 ----- */
    let orig;
    if (kind === "pdf") {
      const zin = el("button", { class: "chip" }, "＋"), zout = el("button", { class: "chip" }, "－");
      const host = el("div", { class: "pdfhost" });
      orig = el("div", { class: "pane" }, el("div", { class: "ph" }, el("span", { class: "u" }, "글자를 드래그(파란색)한 뒤 번역 버튼을 누르세요"), el("span", { class: "spacer" }), zout, zin), host);
      let scale = 0;
      const build = () => mountPdf(host, rec.blob, scale).then(s => { scale = s; }).catch(e => { host.textContent = "PDF 표시 오류: " + e.message; });
      zin.onclick = () => { scale = scale * 1.2; build(); }; zout.onclick = () => { scale = Math.max(.4, scale / 1.2); build(); };
      setTimeout(build, 0);
      _selHandler = () => {
        const s = getSelection();
        if (s.rangeCount && !s.isCollapsed && host.contains(s.anchorNode)) {
          const t = s.toString().replace(/-\s*\n\s*/g, "").replace(/\s*\n\s*/g, " ").trim();
          sel = t ? { kind: "text", text: t } : null;
        } else if (sel && sel.kind === "text") sel = null;
        setBtn();
      };
      document.addEventListener("selectionchange", _selHandler);
    } else {
      _dsUrl = URL.createObjectURL(rec.blob);
      const img = el("img", { src: _dsUrl, alt: rec.name, draggable: "false" }), box = el("div", { class: "selbox", hidden: "" });
      const wrap = el("div", { class: "imgin" }, img, box);
      orig = el("div", { class: "pane" }, el("div", { class: "ph" }, el("span", { class: "u" }, "번역할 부분을 마우스로 네모로 드래그하세요 (OCR)")), el("div", { class: "imgwrap" }, wrap));
      let st = null;
      wrap.onmousedown = e => { e.preventDefault(); const r = img.getBoundingClientRect(); st = { x: e.clientX - r.left, y: e.clientY - r.top }; sel = null; setBtn(); box.hidden = true; };
      window.addEventListener("mousemove", _mm = e => {
        if (!st) return; const r = img.getBoundingClientRect();
        const x = Math.min(Math.max(e.clientX - r.left, 0), r.width), y = Math.min(Math.max(e.clientY - r.top, 0), r.height);
        Object.assign(box.style, { left: Math.min(st.x, x) + "px", top: Math.min(st.y, y) + "px", width: Math.abs(x - st.x) + "px", height: Math.abs(y - st.y) + "px" }); box.hidden = false; st.cx = x; st.cy = y;
      });
      window.addEventListener("mouseup", _mu = () => {
        if (!st) return; const s = st; st = null;
        if (s.cx === undefined || Math.abs(s.cx - s.x) < 10 || Math.abs(s.cy - s.y) < 10) { box.hidden = true; return; }
        const k = img.naturalWidth / img.clientWidth, c = document.createElement("canvas");
        const sx = Math.min(s.x, s.cx) * k, sy = Math.min(s.y, s.cy) * k, sw = Math.abs(s.cx - s.x) * k, sh = Math.abs(s.cy - s.y) * k;
        c.width = sw * 2; c.height = sh * 2; c.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
        c.toBlob(b => { sel = { kind: "region", blob: b }; setBtn(); });
      });
    }

    /* ----- 번역 결과 ----- */
    const modeT = el("button", { class: "chip" }, "전체 번역"), modeP = el("button", { class: "chip" }, "선택 번역");
    const copy = el("button", { class: "chip" }, "복사"), clr = el("button", { class: "chip" }, "비우기");
    const out = el("div", { class: "trout" });
    const right = el("div", { class: "pane" }, el("div", { class: "ph" }, modeP, modeT, el("span", { class: "spacer" }), status, clr, copy), out);
    root.append(bar, el("div", { class: "vgrid" }, orig, right));

    const joinPages = a => (a || []).map((t, i) => (a.length > 1 ? `──── 페이지 ${i + 1} ────\n` : "") + t).join("\n\n");
    const show = () => {
      modeT.classList.toggle("on", mode === "trans"); modeP.classList.toggle("on", mode === "sel");
      clr.hidden = mode === "sel" ? !selLog.length : !rec.trans;   // 비울 내용이 없으면 버튼 숨김
      out.textContent = "";
      if (mode === "sel") {
        if (!selLog.length) { out.textContent = "원본에서 번역할 부분을 드래그한 뒤 [선택 부분 번역]을 누르세요.\n\n또는 캡처한 이미지(화면 캡처, 복사한 그림)를 Ctrl+V 로 붙여넣으면 바로 번역됩니다."; return; }
        selLog.forEach((x, i) => {
          const d = el("div", { class: "selitem" });
          if (x.img) d.append(el("img", { src: x.img, alt: "붙여넣은 이미지" }));
          if (x.grid) d.append(el("div", { class: "lbl" }, `【${i + 1}】 원문 (표)`), renderTable(x.grid), el("div", { class: "lbl" }, "번역 (표)"), renderTable(x.kgrid));
          else d.append(`【${i + 1}】 원문\n${x.src}\n\n번역\n${x.ko}`);
          out.append(d);
        });
        return;
      }
      if (kind === "img" && rec.transGrid && rec.trans) { out.append(el("div", { class: "lbl" }, "번역 (표)"), renderTable(rec.transGrid)); return; }
      out.textContent = rec.trans ? joinPages(rec.trans) : "아무 것도 선택하지 않고 번역 버튼을 누르면 파일 전체를 번역합니다.\n(영어가 들어 있는 줄만 한국어로 바뀌고, 숫자·기호·표 구조는 원문 그대로 유지됩니다.)";
    };
    modeT.onclick = () => { mode = "trans"; show(); }; modeP.onclick = () => { mode = "sel"; show(); };
    clr.onclick = async () => {
      if (mode === "sel") { selLog.length = 0; show(); return; }                           // 선택 번역 탭: 쌓인 선택 번역 결과 비우기
      if (!confirm("저장된 전체 번역 결과를 지울까요?\n(원본 파일은 그대로이며, 다시 번역하면 새로 만들어집니다)")) return;
      delete rec.trans; delete rec.transGrid; delete rec.transVer;                           // 전체 번역 탭: 번역 결과 삭제(저장분 포함)
      try { await DSDB.put(rec); } catch (e) { status.textContent = "저장 오류: " + (e.message || e); return; }
      setBtn(); show(); status.textContent = "전체 번역을 비웠습니다";
    };
    copy.onclick = () => {
      const c = out.cloneNode(true);                       // 표는 탭/줄바꿈으로 → 엑셀에 붙여넣기 가능
      c.querySelectorAll("td").forEach(td => td.append("\t")); c.querySelectorAll("tr").forEach(tr => tr.append("\n"));
      navigator.clipboard.writeText(c.textContent).then(() => { status.textContent = "복사됨"; });
    };
    mode = "trans"; show();

    async function translateSelection(s, tr, sl) {
      status.textContent = s.kind === "region" ? "선택 영역 글자 인식 중…" : "번역 중…";
      const o = s.kind === "text" ? { text: s.text } : await ocr(s.blob, sl, m => status.textContent = m, "6"), text = o.text;
      if (!text) { status.textContent = "선택한 곳에서 글자를 찾지 못했습니다"; return; }
      const entry = { src: text, img: s.kind === "region" ? URL.createObjectURL(s.blob) : null };
      const prog = (a, b) => { status.textContent = `번역 중… (${a}/${b}) · ${tr.name}`; };
      if (s.kind === "region" && o.grid) { entry.grid = o.grid; entry.kgrid = await translateGrid(o.grid, tr, prog); }
      else if (s.kind === "region") entry.ko = await translatePage(text, tr, (t, a, b) => prog(a, b));
      else { const k = []; for (const p of chunk(text)) k.push(await tr.fn(p)); entry.ko = k.join("\n"); }
      selLog.push(entry); mode = "sel"; show(); out.scrollTop = out.scrollHeight;
      status.textContent = "선택 부분 번역 완료 · " + tr.name;
    }
    async function translateAll(tr, sl) {
      let pages = rec.pages && rec.pagesLang === sl ? rec.pages : null;
      if (!pages) {
        if (kind === "pdf") pages = await pdfPages(rec.blob, m => status.textContent = m);
        else { const o = await ocr(rec.blob, sl, m => status.textContent = m, "3"); pages = [o.text]; rec.grid = o.grid; }
      }
      if (!pages.some(p => p.trim())) { status.textContent = "추출된 글자가 없습니다 (스캔본 PDF일 수 있음 → 페이지를 이미지로 저장해 넣으면 OCR 가능)"; return; }
      rec.pages = pages; rec.pagesLang = sl; const res = []; mode = "trans";
      if (kind === "img" && rec.grid) {                      // 표 이미지: 표 그대로 번역
        rec.transGrid = await translateGrid(rec.grid, tr, (a, b) => { status.textContent = `번역 중… (${a}/${b}) · ${tr.name}`; });
        rec.trans = [rec.transGrid.map(r => r.join("\t")).join("\n")]; rec.transVer = 2; await DSDB.put(rec); show(); status.textContent = "번역 완료 · " + tr.name; return;
      }
      rec.transGrid = null;
      for (let i = 0; i < pages.length; i++) {
        res.push(await translatePage(pages[i], tr, (part, a, b) => {
          status.textContent = `번역 중… 페이지 ${i + 1}/${pages.length} (${a}/${b}) · ${tr.name}`;
          rec.trans = res.concat([part]); show();
        }));
      }
      rec.trans = res; rec.transVer = 2; await DSDB.put(rec); show(); status.textContent = "번역 완료 · " + tr.name;
    }
    async function run(s) {
      const sl = lang.value; tbtn.disabled = true;
      try {
        status.textContent = "번역기 준비 중…";
        const tr = await makeTranslator(sl); if (!tr) { status.textContent = ""; return; }
        if (s) await translateSelection(s, tr, sl); else await translateAll(tr, sl);
      } catch (e) { status.textContent = "오류: " + (e.message || e); }
      finally { tbtn.disabled = false; setBtn(); }
    }
    tbtn.onclick = () => run(sel);
    /* 이미지(캡처·복사한 그림)나 글자를 Ctrl+V 로 붙여넣으면 바로 번역 */
    _pasteHandler = e => {
      if (tbtn.disabled) return;
      const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      const cd = e.clipboardData; if (!cd) return;
      const im = [...cd.items].find(i => i.type.startsWith("image/"));
      if (im) { e.preventDefault(); mode = "sel"; show(); run({ kind: "region", blob: im.getAsFile() }); return; }
      const tx = cd.getData("text/plain").trim();
      if (tx) { e.preventDefault(); mode = "sel"; show(); run({ kind: "text", text: tx.replace(/-\s*\n\s*/g, "").replace(/\s*\n\s*/g, " ") }); }
    };
    document.addEventListener("paste", _pasteHandler);
  }
  showList();
}
