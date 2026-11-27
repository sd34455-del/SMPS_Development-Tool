"use strict";
/* =====================================================================
   캐패시터 수명 계산 (전해콘덴서)
   화면: "Ref.No 측정값" → "주변온도 25℃" 표 + 변화량 시뮬레이션 → "주변온도 40℃" 표 + 변화량 시뮬레이션
   세 영역은 같은 행 번호끼리 연결된 한 세트이며, 행 추가/삭제는 세 곳에 동시에 적용된다.
     Ts(25℃ 표)  = (Ts 측정값 − Ta 측정값) + 25
     Ts(40℃ 표)  = (Ts 측정값 − Ta 측정값) + 40
     △T          = 5 × (Ix / (Io × Fs))^2
     Life Time   = Lo × 2^((105 − Ts) / 10) × 2^((5 − △T) / 5)          (105 ℃ 고정),  1년 = 8760 시간
   ===================================================================== */
(function () {
  const KEY = "smps.caplife.v3", HPY = 8760, BASE = 105;          // BASE: Life Time 공식의 기준온도 (고정)
  const blankRow = () => ({ ref: "", tsm: "", tam: "", name: "", tmax: "", lo: "", size: "", io: "", ix: "", fs: "" });
  const fresh = () => ({ base: "105", rows: [blankRow()] });
  // 25℃ 표에서 직접 입력하는 열 (40℃ 표에는 같은 행에 자동 복사) : [키, 머리글, 종류, 너비]
  const INCOLS = [["name", "품명", "text", 98], ["tmax", "Tmax (℃)", "num", 52], ["lo", "Lo (시간)", "num", 62], ["size", "Size (φD × H mm)", "text", 88],
    ["io", "Io (A)", "num", 50], ["ix", "Ix (A)", "num", 50], ["fs", "Fs", "num", 50]];
  const AMB = [[25, "주변온도 25℃"], [40, "주변온도 40℃"]];

  const el = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in (attrs || {})) { if (k === "class") e.className = attrs[k]; else if (k.startsWith("on")) e[k] = attrs[k]; else e.setAttribute(k, attrs[k]); }
    kids.flat().forEach(c => e.append(c)); return e;
  };
  const num = s => (s === "" || s === null || s === undefined) ? NaN : parseFloat(s);
  const posOK = x => Number.isFinite(x) && x > 0;                                  // 비어 있거나 0 이하 → 입력 확인
  const nfmt = (x, d) => x.toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const MEAS = "측정값 입력", CHK = "입력 확인";

  /* 한 행을 주변온도 amb(25 또는 40)에서 계산 */
  function calc(row, amb) {
    const Tmax = num(row.tmax), Lo = num(row.lo), Io = num(row.io), Ix = num(row.ix), Fs = num(row.fs), tsm = num(row.tsm), tam = num(row.tam);
    const hasMeas = Number.isFinite(tsm) && Number.isFinite(tam);
    const Ts = hasMeas ? (tsm - tam) + amb : NaN;                                  // Ts = (Ts측정 − Ta측정) + 주변온도
    const red = Number.isFinite(Ts) && Number.isFinite(Tmax) && Ts > Tmax;         // 계산된 Ts > Tmax → 빨간색
    const out = { Ts, hasMeas, red, dT: NaN, hours: NaN, years: NaN, calcOK: false };
    if (!(posOK(Io) && posOK(Fs) && posOK(Lo) && Number.isFinite(Ix))) return out; // Io, Fs, Lo 확인 필요
    out.dT = 5 * Math.pow(Ix / (Io * Fs), 2);
    if (!Number.isFinite(out.dT)) return out;
    out.calcOK = true;
    if (hasMeas) { out.hours = Lo * Math.pow(2, (BASE - Ts) / 10) * Math.pow(2, (5 - out.dT) / 5); out.years = out.hours / HPY; }
    return out;
  }

  window.renderCapLife = function (main) {
    let S; try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
    if (!S || typeof S !== "object" || !Array.isArray(S.rows)) S = fresh();
    if (!S.rows.length) S.rows.push(blankRow());
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 저장소 사용 불가 */ } };
    const rows = S.rows;

    main.append(el("h1", {}, "캐패시터 수명 계산"));

    /* ---- 1. 행 추가(1개) + CSV ---- */
    const addBtn = el("button", { class: "chip primary", type: "button" }, "＋ 행 추가");
    const csvBtn = el("button", { class: "chip", type: "button" }, "⬇ CSV 내보내기");
    main.append(el("div", { class: "card captop" },
      el("span", { class: "u" }, "행 추가·삭제는 Ref.No 측정값 / 25℃ / 40℃ 세 표에 동시에 적용됩니다"),
      el("span", { class: "spacer" }), addBtn, csvBtn));

    /* ---- 2. Ref.No 측정값 ---- */
    const bodyM = el("tbody");
    main.append(el("div", { class: "card" }, el("h2", {}, "Ref.No 측정값"),
      el("div", { class: "capscroll capscroll-meas" }, el("table", { class: "captbl capmeas" }, el("thead", {}, el("tr", {}, ...["Ref.No", "Ts 측정값 (℃)", "Ta 측정값 (℃)", ""].map(t => el("th", {}, t)))), bodyM)),
      el("div", { class: "u capnote" }, "같은 행 번호끼리 아래 25℃ / 40℃ 표와 연결됩니다. Ts = (Ts 측정값 − Ta 측정값) + 주변온도")));


    /* ---- 변화량 시뮬레이션: 카드 1개, 슬라이더 하나로 25℃·40℃ 동시 계산 (임시 계산 · 위쪽 표 입력값은 바꾸지 않음) ---- */
    delete S.sim;                                              // 이전 버전의 저장값 정리
    const sims = [], simsRefresh = () => sims.forEach(f => f());
    const fm = (x, d) => Number(x.toFixed(d)).toLocaleString("ko-KR", { maximumFractionDigits: d });
    const paintRg = r => { const mn = +r.min || 0, mx = +r.max || 0; r.style.setProperty("--p", (mx > mn ? (r.value - mn) / (mx - mn) * 100 : 0) + "%"); };
    function simCard() {
      const st = { sel: 0, moved: { ix: false, ts: false, lo: false }, v: { ix: 0, ts: 0, lo: 0 }, key: "" };
      const sel = el("select", { class: "date ripsel" });
      const DEF = [["ix", "Ix", "A", 2, 0.01, true], ["ts", "Ts 측정값", "℃", 1, 1, false], ["lo", "Lo", "시간", 0, 100, false]];   // 마지막: 소수 자릿수 고정 표시 여부
      const baseOf = row => ({ ix: num(row.ix), ts: num(row.tsm), lo: num(row.lo) });
      const sliders = DEF.map(([k, label, unit, dec, step, fixed]) => {
        const rg = el("input", { type: "range", min: 0, max: 1, step, value: 0 }), cur = el("b", { class: "simcur" }), diff = el("span", { class: "simdiff" });
        rg.oninput = () => { st.v[k] = +rg.value; st.moved[k] = true; paintRg(rg); compute(); };
        return { k, unit, dec, step, fixed, rg, cur, diff, row: el("div", { class: "sim2row" }, el("label", {}, label + " (" + unit + ")"), rg, cur, diff) };
      });
      const resetBtn = el("button", { class: "chip", type: "button" }, "기준값으로 되돌리기");
      const msg = el("div", { class: "riperr simneed" }, "표에 값을 먼저 입력하세요");
      const colEls = AMB.map(([amb, title]) => {
        const v = () => el("b", {});
        const r = { amb, ts: v(), dt: v(), h2: v(), y2: v(), h1: v(), y1: v(), delta: el("b", { class: "simdelta" }) };
        const line = (name, ...c) => el("div", { class: "simk" }, el("span", { class: "u" }, name), el("span", { class: "simkv" }, ...c));
        r.box = el("div", { class: "simcol" }, el("div", { class: "simcoltitle" }, title),
          line("Ts (℃)", r.ts), line("△T (℃)", r.dt),
          line("변경 후 Life Time", r.h2, " 시간 / ", r.y2, " 년"), line("기준 Life Time", r.h1, " 시간 / ", r.y1, " 년"),
          el("div", { class: "simk delta" }, el("span", { class: "u" }, "변화"), r.delta));
        return r;
      });
      const body = el("div", {}, ...sliders.map(x => x.row), el("div", { class: "simbtn" }, resetBtn), el("div", { class: "simcols" }, ...colEls.map(c => c.box)));
      const rstAll = el("button", { class: "fbtn rbtn", type: "button", title: "Ref.No 선택과 슬라이더를 처음 상태로" }, "↺ Reset");
      const card = el("div", { class: "card" }, el("h2", {}, el("span", { class: "ttl" }, "변화량 시뮬레이션 (25℃ / 40℃ 동시 계산)"), rstAll),
        el("div", { class: "simrow0" }, el("label", {}, "Ref.No 선택"), sel, el("span", { class: "u" }, "임시 계산 — 위쪽 표의 입력값은 바뀌지 않습니다")), msg, body);
      let lastLabels = "";
      const labelOf = (r, i) => (r.ref !== "" ? r.ref : "(Ref.No 없음)") + "  · 행 " + (i + 1);
      const cur = (k, b) => st.moved[k] ? st.v[k] : b[k];                      // 슬라이더를 건드리기 전에는 기준값(선택한 행의 현재 값) 그대로
      function place() {                                                      // 선택한 행의 값으로 슬라이더 범위/위치 설정
        const row = rows[st.sel]; if (!row) return; const b = baseOf(row);
        const R = { ix: [0, Math.max(0, 2 * b.ix)], ts: [b.ts - 20, b.ts + 30], lo: [0, Math.max(0, 2 * b.lo)] };
        sliders.forEach(x => {
          if (![b[x.k]].every(Number.isFinite)) return;
          x.rg.min = R[x.k][0]; x.rg.max = R[x.k][1]; x.rg.step = x.step; x.rg.disabled = R[x.k][1] <= R[x.k][0];
          x.rg.value = st.moved[x.k] ? st.v[x.k] : b[x.k]; paintRg(x.rg);
        });
      }
      function compute() {
        const row = rows[st.sel], b25 = row && calc(row, 25), ok = !!(b25 && b25.calcOK && b25.hasMeas);       // 입력 부족이면 안내만 표시
        msg.hidden = ok; body.hidden = !ok; if (!ok) return;
        const b = baseOf(row), Io = num(row.io), Fs = num(row.fs), Ta = num(row.tam), c = { ix: cur("ix", b), ts: cur("ts", b), lo: cur("lo", b) };
        sliders.forEach(x => {                                                // 현재 값 + 기준값 대비 차이
          const d = c[x.k] - b[x.k], dd = Number(d.toFixed(x.dec)), same = dd === 0;
          const fx = v => x.fixed ? nfmt(v, x.dec) : fm(v, x.dec);
          x.cur.textContent = fx(c[x.k]) + " " + x.unit;
          x.diff.className = "simdiff " + (same ? "flat" : dd > 0 ? "up" : "down");
          x.diff.textContent = same ? "(기준값)" : "(" + (dd > 0 ? "▲ +" : "▼ −") + fx(Math.abs(dd)) + " " + x.unit + ")";
        });
        colEls.forEach(ce => {
          const base = calc(row, ce.amb), Ts = (c.ts - Ta) + ce.amb, dT = 5 * Math.pow(c.ix / (Io * Fs), 2);
          const L2 = c.lo * Math.pow(2, (BASE - Ts) / 10) * Math.pow(2, (5 - dT) / 5), L1 = base.hours, dL = L2 - L1, ok2 = Number.isFinite(L2);
          ce.ts.textContent = nfmt(Ts, 1); ce.dt.textContent = nfmt(dT, 2);
          ce.h2.textContent = ok2 ? nfmt(L2, 0) : CHK; ce.y2.textContent = ok2 ? nfmt(L2 / HPY, 2) : CHK;
          ce.h1.textContent = nfmt(L1, 0); ce.y1.textContent = nfmt(L1 / HPY, 2);
          const same = !ok2 || Math.abs(dL) < 0.5;
          ce.delta.className = "simdelta " + (same ? "flat" : dL > 0 ? "up" : "down");
          ce.delta.textContent = same ? "변화 없음" : (dL > 0 ? "▲ +" : "▼ −") + nfmt(Math.abs(dL), 0) + "시간";
        });
      }
      function refresh() {
        if (st.sel >= rows.length) st.sel = Math.max(0, rows.length - 1);
        const labels = rows.map(labelOf), key = labels.join("\u0001");
        if (key !== lastLabels) { lastLabels = key; sel.innerHTML = ""; labels.forEach((t, i) => sel.append(el("option", { value: String(i) }, t))); }
        sel.value = String(st.sel);
        const row = rows[st.sel], k2 = row ? [st.sel, row.ix, row.tsm, row.lo].join("|") : "";
        if (k2 !== st.key) { st.key = k2; st.moved = { ix: false, ts: false, lo: false }; }       // 선택/기준값이 바뀌면 새 기준 위치에서 다시 시작
        place(); compute();
      }
      sel.onchange = () => { st.sel = parseInt(sel.value, 10) || 0; refresh(); };
      resetBtn.onclick = () => { st.moved = { ix: false, ts: false, lo: false }; place(); compute(); };
      rstAll.onclick = () => { st.sel = 0; st.key = ""; refresh(); };                 // Reset: 첫 번째 행 선택 + 슬라이더 기준 위치
      sims.push(refresh);
      return card;
    }

    /* ---- 3, 4. 주변온도 표 ---- */
    const bodies = {}, formulaBoxes = [];
    AMB.forEach(([amb, title]) => {
      const head1 = el("tr", {}, el("th", { rowspan: "2" }, "Ref.No"), ...INCOLS.map(c => el("th", { rowspan: "2" }, c[1])), el("th", { rowspan: "2" }, "Ts (℃)"), el("th", { rowspan: "2" }, "△T (℃)"), el("th", { colspan: "2" }, "Life Time"), el("th", { rowspan: "2" }, ""));
      const head2 = el("tr", {}, el("th", {}, "시간"), el("th", {}, "년"));
      bodies[amb] = el("tbody");
      const fbox = el("pre", { class: "capformula", hidden: "" });                   // 공식: 기본은 숨김, ƒ(x) 버튼으로 보기
      const fbtn = el("button", { class: "fbtn", type: "button", title: "공식 보기/숨기기", "aria-expanded": "false" }, "ƒ(x)");
      fbtn.onclick = () => { fbox.hidden = !fbox.hidden; fbtn.classList.toggle("on", !fbox.hidden); fbtn.setAttribute("aria-expanded", String(!fbox.hidden)); };
      formulaBoxes.push(() => {
        fbox.textContent = "Ts = (Ts 측정값 − Ta 측정값) + " + amb + "\n△T = 5 × (Ix / (Io × Fs))^2\nLife Time = Lo × 2^((" + BASE + " − Ts) / 10) × 2^((5 − △T) / 5)\n(1년 = 8760시간)";
      });
      main.append(el("div", { class: "card" }, el("h2", {}, el("span", { class: "ttl" }, title + (amb === 40 ? "  (읽기 전용 · 25℃ 표 입력값 자동 복사)" : "  (품명·Tmax·Lo·Size·Io·Ix·Fs 직접 입력)")), fbtn),
        el("div", { class: "capscroll" }, el("table", { class: "captbl" }, el("thead", {}, head1, head2), bodies[amb])), fbox));
    });
    main.append(simCard());                                    // 25℃·40℃ 표 아래: 시뮬레이션 카드 1개
    const setFormulas = () => formulaBoxes.forEach(f => f());
    setFormulas();

    /* ---- 행 그리기 / 갱신 ---- */
    const updaters = [];                                       // 행별 갱신 함수 (세 영역 모두)
    const upd = i => { if (updaters[i]) updaters[i](); simsRefresh(); };
    const updAll = () => { updaters.forEach(f => f()); simsRefresh(); };
    const removeRow = i => { rows.splice(i, 1); if (!rows.length) rows.push(blankRow()); save(); draw(); };   // 세 곳에서 같이 삭제
    const delBtn = i => { const b = el("button", { class: "chip", type: "button", title: "이 행을 세 영역에서 모두 삭제" }, "삭제"); b.onclick = () => removeRow(i); return b; };
    const inp = (row, k, kind, w, onchange, ph) => {
      const e = el("input", { type: kind === "num" ? "number" : "text", value: row[k], style: "width:" + w + "px" });
      if (kind === "num") e.step = "any"; if (ph) e.placeholder = ph;
      e.oninput = () => { row[k] = e.value; save(); onchange(); }; return e;
    };

    function draw() {
      bodyM.innerHTML = ""; bodies[25].innerHTML = ""; bodies[40].innerHTML = ""; updaters.length = 0;
      rows.forEach((row, i) => {
        // 2번 영역: Ref.No / Ts 측정값 / Ta 측정값
        const trM = el("tr", {}, el("td", {}, inp(row, "ref", "text", 110, () => upd(i), "Ref.No")), el("td", {}, inp(row, "tsm", "num", 90, () => upd(i))),
          el("td", {}, inp(row, "tam", "num", 90, () => upd(i))), el("td", {}, delBtn(i)));
        bodyM.append(trM);
        // 3, 4번 영역
        const cells = {};
        AMB.forEach(([amb]) => {
          const tr = el("tr", {}), refTd = el("td", { class: "ro txt" });
          tr.append(refTd);
          const roCells = [];
          INCOLS.forEach(([k, , kind, w]) => {
            if (amb === 25) tr.append(el("td", {}, inp(row, k, kind, w, () => upd(i), k === "size" ? "φ10 × 12.5" : k === "name" ? "품명" : "")));
            else { const td = el("td", { class: "ro" + (kind === "text" ? " txt" : "") }); roCells.push([k, td]); tr.append(td); }
          });
          const tdTs = el("td", { class: "res" }), tdT = el("td", { class: "res" }), tdH = el("td", { class: "res" }), tdY = el("td", { class: "res" });
          tr.append(tdTs, tdT, tdH, tdY, el("td", {}, delBtn(i)));
          bodies[amb].append(tr); cells[amb] = { tr, refTd, roCells, tdTs, tdT, tdH, tdY };
        });
        updaters.push(() => {
          AMB.forEach(([amb]) => {
            const c = cells[amb], r = calc(row, amb);
            c.refTd.textContent = row.ref;                                         // 2번 영역의 Ref.No 를 자동 표시
            c.roCells.forEach(([k, td]) => { td.textContent = row[k]; });          // 40℃ 표: 25℃ 표 입력값 자동 복사
            c.tr.classList.toggle("bad", r.red); c.tr.title = r.red ? "Ts 가 Tmax 보다 큽니다" : "";
            c.tdTs.textContent = r.hasMeas ? nfmt(r.Ts, 1) : MEAS;
            c.tdT.textContent = r.calcOK ? nfmt(r.dT, 2) : CHK;
            c.tdH.textContent = !r.calcOK ? CHK : r.hasMeas ? nfmt(r.hours, 0) : MEAS;
            c.tdY.textContent = !r.calcOK ? CHK : r.hasMeas ? nfmt(r.years, 2) : MEAS;
            [c.tdTs, c.tdT, c.tdH, c.tdY].forEach(td => td.classList.toggle("chk", td.textContent === CHK || td.textContent === MEAS));
          });
        });
      });
      updAll();
    }
    addBtn.onclick = () => { rows.push(blankRow()); save(); draw(); const last = bodyM.querySelector("tr:last-child input"); if (last) last.focus(); };   // 세 영역에 동시에 행 추가
    draw(); simsRefresh();

    /* ---- CSV: 25℃ / 40℃ 결과를 한 파일로 ---- */
    csvBtn.onclick = () => {
      const q = s => { s = String(s); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const head = ["Ref.No", "품명", "Tmax(℃)", "Lo(시간)", "Size(φD×H mm)", "Io(A)", "Ix(A)", "Fs", "Ts 측정값(℃)", "Ta 측정값(℃)", "기준온도(℃)"];
      AMB.forEach(([amb]) => head.push(amb + "℃ Ts(℃)", amb + "℃ △T(℃)", amb + "℃ Life Time(시간)", amb + "℃ Life Time(년)"));
      const lines = [head.map(q).join(",")];
      rows.forEach(row => {
        const line = [row.ref, row.name, row.tmax, row.lo, row.size, row.io, row.ix, row.fs, row.tsm, row.tam, BASE];
        AMB.forEach(([amb]) => {
          const r = calc(row, amb);
          line.push(r.hasMeas ? r.Ts.toFixed(1) : MEAS, r.calcOK ? r.dT.toFixed(3) : CHK, !r.calcOK ? CHK : r.hasMeas ? Math.round(r.hours) : MEAS, !r.calcOK ? CHK : r.hasMeas ? r.years.toFixed(2) : MEAS);
        });
        lines.push(line.map(q).join(","));
      });
      const d = new Date(), stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
      const a = el("a", { href: URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" })), download: "캐패시터수명_" + stamp + ".csv" });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
  };
})();
