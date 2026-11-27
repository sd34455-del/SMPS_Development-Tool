"use strict";
/* =====================================================================
   직·병렬 조합 저항 (nS mP)
   - S : 한 줄(스트링)에 직렬로 연결된 저항 개수,  P : 병렬로 놓인 줄 수   (2S2P, 2S3P, 3S2P …)
   - 줄 합계  R줄(j) = R(j,1) + … + R(j,S)
   - 총 저항  1/R총 = Σ 1/R줄(j)      (모두 같은 R 이면  R총 = S/P · R)
   - 입력 전압 V 를 넣으면 줄 전류 I줄 = V / R줄,  각 저항의 전압 = I줄·R,  전력 = I줄²·R
   ===================================================================== */
(function () {
  const KEY = "smps.rnet", MAX = 8;
  const h = (t, a, ...k) => {
    const e = document.createElement(t);
    for (const x in (a || {})) { if (x === "class") e.className = a[x]; else if (x.startsWith("on")) e[x] = a[x]; else e.setAttribute(x, a[x]); }
    k.flat().forEach(c => e.append(c)); return e;
  };
  const num = s => (s === "" || s === null || s === undefined) ? NaN : parseFloat(s);
  const fresh = () => ({ S: 2, P: 2, R: "1000", V: "12", cells: {} });

  /* 그림: P 줄 × S 개 저항 */
  const hres = (x, y, len) => {
    const a = 8, n = 6, s = (len - 2 * a) / n; let d = `M${x} ${y}L${x + a} ${y}`;
    for (let i = 0; i < n; i++) d += `L${(x + a + s * (i + 0.5)).toFixed(1)} ${y + (i % 2 ? 7 : -7)}`;
    return `<path d="${d}L${x + len - a} ${y}L${x + len} ${y}"/>`;
  };
  function svgFor(S, P) {
    const rl = 44, gap = 12, lead = 14, left = 40, bw = lead * 2 + S * rl + (S - 1) * gap, xr = left + bw, y0 = 44, H = y0 + 40 * (P - 1) + 34, mid = y0 + 20 * (P - 1);
    let s = `<text x="${left}" y="16" class="acc">${S}S${P}P  (직렬 ${S}개 × 병렬 ${P}줄)</text>`;
    s += `<path d="M${left} ${y0}L${left} ${y0 + 40 * (P - 1)}M${xr} ${y0}L${xr} ${y0 + 40 * (P - 1)}"/>`;
    for (let j = 0; j < P; j++) {
      const y = y0 + 40 * j; s += `<path d="M${left} ${y}L${left + lead} ${y}"/>`;
      for (let i = 0; i < S; i++) {
        const x = left + lead + i * (rl + gap);
        s += hres(x, y, rl) + `<text x="${x + rl / 2}" y="${y - 12}" text-anchor="middle">R${j * S + i + 1}</text>`;
        if (i < S - 1) s += `<path d="M${x + rl} ${y}L${x + rl + gap} ${y}"/>`;
      }
      s += `<path d="M${left + lead + S * rl + (S - 1) * gap} ${y}L${xr} ${y}"/>`;
    }
    s += `<path d="M18 ${mid}L${left} ${mid}M${xr} ${mid}L${xr + 22} ${mid}"/><circle class="dot" cx="18" cy="${mid}" r="3"/><circle class="dot" cx="${xr + 22}" cy="${mid}" r="3"/>`;
    s += `<text x="10" y="${mid - 8}">A</text><text x="${xr + 16}" y="${mid - 8}">B</text>`;
    return `<svg class="figsvg" viewBox="0 0 ${xr + 50} ${H}" style="width:${Math.round((xr + 50) * 1.25)}px" xmlns="http://www.w3.org/2000/svg" role="img">${s}</svg>`;
  }

  window.rnetCard = function () {
    let st; try { st = JSON.parse(localStorage.getItem(KEY)); } catch (e) { st = null; }
    if (!st || typeof st !== "object") st = fresh();
    const clampN = v => Math.min(MAX, Math.max(1, Math.round(+v) || 1));
    st.S = clampN(st.S); st.P = clampN(st.P); st.cells = st.cells && typeof st.cells === "object" ? st.cells : {};
    if (st.V === undefined) st.V = "12";
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* 저장소 사용 불가 */ } };

    const card = h("div", { class: "card" });
    const fbtn = h("button", { class: "fbtn", type: "button", title: "공식 보기/숨기기" }, "ƒ(x)");
    const rst = h("button", { class: "fbtn rbtn", type: "button", title: "처음 상태(2S2P)로" }, "↺ Reset");
    const fpre = h("pre", { class: "formula", hidden: "" });
    fpre.textContent = ["R줄(j) = R(j,1) + R(j,2) + … + R(j,S)        (한 줄에 직렬 S개)", "1/R총 = 1/R줄(1) + 1/R줄(2) + … + 1/R줄(P)   (병렬 P줄)",
      "모두 같은 저항 R 이면   R총 = (S / P) · R", "입력 전압 V:   I총 = V / R총,   I줄(j) = V / R줄(j)   (병렬이라 줄마다 전압 V 가 같음)",
      "각 저항:   전류 = 그 줄의 I줄,   전압 = I줄 · R,   소비 전력 = I줄² · R = V저항 · I줄", "※ 개별 칸을 비우면 '공통 저항 R' 값을 사용합니다"].join("\n");
    fbtn.onclick = () => { fpre.hidden = !fpre.hidden; fbtn.classList.toggle("on", !fpre.hidden); };
    card.append(h("h2", {}, h("span", { class: "ttl" }, "직·병렬 조합 저항 (nS mP)"), fbtn, rst), fpre);

    const fig = h("div", { class: "fig" });
    const ins = h("div", { class: "ins" }), outs = h("div", { class: "outs" });
    const gridBox = h("div", { class: "rngrid" }), tabBox = h("div", { class: "rmixtab" });
    card.append(fig, h("div", { class: "cols" }, ins, outs), gridBox, tabBox);

    const field = (label, inp, unit) => h("div", { class: "f" }, h("label", {}, label), inp, h("span", { class: "u" }, unit));
    const inS = h("input", { type: "number", step: "1", min: "1", max: String(MAX) }), inP = h("input", { type: "number", step: "1", min: "1", max: String(MAX) });
    const inR = h("input", { type: "number", step: "any", min: "0" }), inV = h("input", { type: "number", step: "any", min: "0" });
    const presets = h("div", { class: "rnset" }, h("span", { class: "u" }, "빠른 설정"));
    [[2, 2], [2, 3], [3, 2], [3, 3]].forEach(([s, p]) => presets.append(h("button", { class: "chip", type: "button", onclick: () => { st.S = s; st.P = p; sync(); } }, s + "S" + p + "P")));
    ins.append(h("div", { class: "vbox" }, h("div", { class: "lbl" }, "입력 전압  (A–B 단자에 가하는 전압)"), field("입력 전압 V", inV, "V")),
      presets, field("직렬 개수 S (한 줄)", inS, "개"), field("병렬 줄 수 P", inP, "줄"), field("공통 저항 R", inR, "Ω"));

    let cellEls = {};
    function drawGrid() {
      cellEls = {}; gridBox.innerHTML = "";
      const head = h("tr", {}, h("th", {}, "병렬 줄"), ...Array.from({ length: st.S }, (_, i) => h("th", {}, "직렬 " + (i + 1))), h("th", {}, "줄 합계 (Ω)"));
      const body = h("tbody");
      for (let j = 0; j < st.P; j++) {
        const tr = h("tr", {}, h("td", { class: "rlab" }, (j + 1) + "줄"));
        for (let i = 0; i < st.S; i++) {
          const key = j + "_" + i, e = h("input", { type: "number", step: "any", min: "0", value: st.cells[key] === undefined ? "" : st.cells[key] });
          e.oninput = () => { if (e.value === "") delete st.cells[key]; else st.cells[key] = e.value; save(); compute(); };
          cellEls[key] = e; tr.append(h("td", {}, e));
        }
        tr.append(h("td", { class: "rsum" })); body.append(tr);
      }
      gridBox.append(h("div", { class: "lbl" }, "개별 저항값 (선택) — 칸을 비우면 공통 저항 R 사용"), h("div", { class: "capscroll rnscroll" }, h("table", { class: "rntbl rnin" }, h("thead", {}, head), body)));
      placeholders();
    }
    const placeholders = () => Object.values(cellEls).forEach(e => { e.placeholder = inR.value === "" ? "R" : inR.value; });

    function compute() {
      const R = num(inR.value), V = num(inV.value), S = st.S, P = st.P, rows = [], vals = [];
      for (let j = 0; j < P; j++) {
        let sum = 0, ok = true; const rv = [];
        for (let i = 0; i < S; i++) { const raw = st.cells[j + "_" + i], v = (raw === undefined || raw === "") ? R : num(raw); rv.push(v); if (Number.isFinite(v) && v >= 0) sum += v; else ok = false; }
        rows.push(ok ? sum : NaN); vals.push(rv);
      }
      fig.innerHTML = svgFor(S, P);
      [...gridBox.querySelectorAll("tbody tr")].forEach((tr, j) => { const c = tr.querySelector(".rsum"); c.textContent = Number.isFinite(rows[j]) ? fmt(rows[j]) : "—"; });
      outs.innerHTML = ""; tabBox.innerHTML = "";
      const row = (label, val, unit) => outs.append(h("div", { class: "o" }, h("span", {}, label), h("b", {}, val), h("span", { class: "u" }, unit || "")));
      row("구성", S + "S" + P + "P", "");
      if (rows.some(x => !Number.isFinite(x))) { outs.append(h("div", { class: "riperr" }, "⚠ 저항값을 입력하세요 (공통 저항 R 또는 아래 개별 칸)")); return; }
      const total = rows.some(x => x === 0) ? 0 : 1 / rows.reduce((a, x) => a + 1 / x, 0), haveV = V > 0;
      rows.forEach((r, j) => row("줄 " + (j + 1) + " 합계 (직렬)", fmt(r), "Ω"));
      row("총 합성 저항 R총", fmt(total), "Ω");
      const last = outs.lastChild.querySelector("b"); last.title = "클릭: 계산기에 입력"; last.onclick = () => { if (Number.isFinite(total)) insertCalc(String(parseFloat(total.toPrecision(8)))); };
      if (haveV && total > 0) { row("총 전류 I총 = V/R총", fmt(V / total), "A"); row("총 소비 전력 P = V²/R총", fmt(V * V / total), "W"); }
      else if (haveV) outs.append(h("div", { class: "riperr" }, "⚠ 합성 저항이 0 Ω (단락) 이라 전류를 계산할 수 없습니다"));
      else outs.append(h("div", { class: "hint" }, "입력 전압을 넣으면 총 전류·전력과 각 저항의 전압·전류·소비 전력이 계산됩니다."));
      outs.append(h("div", { class: "hint" }, "결과 값을 클릭하면 계산기에 입력됩니다."));

      /* 각 저항의 전압 · 전류 · 소비 전력 (같은 줄의 저항은 전류가 같음) */
      const body = h("tbody"), cell = (x, ok) => h("td", {}, ok && Number.isFinite(x) ? fmt(x) : "—");
      let sumP = 0;
      for (let j = 0; j < P; j++) {
        const Iline = haveV && rows[j] > 0 ? V / rows[j] : NaN;
        for (let i = 0; i < S; i++) {
          const r = vals[j][i], ok = Number.isFinite(Iline) && haveV && total > 0, Vr = ok ? Iline * r : NaN, Pr = ok ? Iline * Iline * r : NaN;
          if (ok) sumP += Pr;
          body.append(h("tr", {}, h("td", { class: "rlab" }, "R" + (j * S + i + 1)), h("td", { class: "rlab" }, (j + 1) + "줄"), cell(r, true), cell(Vr, ok), cell(Iline, ok), cell(Pr, ok)));
        }
      }
      if (haveV && total > 0) body.append(h("tr", { class: "rtot" }, h("td", { class: "rlab" }, "전체"), h("td", { class: "rlab" }, "A–B"), cell(total, true), cell(V, true), cell(V / total, true), cell(sumP, true)));
      tabBox.append(h("div", { class: "lbl" }, "각 저항의 전압 · 전류 · 소비 전력" + (haveV ? "   (입력 전압 " + fmt(V) + " V 기준)" : "")),
        h("div", { class: "capscroll rnscroll" }, h("table", { class: "rntbl" }, h("thead", {}, h("tr", {}, ...["저항", "줄", "저항값 (Ω)", "전압 (V)", "전류 (A)", "소비 전력 (W)"].map(t => h("th", {}, t)))), body)),
        h("div", { class: "hint" }, "같은 줄(직렬)의 저항은 전류가 같고 전압이 저항값에 비례해 나뉩니다. 줄끼리(병렬)는 전압이 모두 입력 전압과 같습니다. 각 저항의 소비 전력을 모두 더하면 총 소비 전력과 같습니다."));
    }

    function sync() {                                             // 상태 → 입력칸 반영 후 다시 그리기
      inS.value = st.S; inP.value = st.P; inR.value = st.R; inV.value = st.V; save(); drawGrid(); compute();
    }
    const onCount = (inp, key) => () => { const v = parseInt(inp.value, 10); if (Number.isFinite(v) && v >= 1 && v <= MAX) { st[key] = v; save(); drawGrid(); compute(); } };
    inS.oninput = onCount(inS, "S"); inP.oninput = onCount(inP, "P");
    inS.onchange = () => { inS.value = st.S; }; inP.onchange = () => { inP.value = st.P; };      // 범위 밖/빈 값은 이전 값으로 되돌림
    inR.oninput = () => { st.R = inR.value; save(); placeholders(); compute(); };
    inV.oninput = () => { st.V = inV.value; save(); compute(); };
    rst.onclick = () => { st = fresh(); sync(); };
    sync();
    return card;
  };
})();
