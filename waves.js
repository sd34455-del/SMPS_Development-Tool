"use strict";
/* =====================================================================
   토폴로지별 파형 (이상 소자 가정, 입력값으로 실제 수치를 계산해 그린다)
   - 파형 아래 입력값을 바꾸면 D, 리플, 동작 모드(CCM/DCM) 등이 다시 계산되어 파형이 바뀐다.
   - 정류 방식: 다이오드 / 동기정류 FET(다이오드 에뮬레이션) / 동기정류 FET(강제 CCM)
   - FET / 다이오드가 2개 이상이면 소자별 파형을 모두 만든다. 파형 이름 앞 체크박스(VIEW)로 보일 파형을 고른다.
   - 세트: { name, inputs:[[id,라벨,단위,기본값]], rects, build(P)→{span,unit,period,traces,info}, note }
   ===================================================================== */
(function () {
  const PI = Math.PI, VB = 0.7;                       // VB: 동기정류 FET 바디 다이오드 전압(데드타임 구간)
  const C = { b: "#2f81f7", r: "#e5534b", g: "#2da44e", a: "#d29922", p: "#a371f7", c: "#1fb6c1" };
  const h = (t, a, ...k) => {
    const e = document.createElement(t);
    for (const x in (a || {})) { if (x === "class") e.className = a[x]; else if (x.startsWith("on")) e[x] = a[x]; else e.setAttribute(x, a[x]); }
    k.flat().forEach(c => e.append(c)); return e;
  };
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const nf = x => { if (typeof x === "string") return x; if (!isFinite(x)) return "—"; const a = Math.abs(x); if (a === 0) return "0"; if (a >= 100) return x.toFixed(0); if (a >= 10) return x.toFixed(1); if (a >= 1) return x.toFixed(2); return x.toPrecision(2); };
  const sq = x => x * x;
  const mod = (t, T) => ((t % T) + T) % T;
  const pwl = (pts, T) => t => {                       // 주기 구간선형 함수
    const p = mod(t, T);
    for (let i = 1; i < pts.length; i++) if (p <= pts[i][0]) { const [t0, y0] = pts[i - 1], [t1, y1] = pts[i]; return t1 === t0 ? y1 : y0 + (y1 - y0) * (p - t0) / (t1 - t0); }
    return pts[pts.length - 1][1];
  };
  const mean = (f, T, N = 1500) => { let s = 0; for (let k = 0; k < N; k++) s += f(T * (k + 0.5) / N); return s / N; };
  const tr = (name, sub, color, f, levels, extra) => Object.assign({ name, sub, color, f, levels: levels || [] }, extra || {});
  const G = 10;                                         // 게이트 구동 전압 표시값

  const RECT3 = [["diode", "다이오드"], ["sr_de", "동기정류 FET (다이오드 에뮬레이션)"], ["sr_fccm", "동기정류 FET (강제 CCM · 역전류 허용)"]];
  const RECT2 = [["diode", "다이오드"], ["sr", "동기정류 FET"]];
  const RIN = [["Vf", "다이오드 Vf", "V", 0.5], ["Rds", "SR FET Rds(on)", "mΩ", 5], ["td", "SR 데드타임", "ns", 80]];
  const isSR = P => P.rect !== "diode";
  const drop = (P, I) => isSR(P) ? P.Rds / 1000 * I : P.Vf;           // 정류 소자 도통 전압강하

  /* FET 1개의 게이트/Vds/전류 파형 3개 */
  const fet = (n, color, gate, vds, id, lv) => [
    tr("Vgs " + n + " [V]", "게이트 구동", color, t => gate(t) ? G : 0, [[G, "10V"]]),
    tr("Vds " + n + " [V]", "드레인-소스 전압", color, vds, lv || []),
    tr("Id " + n + " [A]", "드레인 전류", color, id)];
  /* 정류 소자 1개(다이오드 또는 SR FET)의 전압/전류/게이트 */
  const dev = (P, k, color, vka, i, gate, lv) => [
    tr((isSR(P) ? "Vds SR" : "Vka D") + k + " [V]", isSR(P) ? "SR FET 전압" : "다이오드 역전압(Vka)", color, vka, lv || []),
    tr((isSR(P) ? "I SR" : "I D") + k + " [A]", isSR(P) ? "SR FET 전류" : "다이오드 전류", color, i),
    ...(isSR(P) ? [tr("Vgs SR" + k + " [V]", "SR 게이트 구동", color, t => gate(t) ? G : 0, [[G, "10V"]])] : [])];

  /* ---------- 인덕터 코어 (Buck / Boost / Buck-Boost / Flyback / 출력 인덕터 공통) ----------
     Von: ON 구간 인덕터 인가전압, Voff: OFF 구간 (양수), L[µH], T[µs]
     supply: 'always' = 평균 인덕터 전류 = Iload (Buck류), 'off' = OFF 구간에만 부하 공급 (Boost류) */
  function ind({ Von, Voff, L, T, Iload, supply, rect, td }) {
    if (!(Von > 0) || !(Voff > 0) || !(L > 0) || !(T > 0)) throw new Error("입력값 범위를 확인하세요 (전압 조건 또는 L 이 맞지 않음)");
    const a = Von / L, b = Voff / L;
    let D = Voff / (Von + Voff), mode = "CCM", IL = supply === "always" ? Iload : Iload / (1 - D);
    let dI = a * D * T, valley = IL - dI / 2, peak = IL + dI / 2, D2 = 1 - D;
    if (valley < 0 && rect !== "sr_fccm") {
      mode = "DCM";
      D = supply === "always" ? Math.sqrt(2 * Iload / (a * T * (1 + a / b))) : Math.sqrt(2 * Iload * b / (a * a * T));
      D = Math.min(D, 1 / (1 + a / b)); D2 = a * D / b; peak = a * D * T; valley = 0; dI = peak; IL = Iload;
    } else if (valley < 0) mode = "강제 CCM (역전류)";
    const sr = rect !== "diode", tdf = sr ? Math.min(td / 1000 / T, 0.05) : 0, dcm = mode === "DCM";
    const il = dcm ? pwl([[0, 0], [D * T, peak], [(D + D2) * T, 0], [T, 0]], T) : pwl([[0, valley], [D * T, peak], [T, valley]], T);
    const typeAt = t => {
      const p = mod(t, T) / T;
      if (p < D) return "on";
      if (!sr) return dcm && p >= D + D2 ? "idle" : "cond";
      if (p < D + tdf) return "dead";
      if (dcm) return p < D + D2 ? "cond" : "idle";
      return p >= 1 - tdf ? "dead" : "cond";
    };
    return { mode, D, D2, peak, valley, IL, dI, il, typeAt, T, dcm };
  }
  // 정류 소자 도통 손실 [W] (count: 소자 수)
  function rectLoss(P, core, irect, count = 1) {
    const T = core.T;
    if (!isSR(P)) return P.Vf * mean(irect, T) * count;
    return (P.Rds / 1000 * mean(t => sq(irect(t)), T) + VB * mean(t => core.typeAt(t) === "dead" ? Math.abs(irect(t)) : 0, T)) * count;
  }
  const modeInfo = c => ["동작 모드", c.mode, "", c.mode !== "CCM" && c.mode !== "DCM"];
  const common = (c, loss) => [
    modeInfo(c), ["듀티 D", c.D, ""], ["ΔIL (리플)", c.dI, "A"], ["인덕터 피크", c.peak, "A"], ["인덕터 밸리", c.valley, "A", c.valley < 0],
    ["정류 소자 도통 손실", loss, "W"]];
  const stdRect = (core, scale = 1) => ({ irect: t => { const k = core.typeAt(t); return k === "cond" || k === "dead" ? scale * core.il(t) : 0; }, gate: t => core.typeAt(t) === "cond" });
  const stdSpan = T => ({ span: 2 * T, unit: "µs", period: T });

  /* ---------- Buck ---------- */
  function buckB(P) {
    const T = 1000 / P.f, Vd = drop(P, P.Io);
    if (P.Vin <= P.Vo) throw new Error("Vin 이 Vo 보다 커야 Buck 동작이 가능합니다");
    const c = ind({ Von: P.Vin - P.Vo, Voff: P.Vo + Vd, L: P.L, T, Iload: P.Io, supply: "always", rect: P.rect, td: P.td });
    const lv = { on: P.Vin, cond: -Vd, dead: -VB, idle: P.Vo }, r = stdRect(c), on = t => c.typeAt(t) === "on", vsw = t => lv[c.typeAt(t)];
    return Object.assign(stdSpan(T), { traces: [
      ...fet("Q1", C.b, on, t => P.Vin - vsw(t), t => on(t) ? c.il(t) : 0, [[P.Vin, "Vin"]]),
      ...dev(P, "", C.a, vsw, r.irect, r.gate, [[P.Vin, "Vin"], [P.Vo, "Vo"]]),
      tr("IL [A]", "인덕터 전류", C.g, c.il, c.dcm ? [] : [[P.Io, "Io"]])],
      info: common(c, rectLoss(P, c, r.irect)) });
  }
  /* ---------- Boost ---------- */
  function boostB(P) {
    const T = 1000 / P.f, Vd = drop(P, P.Io * P.Vo / P.Vin);
    if (P.Vo + Vd <= P.Vin) throw new Error("Vo 가 Vin 보다 커야 Boost 동작이 가능합니다");
    const c = ind({ Von: P.Vin, Voff: P.Vo + Vd - P.Vin, L: P.L, T, Iload: P.Io, supply: "off", rect: P.rect, td: P.td });
    const lv = { on: 0, cond: P.Vo + Vd, dead: P.Vo + VB, idle: P.Vin }, r = stdRect(c), on = t => c.typeAt(t) === "on", vsw = t => lv[c.typeAt(t)];
    return Object.assign(stdSpan(T), { traces: [
      ...fet("Q1", C.b, on, vsw, t => on(t) ? c.il(t) : 0, [[P.Vo, "Vo"], [P.Vin, "Vin"]]),
      ...dev(P, "", C.a, t => P.Vo - vsw(t), r.irect, r.gate, [[P.Vo, "Vo"]]),
      tr("IL [A]", "인덕터(입력) 전류", C.g, c.il)],
      info: common(c, rectLoss(P, c, r.irect)) });
  }
  /* ---------- Buck-Boost (단일 인덕터) ---------- */
  function bbB(P) {
    const T = 1000 / P.f, Vd = drop(P, P.Io * (1 + P.Vo / P.Vin));
    const c = ind({ Von: P.Vin, Voff: P.Vo + Vd, L: P.L, T, Iload: P.Io, supply: "off", rect: P.rect, td: P.td });
    const lv = { on: P.Vin, cond: -(P.Vo + Vd), dead: -(P.Vo + VB), idle: 0 }, r = stdRect(c), on = t => c.typeAt(t) === "on", vl = t => lv[c.typeAt(t)];
    return Object.assign(stdSpan(T), { traces: [
      ...fet("Q1", C.b, on, t => P.Vin - vl(t), t => on(t) ? c.il(t) : 0, [[P.Vin + P.Vo + Vd, "Vin+Vo"]]),
      tr("VL [V]", "인덕터 전압", C.c, vl, [[P.Vin, "+Vin"], [-(P.Vo + Vd), "−(Vo+Vd)"]]),
      ...dev(P, "", C.a, t => vl(t) + P.Vo, r.irect, r.gate, [[P.Vin + P.Vo, "Vin+Vo"]]),
      tr("IL [A]", "인덕터 전류", C.g, c.il)],
      info: common(c, rectLoss(P, c, r.irect)) });
  }
  /* ---------- Flyback ---------- */
  function fbB(P) {
    const T = 1000 / P.f, Vd = drop(P, P.Io), n = P.n;
    const c = ind({ Von: P.Vin, Voff: n * (P.Vo + Vd), L: P.L, T, Iload: P.Io / n, supply: "off", rect: P.rect, td: P.td });
    const lv = { on: 0, cond: P.Vin + n * (P.Vo + Vd), dead: P.Vin + n * (P.Vo + VB), idle: P.Vin };
    const lvs = { on: P.Vin / n + P.Vo, cond: -Vd, dead: -VB, idle: P.Vo };
    const isec = t => { const k = c.typeAt(t); return k === "cond" || k === "dead" ? n * c.il(t) : 0; }, gate = t => c.typeAt(t) === "cond", on = t => c.typeAt(t) === "on";
    return Object.assign(stdSpan(T), { traces: [
      ...fet("Q1", C.b, on, t => lv[c.typeAt(t)], t => on(t) ? c.il(t) : 0, [[P.Vin, "Vin"], [P.Vin + n * (P.Vo + Vd), "Vin+Vor"]]),
      ...dev(P, "", C.a, t => lvs[c.typeAt(t)], isec, gate, [[P.Vin / n + P.Vo, "Vin/n+Vo"]])],
      info: [modeInfo(c), ["듀티 D", c.D, ""], ["반사전압 Vor", n * (P.Vo + Vd), "V"], ["1차 피크", c.peak, "A"], ["1차 밸리", c.valley, "A", c.valley < 0],
        ["2차 피크", n * c.peak, "A"], ["정류 소자 도통 손실", rectLoss(P, c, isec), "W"]] });
  }

  /* ---------- 2차측 정류 + 출력 인덕터 (Forward 계열) ---------- */
  function secBuck(P, Vsec, Tp) {
    const Vd = drop(P, P.Io);
    if (Vsec <= P.Vo + Vd) throw new Error("2차 전압(Vin·Ns/Np)이 Vo 보다 커야 합니다 (권선비/입력 확인)");
    return { c: ind({ Von: Vsec - Vd - P.Vo, Voff: P.Vo + Vd, L: P.L, T: Tp, Iload: P.Io, supply: "always", rect: P.rect, td: P.td }), Vd };
  }
  // D1: 정류(ON 구간 도통), D2: 환류. vpri(t): 1차 전압 → Vka(D1) = Vrect − ns·Vpri
  const secTraces = (P, c, Vsec, Vd, vpri) => {
    const lv = { on: Vsec - Vd, cond: -Vd, dead: -VB, idle: P.Vo }, r = stdRect(c), vr = t => lv[c.typeAt(t)], on = t => c.typeAt(t) === "on";
    return [
      ...dev(P, "1", C.g, t => vr(t) - P.ns * vpri(t), t => on(t) ? c.il(t) : 0, t => on(t), [[Vsec, "Vsec"]]),
      ...dev(P, "2", C.a, vr, r.irect, r.gate, [[Vsec, "Vsec"], [P.Vo, "Vo"]]),
      tr("IL [A]", "출력 인덕터 전류", C.r, c.il, c.dcm ? [] : [[P.Io, "Io"]])];
  };
  const fwdInfo = (c, P, extra) => [modeInfo(c), ["듀티 D", c.D, ""], ["ΔIL (리플)", c.dI, "A"], ["인덕터 피크", c.peak, "A"], ["인덕터 밸리", c.valley, "A", c.valley < 0],
    ...extra, ["환류 소자(D2/SR2) 도통 손실", rectLoss(P, c, stdRect(c).irect), "W"]];
  const FWIN = [["Vin", "입력 전압", "V", 48], ["ns", "권선비 Ns/Np", "", 0.4], ["Vo", "출력 전압", "V", 12], ["Io", "출력 전류", "A", 10], ["f", "fsw", "kHz", 200], ["L", "출력 인덕터 Lo", "µH", 10], ["Lm", "자화 인덕턴스 Lm", "µH", 500], ...RIN];

  function fwB(P) {
    const T = 1000 / P.f, Vsec = P.Vin * P.ns, { c, Vd } = secBuck(P, Vsec, T), D = c.D, Im = P.Vin * D * T / P.Lm;
    const ph = t => { const p = mod(t, T) / T; return p < D ? 0 : p < 2 * D ? 1 : 2; };
    const im = t => { const p = mod(t, T) / T, s = ph(t); return s === 0 ? Im * p / D : s === 1 ? Im * (1 - (p - D) / D) : 0; };
    const vpri = t => [P.Vin, -P.Vin, 0][ph(t)], on = t => c.typeAt(t) === "on", ip = t => on(t) ? P.ns * c.il(t) + im(t) : 0;
    return Object.assign(stdSpan(T), { traces: [
      ...fet("Q1", C.b, on, t => [0, 2 * P.Vin, P.Vin][ph(t)], ip, [[2 * P.Vin, "2Vin"], [P.Vin, "Vin"]]),
      tr("Vpri [V]", "트랜스 1차 전압", C.c, vpri, [[P.Vin, "+Vin"], [-P.Vin, "−Vin"]]),
      tr("Im [A]", "자화 전류 (리셋 1:1)", C.p, im), ...secTraces(P, c, Vsec, Vd, vpri)],
      info: fwdInfo(c, P, [["자화 피크 Im", Im, "A"], ["리셋 조건 D ≤ 0.5", D <= 0.5 ? "OK" : "초과(포화 위험)", "", D > 0.5], ["Vds 최대", 2 * P.Vin, "V"]]) });
  }
  function tsB(P) {
    const T = 1000 / P.f, Vsec = P.Vin * P.ns, { c, Vd } = secBuck(P, Vsec, T), D = c.D, Im = P.Vin * D * T / P.Lm;
    const ph = t => { const p = mod(t, T) / T; return p < D ? 0 : p < 2 * D ? 1 : 2; };
    const im = t => { const p = mod(t, T) / T, s = ph(t); return s === 0 ? Im * p / D : s === 1 ? Im * (1 - (p - D) / D) : 0; };
    const vpri = t => [P.Vin, -P.Vin, 0][ph(t)], on = t => c.typeAt(t) === "on", ip = t => on(t) ? P.ns * c.il(t) + im(t) : 0;
    const vds = t => [0, P.Vin, P.Vin / 2][ph(t)], lvl = [[P.Vin, "Vin"], [P.Vin / 2, "Vin/2"]];
    return Object.assign(stdSpan(T), { traces: [
      ...fet("Q1 (상측)", C.b, on, vds, ip, lvl), ...fet("Q2 (하측)", C.c, on, vds, ip, lvl),
      tr("I Dc1,Dc2 [A]", "클램프 다이오드 전류 (리셋 구간, 각각)", C.r, t => ph(t) === 1 ? im(t) : 0),
      tr("Vpri [V]", "트랜스 1차 전압", C.p, vpri, [[P.Vin, "+Vin"], [-P.Vin, "−Vin"]]),
      tr("Im [A]", "자화 전류", C.a, im), ...secTraces(P, c, Vsec, Vd, vpri)],
      info: fwdInfo(c, P, [["자화 피크 Im", Im, "A"], ["리셋 조건 D ≤ 0.5", D <= 0.5 ? "OK" : "초과(리셋 불가)", "", D > 0.5], ["스위치 전압", P.Vin, "V"]]) });
  }
  function acfB(P) {
    const T = 1000 / P.f, Vsec = P.Vin * P.ns, { c, Vd } = secBuck(P, Vsec, T), D = c.D;
    if (D >= 0.95) throw new Error("듀티가 너무 큽니다 (권선비 Ns/Np 를 키우세요)");
    const Vc = P.Vin * D / (1 - D), Ipp = P.Vin * D * T / P.Lm, im = pwl([[0, -Ipp / 2], [D * T, Ipp / 2], [T, -Ipp / 2]], T);
    const on = t => c.typeAt(t) === "on", vpri = t => on(t) ? P.Vin : -Vc;
    return Object.assign(stdSpan(T), { traces: [
      ...fet("Q1 (메인)", C.b, on, t => on(t) ? 0 : P.Vin + Vc, t => on(t) ? P.ns * c.il(t) + im(t) : 0, [[P.Vin + Vc, "Vin+Vc"]]),
      ...fet("Q2 (클램프)", C.c, t => !on(t), t => on(t) ? Vc : 0, t => on(t) ? 0 : im(t), [[Vc, "Vc"]]),
      tr("Vpri [V]", "트랜스 1차 전압", C.p, vpri, [[P.Vin, "+Vin"], [-Vc, "−Vc"]]),
      tr("Ip [A]", "1차 전류", C.r, t => on(t) ? P.ns * c.il(t) + im(t) : im(t)),
      tr("Im [A]", "자화(클램프) 전류", C.a, im, [[Ipp / 2, "+Im"], [-Ipp / 2, "−Im"]]), ...secTraces(P, c, Vsec, Vd, vpri)],
      info: fwdInfo(c, P, [["클램프 전압 Vc", Vc, "V"], ["자화 전류 p-p", Ipp, "A"], ["Vds 최대", P.Vin + Vc, "V"]]) });
  }

  /* ---------- 하프 / 풀브리지 / PSFB ---------- */
  function bridgeB(kind) {
    return P => {
      const T = 1000 / P.f, Tc = T / 2, Vp = kind === "hb" ? P.Vin / 2 : P.Vin, Vsec = Vp * P.ns, { c, Vd } = secBuck(P, Vsec, Tc), De = c.D;
      let tcm = 0, wv = De * Tc, dD = 0;
      if (kind === "ps") { const Ip = P.ns * c.peak; tcm = 2 * P.Llk * Ip / P.Vin; dD = 4 * P.Llk * P.f / 1000 * Ip / P.Vin; wv = De * Tc + tcm; }
      if (wv >= Tc) throw new Error("필요한 유효 듀티가 100%를 넘습니다 (입력 전압/권선비 확인)");
      const ph = t => mod(t, T), u = t => t - tcm, first = t => ph(u(t)) < Tc;
      const lv = { on: Vsec - Vd, cond: -Vd, dead: -VB, idle: P.Vo }, cu = t => c.typeAt(u(t)), ilu = t => c.il(u(t)), vr = t => lv[cu(t)];
      const fc = k => k === "cond" || k === "dead";
      const id1 = t => { const k = cu(t), i = ilu(t); return first(t) ? (k === "on" ? i : fc(k) ? i / 2 : 0) : (fc(k) ? i / 2 : 0); };
      const id2 = t => { const k = cu(t), i = ilu(t); return !first(t) ? (k === "on" ? i : fc(k) ? i / 2 : 0) : (fc(k) ? i / 2 : 0); };
      const g1 = t => { const k = cu(t); return first(t) ? (k === "on" || k === "cond") : k === "cond"; };
      const g2 = t => { const k = cu(t); return !first(t) ? (k === "on" || k === "cond") : k === "cond"; };
      const vk1 = t => { const k = cu(t); return k === "on" ? (first(t) ? -Vd : 2 * Vsec - Vd) : k === "cond" ? -Vd : k === "dead" ? -VB : P.Vo; };
      const vk2 = t => { const k = cu(t); return k === "on" ? (!first(t) ? -Vd : 2 * Vsec - Vd) : k === "cond" ? -Vd : k === "dead" ? -VB : P.Vo; };
      const sec = [
        tr("Vrect [V]", "정류 후(LC 입력) 전압", C.p, vr, [[Vsec, "Vsec"], [P.Vo, "Vo"]]),
        ...dev(P, "1", C.g, vk1, id1, g1, [[2 * Vsec - Vd, "2Vsec"]]), ...dev(P, "2", C.a, vk2, id2, g2, [[2 * Vsec - Vd, "2Vsec"]]),
        tr("IL [A]", "출력 인덕터 (리플 주파수 2f)", C.r, ilu, c.dcm ? [] : [[P.Io, "Io"]])];
      let head;
      if (kind === "ps") {
        const Va = t => ph(t) < Tc, Vb = t => mod(t - wv, T) < Tc;
        const vv = Math.min(wv - tcm, Tc - tcm - 1e-6), H = P.ns * c.il(Math.max(0, vv));
        const half = tt => tt < tcm ? -H + (P.ns * c.il(0) + H) * tt / Math.max(tcm, 1e-9) : tt < wv ? P.ns * c.il(tt - tcm) : H;
        const ip = t => { const p = ph(t); return p < Tc ? half(p) : -half(p - Tc); };
        const vA = t => Va(t) ? P.Vin : 0, vBn = t => Vb(t) ? P.Vin : 0, L = [[P.Vin, "Vin"]];
        head = [
          tr("Va [V]", "선행 레그 노드", C.p, vA, L), tr("Vb [V]", "지연 레그 노드 (φ 이동)", C.c, vBn, L),
          tr("Vab [V]", "트랜스 1차 전압", C.b, t => vA(t) - vBn(t), [[P.Vin, "+Vin"], [-P.Vin, "−Vin"]]),
          tr("Ip [A]", "1차 전류 (순환 포함)", C.r, ip),
          ...fet("Q1 (선행 상측)", C.b, Va, t => P.Vin - vA(t), t => Va(t) ? ip(t) : 0, L),
          ...fet("Q2 (선행 하측)", C.c, t => !Va(t), vA, t => Va(t) ? 0 : -ip(t), L),
          ...fet("Q3 (지연 상측)", C.g, Vb, t => P.Vin - vBn(t), t => Vb(t) ? -ip(t) : 0, L),
          ...fet("Q4 (지연 하측)", C.a, t => !Vb(t), vBn, t => Vb(t) ? 0 : ip(t), L)];
      } else {
        const w1 = t => ph(t) < De * Tc, w2 = t => ph(t) >= Tc && ph(t) < Tc + De * Tc;
        const ip = t => (w1(t) || w2(t)) ? (w1(t) ? 1 : -1) * P.ns * c.il(t) : 0;
        const A = Vp, vdsA = t => w1(t) ? 0 : w2(t) ? P.Vin : P.Vin / 2, vdsB = t => w1(t) ? P.Vin : w2(t) ? 0 : P.Vin / 2, L = [[P.Vin, "Vin"], [P.Vin / 2, "Vin/2"]];
        if (kind === "hb") head = [
          tr("Vpri [V]", "트랜스 1차 전압", C.b, t => w1(t) ? A : w2(t) ? -A : 0, [[A, "+Vin/2"], [-A, "−Vin/2"]]), tr("Ip [A]", "1차 전류", C.r, ip),
          ...fet("Q1 (상측)", C.b, w1, vdsA, t => w1(t) ? ip(t) : 0, L), ...fet("Q2 (하측)", C.c, w2, vdsB, t => w2(t) ? -ip(t) : 0, L)];
        else head = [
          tr("Vpri [V]", "트랜스 1차 전압", C.b, t => w1(t) ? A : w2(t) ? -A : 0, [[A, "+Vin"], [-A, "−Vin"]]), tr("Ip [A]", "1차 전류", C.r, ip),
          ...fet("Q1", C.b, w1, vdsA, t => w1(t) ? ip(t) : 0, L), ...fet("Q2", C.c, w2, vdsB, t => w2(t) ? -ip(t) : 0, L),
          ...fet("Q3", C.g, w2, vdsB, t => w2(t) ? -ip(t) : 0, L), ...fet("Q4", C.a, w1, vdsA, t => w1(t) ? ip(t) : 0, L)];
      }
      const loss = rectLoss(P, c, t => { const k = c.typeAt(t), i = c.il(t); return k === "on" ? i : fc(k) ? i / 2 : 0; }, 2);
      const info = [modeInfo(c), ["유효 듀티 Deff (반주기 대비)", De, ""], ["ΔIL (리플)", c.dI, "A"], ["인덕터 피크", c.peak, "A"], ["인덕터 밸리", c.valley, "A", c.valley < 0],
        ["정류 소자 도통 손실(2개 합)", loss, "W"]];
      if (kind === "ps") info.push(["위상천이 φ (주기 대비)", wv / T, ""], ["전환 시간 tc", tcm, "µs"], ["듀티 손실 ΔD", dD, "", dD > 0.15]);
      else info.push(["스위치당 듀티 D (주기 대비)", De / 2, ""]);
      return Object.assign(stdSpan(T), { traces: [...head, ...sec], info });
    };
  }
  const BRIN = [["Vin", "입력 전압", "V", 380], ["ns", "권선비 Ns/Np (한쪽 권선)", "", 0.1], ["Vo", "출력 전압", "V", 12], ["Io", "출력 전류", "A", 20], ["f", "fsw", "kHz", 100], ["L", "출력 인덕터 Lo", "µH", 4], ...RIN];

  /* ---------- LLC ---------- */
  function llcB(P) {
    const Lr = P.Lr * 1e-6, Cr = P.Cr * 1e-9, fr = 1 / (2 * PI * Math.sqrt(Lr * Cr)) / 1e3;
    const sr = P.rect !== "diode", Vd = sr ? P.Rds / 1000 * P.Io : P.Vf, Ro = P.Vo / P.Io, Rac = 8 * sq(P.n) * Ro / sq(PI), Q = Math.sqrt(Lr / Cr) / Rac, Ln = P.Lm / P.Lr;
    const Mf = x => 1 / Math.sqrt(sq(1 + 1 / Ln - 1 / (Ln * x * x)) + sq(Q) * sq(x - 1 / x));
    const Vin = P.Vin, Mreq = 2 * P.n * (P.Vo + Vd) / Vin;
    if (!(Vin > 0)) throw new Error("입력 전압을 확인하세요");
    let fn;
    if (P.fs > 0) fn = P.fs / fr;                                   // fs 직접 지정
    else {                                                           // fs = 0 : Vin 에 필요한 이득을 만드는 fs 를 자동 산출
      let found = NaN, Mmax = 0;
      for (let x = 3; x >= 0.2; x -= 0.002) {
        const m = Mf(x); Mmax = Math.max(Mmax, m);
        if (isNaN(found) && m >= Mreq) { let lo = x, hi = x + 0.002; for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (Mf(mid) >= Mreq) lo = mid; else hi = mid; } found = (lo + hi) / 2; }
      }
      if (isNaN(found)) throw new Error(`Vin ${nf(Vin)}V 에서는 필요한 이득 M=${nf(Mreq)} 을 만들 수 없습니다 (이 Lr/Cr/Lm/부하의 최대 이득 ${nf(Mmax)}). Vin 을 높이거나 n 을 줄이세요`);
      fn = found;
    }
    const fs = fn * fr, Ts = 1000 / fs, Tc = Ts / 2, M = Mf(fn), mis = Math.abs(M / Mreq - 1);
    const Isp = PI * P.Io / (2 * Math.min(fn, 1)), Imp = P.n * (P.Vo + Vd) * Ts / (4 * P.Lm);
    const isec = q => fn < 1 ? (q < fn ? Math.sin(PI * q / fn) : 0) : Math.sin(PI * q);
    const imr = q => fn < 1 ? (q < fn ? -1 + 2 * q / fn : 1) : -1 + 2 * q;
    const hf = t => { const p = mod(t, Ts); return { q: mod(p, Tc) / Tc, sg: p < Tc ? 1 : -1 }; };
    const ir = t => { const { q, sg } = hf(t); return sg * (Isp / P.n * isec(q) + Imp * imr(q)); };
    const id1 = t => { const { q, sg } = hf(t); return sg > 0 ? Isp * isec(q) : 0; }, id2 = t => { const { q, sg } = hf(t); return sg < 0 ? Isp * isec(q) : 0; };
    const eps = 1e-6 * Isp, vk = i => i > eps ? -(sr ? P.Rds / 1000 * i : P.Vf) : 2 * P.Vo;
    const q1on = t => mod(t, Ts) < Tc, L = [[Vin, "Vin"]];
    const loss = sr ? 2 * P.Rds / 1000 * mean(t => sq(id1(t)), Ts) : 2 * P.Vf * mean(id1, Ts);
    return { span: 2 * Ts, unit: "µs", period: Ts, traces: [
      tr("Vab [V]", "하프브리지 노드 (0 ~ Vin)", C.p, t => q1on(t) ? Vin : 0, L),
      tr("Ir [A]", "공진 전류 = Im + Isec/n", C.r, ir),
      tr("Im [A]", "자화 전류", C.a, t => { const { q, sg } = hf(t); return sg * Imp * imr(q); }),
      ...fet("Q1 (상측)", C.b, q1on, t => q1on(t) ? 0 : Vin, t => q1on(t) ? ir(t) : 0, L),
      ...fet("Q2 (하측)", C.c, t => !q1on(t), t => q1on(t) ? Vin : 0, t => q1on(t) ? 0 : -ir(t), L),
      ...dev(P, "1", C.g, t => vk(id1(t)), id1, t => id1(t) > eps, [[2 * P.Vo, "2Vo"]]),
      ...dev(P, "2", C.a, t => vk(id2(t)), id2, t => id2(t) > eps, [[2 * P.Vo, "2Vo"]])],
      info: [["입력 전압 Vin", Vin, "V"], ["필요 이득 Mreq = 2n·Vo/Vin", Mreq, ""], ["동작 주파수 fs", fs, "kHz"], ["공진주파수 fr", fr, "kHz"],
        ["fn = fs/fr", fn, "", fn < 0.5 || fn > 2.5], ["이득 M (FHA)", M, "", mis > 0.05], ["Q", Q, ""],
        ...(P.fs > 0 && mis > 0.05 ? [["fs 와 Vin 불일치", "출력이 목표 Vo 와 다름 (fs=0 으로 자동 산출)", "", true]] : []),
        ["2차 정류전류 피크", Isp, "A"], ["자화 전류 피크(1차)", Imp, "A"], ["정류 소자 도통 손실(2개 합)", loss, "W"]] };
  }

  /* ---------- Boost PFC (라인 반주기, 스위칭 횟수는 보기 쉽게 축소 표시, 진폭은 실제 수치) ---------- */
  const PFCIN = [["Vac", "AC 입력(rms)", "V", 110], ["Vo", "버스 전압", "V", 400], ["Po", "출력 전력", "W", 150], ["eta", "효율 η", "%", 95], ["fL", "라인 주파수", "Hz", 50]];
  function pfcBase(P) {
    const Vpk = Math.SQRT2 * P.Vac, Pin = P.Po / (P.eta / 100), Ipk = Math.SQRT2 * Pin / P.Vac, span = 1000 / (2 * P.fL);
    if (Vpk >= P.Vo) throw new Error("버스 전압이 입력 피크(√2·Vac)보다 높아야 합니다");
    return { Vpk, Pin, Ipk, span, vr: tr("Vrect [V]", "정류된 입력 전압", C.b, t => Vpk * Math.sin(PI * t / span), [[Vpk, "Vpk"]]) };
  }
  const cycs = (t, span, NC) => { const tt = t / span * NC; return { p: tt - Math.floor(tt), th: PI * (Math.floor(tt) + 0.5) / NC }; };
  const pfcOut = (b, il, env, info) => ({ span: b.span, unit: "ms", period: 0, n: 1800,
    traces: [b.vr, il, tr("Iin [A]", "입력 평균 전류(포락선)", C.r, env, [[b.Ipk, "Ipk"]], { dash: true })], info });
  function pfcCCM(P) {
    const b = pfcBase(P), T = 1000 / P.f, NC = 18;
    const dl = th => { const vin = b.Vpk * Math.sin(th), D = 1 - vin / P.Vo; return vin * D * T / P.L; };
    const il = t => {
      const { p, th } = cycs(t, b.span, NC), vin = b.Vpk * Math.sin(th), D = 1 - vin / P.Vo, e = b.Ipk * Math.sin(th), d = dl(th);
      const v = Math.max(0, e - d / 2), pk = v + d;
      return p < D ? v + (pk - v) * p / D : pk - (pk - v) * (p - D) / (1 - D);
    };
    const thc = Math.asin(Math.min(1, dl(PI / 2) / (2 * b.Ipk)));
    return pfcOut(b, tr("IL [A]", "인덕터 전류 (CCM)", C.g, il), t => b.Ipk * Math.sin(PI * t / b.span), [
      ["입력 피크 전류", b.Ipk, "A"], ["피크에서 ΔIL", dl(PI / 2), "A"], ["리플비(피크)", dl(PI / 2) / b.Ipk * 100, "%"], ["피크에서 D", 1 - b.Vpk / P.Vo, ""],
      ["영점 부근 DCM 구간(약)", thc * 180 / PI, "°"]]);
  }
  function pfcBCM(P) {
    const b = pfcBase(P), ipkL = 2 * b.Ipk, ton = P.L * ipkL / b.Vpk, toffPk = P.L * ipkL / (P.Vo - b.Vpk), Tpk = ton + toffPk;
    const E = (b.span / 14) / Tpk, pts = []; let t = 0;
    while (t < b.span) {
      const s = Math.sin(PI * t / b.span), vin = b.Vpk * s, ip = ipkL * s, toff = P.L * ip / Math.max(P.Vo - vin, 1e-6) * E, tn = ton * E;
      pts.push([t, 0], [t + tn, ip]); t += tn + Math.max(toff, b.span / 800);
    }
    pts.push([b.span, 0]);
    const fAt = th => { const vin = b.Vpk * Math.sin(th); return 1000 / (ton + P.L * ipkL * Math.sin(th) / (P.Vo - vin)); };
    return pfcOut(b, tr("IL [A]", "인덕터 전류 (BCM)", C.g, null, [], { pts: pts.filter(p => p[0] <= b.span + 1e-9) }), t => b.Ipk * Math.sin(PI * t / b.span), [
      ["인덕터 피크(라인 피크)", ipkL, "A"], ["on 시간(일정)", ton, "µs"], ["fsw @ 라인 피크", fAt(PI / 2), "kHz"], ["fsw @ 15° 지점", fAt(15 * PI / 180), "kHz"],
      ["표시", "스위칭 횟수는 보기 쉽게 줄여 그림", ""]]);
  }
  function pfcDCM(P) {
    const b = pfcBase(P), T = 1000 / P.f, NC = 18, n = 400;
    let M = 0; for (let i = 0; i < n; i++) { const s = Math.sin((i + 0.5) * PI / n); M += s * s * P.Vo / (P.Vo - b.Vpk * s); } M /= n;
    const ton = Math.sqrt(2 * P.L * b.Pin * T / (sq(b.Vpk) * M)), toffPk = ton * b.Vpk / (P.Vo - b.Vpk), util = (ton + toffPk) / T, over = util > 1;
    const toff = th => { const vin = b.Vpk * Math.sin(th); return ton * vin / (P.Vo - vin); }, ipk = th => b.Vpk * Math.sin(th) * ton / P.L;
    const il = t => { const { p, th } = cycs(t, b.span, NC), tn = ton / T, tf = toff(th) / T, ip = ipk(th); return p < tn ? ip * p / tn : p < tn + tf ? ip * (1 - (p - tn) / tf) : 0; };
    return pfcOut(b, tr("IL [A]", "인덕터 전류 (DCM, 고정 on-time)", C.g, il), t => { const th = PI * t / b.span; return 0.5 * ipk(th) * (ton + toff(th)) / T; }, [
      ["on 시간 ton", ton, "µs"], ["인덕터 피크(라인 피크)", ipk(PI / 2), "A"], ["피크 시 주기 사용률", util * 100, "%", over], ["DCM 유지 여부", over ? "초과(CCM 영역: L 줄이기)" : "OK", "", over]]);
  }

  /* ---------- ORing ---------- */
  const ORIN = [["V1", "모듈1 출력", "V", 12.05], ["V2", "모듈2 출력", "V", 11.95], ["R1", "모듈1 출력저항", "mΩ", 20], ["R2", "모듈2 출력저항", "mΩ", 20], ["Il", "부하 전류", "A", 30],
    ["Vf", "다이오드 Vf", "V", 0.4], ["Rds", "ORing FET Rds(on)", "mΩ", 3], ["tf", "고장 시점", "µs", 100], ["tfall", "V1 하강 시간", "µs", 60], ["tdel", "FET 턴오프 지연", "µs", 8]];
  function oringB(P) {
    const dio = P.elem === "diode", R1 = P.R1 / 1000 + (dio ? 0 : P.Rds / 1000), R2 = P.R2 / 1000 + (dio ? 0 : P.Rds / 1000), span = 400;
    const v1 = t => t < P.tf ? P.V1 : P.V1 * Math.max(0, 1 - (t - P.tf) / P.tfall);
    const a = t => v1(t) - (dio ? P.Vf : 0), bb = P.V2 - (dio ? P.Vf : 0);
    const free = t => { const vb = (a(t) / R1 + bb / R2 - P.Il) / (1 / R1 + 1 / R2); return { vb, i1: (a(t) - vb) / R1, i2: (bb - vb) / R2 }; };
    let tdet = Infinity; for (let t = P.tf; t <= span; t += 0.1) if (free(t).i1 < 0) { tdet = t; break; }
    const toff = tdet + P.tdel;
    const st = t => {
      const f = free(t);
      if (t < tdet || (!dio && t < toff)) return { vb: f.vb, i1: f.i1, i2: f.i2, on: 1 };
      return { vb: bb - R2 * P.Il, i1: 0, i2: P.Il, on: 0 };
    };
    let revPk = 0; for (let t = 0; t <= span; t += 0.5) revPk = Math.min(revPk, st(t).i1);
    const pre = free(0), lossD = P.Vf * pre.i1, lossM = sq(pre.i1) * P.Rds / 1000;
    const nm = dio ? "다이오드" : "FET";
    return { span, unit: "µs", period: 0, n: 800, traces: [
      tr("V1 [V]", "모듈1 출력", C.b, v1), tr("V2 [V]", "모듈2 출력", C.c, () => P.V2),
      tr("Vbus [V]", "부하 버스 전압", C.p, t => st(t).vb),
      tr("I1 [A]", "모듈1 전류 (ORing " + nm + "1)", C.g, t => st(t).i1), tr("I2 [A]", "모듈2 전류 (ORing " + nm + "2)", C.a, t => st(t).i2),
      ...(dio ? [] : [tr("Vgs1 [V]", "ORing FET1 게이트", C.r, t => st(t).on ? G : 0, [[G, "10V"]]), tr("Vgs2 [V]", "ORing FET2 게이트 (항상 ON)", C.r, () => G, [[G, "10V"]])]),
      tr("Vdrop1 [mV]", nm + "1 전압강하", C.r, t => { const s = st(t); return s.i1 > 0 ? (dio ? P.Vf * 1000 : s.i1 * P.Rds) : 0; }),
      tr("Vdrop2 [mV]", nm + "2 전압강하", C.r, t => { const s = st(t); return s.i2 > 0 ? (dio ? P.Vf * 1000 : s.i2 * P.Rds) : 0; })],
      info: [["고장 전 I1 / I2", pre.i1.toFixed(1) + " / " + pre.i2.toFixed(1), "A"], ["고장 전 버스 전압", pre.vb, "V"],
        dio ? ["다이오드 ORing 손실(모듈1)", lossD, "W"] : ["FET ORing 손실(모듈1)", lossM, "W"],
        ["최대 역전류", dio ? 0 : -revPk, "A", !dio && revPk < -0.5], ["역전류 차단 시각", dio ? "자동(역바이어스)" : (isFinite(tdet) ? nf(toff) + " µs" : "—"), ""]] };
  }

  /* ---------- 세트 정의 ---------- */
  const NOTE = " (이상 소자 가정: 스위칭 손실·누설·링잉 제외)";
  const IN = {
    buck: [["Vin", "입력 전압", "V", 24], ["Vo", "출력 전압", "V", 5], ["Io", "출력 전류", "A", 3], ["f", "fsw", "kHz", 300], ["L", "인덕턴스 L", "µH", 10], ...RIN],
    boost: [["Vin", "입력 전압", "V", 12], ["Vo", "출력 전압", "V", 24], ["Io", "출력 전류", "A", 1.5], ["f", "fsw", "kHz", 300], ["L", "인덕턴스 L", "µH", 15], ...RIN],
    bb: [["Vin", "입력 전압", "V", 12], ["Vo", "출력 전압(크기)", "V", 12], ["Io", "출력 전류", "A", 1.5], ["f", "fsw", "kHz", 300], ["L", "인덕턴스 L", "µH", 15], ...RIN],
    fb: [["Vin", "입력 전압(DC)", "V", 150], ["Vo", "출력 전압", "V", 12], ["Io", "출력 전류", "A", 4], ["f", "fsw", "kHz", 100], ["L", "1차 인덕턴스 Lp", "µH", 1000], ["n", "권선비 Np/Ns", "", 6], ...RIN],
  };
  const WAVES = {
    buck: [{ name: "Buck", inputs: IN.buck, rects: RECT3, build: buckB,
      note: "상단 FET(Q1)와 하측 정류 소자(다이오드/SR FET)의 전압·전류를 각각 표시합니다. ON: Vsw=Vin, OFF: 다이오드(−Vf) 또는 SR(−I·Rds)이 환류. 경부하에서 다이오드/SR(DE)는 DCM, SR 강제 CCM 은 전류가 역전(밸리<0)됩니다. SR 은 데드타임 동안 바디 다이오드(−0.7V)가 잠깐 도통합니다." + NOTE }],
    boost: [{ name: "Boost", inputs: IN.boost, rects: RECT3, build: boostB,
      note: "하측 FET(Q1)와 출력 정류 소자의 전압·전류를 각각 표시합니다. ON: Vsw=0, OFF: Vsw=Vo+강하. 정류 소자 역전압은 ON 구간에 Vo 입니다. SR 강제 CCM 은 경부하에서도 연속 전도(역전류)합니다." + NOTE }],
    buckboost: [
      { name: "단일 인덕터 승강압", inputs: IN.bb, rects: RECT3, build: bbB,
        note: "|Vo| = D·Vin/(1−D). ON: 인덕터 전압 +Vin, OFF: −(Vo+Vd). D<0.5 강압, D>0.5 승압(출력 극성 반전 구조). Q1 과 정류 소자 파형을 각각 표시합니다." + NOTE },
      { name: "4스위치: 강압 구간 (Vin>Vo)", inputs: IN.buck, rects: RECT3, build: buckB,
        note: "비반전 4스위치 승강압은 Vin>Vo 에서 Q1/Q2 가 Buck 동작(Q3 OFF, Q4 ON). 파형은 Buck 과 같고, 환류 소자를 다이오드 대신 동기 스위치로 쓰는 것이 일반적입니다." + NOTE },
      { name: "4스위치: 승압 구간 (Vin<Vo)", inputs: IN.boost, rects: RECT3, build: boostB,
        note: "Vin<Vo 에서 Q1 ON·Q2 OFF 로 고정되고 Q3/Q4 가 Boost 동작합니다. 파형은 Boost 와 같습니다." + NOTE }],
    flyback: [{ name: "Flyback", inputs: IN.fb, rects: RECT3, build: fbB,
      note: "1차 MOSFET 과 2차 정류 소자(다이오드/SR) 전압·전류를 각각 표시합니다. ON: Vds=0, OFF: Vds=Vin+n(Vo+Vd). 경부하에서 다이오드/SR(DE)은 DCM, SR 강제 CCM 은 2차 전류가 역전합니다." + NOTE }],
    forward: [{ name: "싱글 스위치 Forward", inputs: FWIN, rects: RECT3, build: fwB,
      note: "1차 MOSFET, 2차 정류(D1/SR1)·환류(D2/SR2) 소자를 각각 표시합니다. 1:1 리셋 권선이면 D≤0.5 이고 리셋 중 Vds=2Vin 입니다. D1 의 역전압은 리셋 중 Ns/Np·Vin 입니다." + NOTE }],
    llc: [{ name: "LLC (하프브리지)", inputs: [["Vin", "입력 전압 Vin (DC 버스)", "V", 400], ["Vo", "출력 전압", "V", 24], ["Io", "출력 전류", "A", 6], ["n", "권선비 Np/Ns", "", 8], ["Lr", "Lr", "µH", 60], ["Cr", "Cr", "nF", 22], ["Lm", "Lm", "µH", 300], ["fs", "동작 주파수 fs (0 = Vin 에 맞춰 자동)", "kHz", 0], ["Vf", "다이오드 Vf", "V", 0.5], ["Rds", "SR FET Rds(on)", "mΩ", 5]], rects: RECT2, build: llcB,
      note: "입력 전압 Vin 을 넣으면 필요한 이득 M=2n·Vo/Vin 을 만들 수 있는 동작 주파수 fs 를 자동으로 구합니다(fs 를 직접 넣으면 그 값 사용). 1차 상측 FET(Q1)·하측 FET(Q2)의 Vds/전류, 2차 정류 소자 2개(D1/D2 또는 SR1/SR2)의 전압·전류를 모두 표시합니다. fn<1 은 공진 반주기 동안만 정류 전류가 흐르고(2차 ZCS), fn>1 은 반주기 내내 흐릅니다. 정류 소자 역전압은 2Vo(센터탭)입니다." + NOTE }],
    pfc: [
      { name: "CCM", inputs: [...PFCIN, ["f", "fsw", "kHz", 65], ["L", "부스트 인덕턴스 L", "µH", 400]], build: pfcCCM,
        note: "인덕터 전류가 라인 위상의 포락선을 따라 리플과 함께 흐릅니다. L 이 작거나 입력이 낮을수록 리플이 커지고 라인 영점 부근은 DCM 이 됩니다. 스위칭 횟수는 보기 쉽게 줄여 그렸고 전류 진폭은 실제 계산값입니다." + NOTE },
      { name: "BCM (임계)", inputs: [...PFCIN, ["L", "부스트 인덕턴스 L", "µH", 120]], build: pfcBCM,
        note: "매 사이클 전류가 0 이 되면 다시 켭니다. on-time 은 일정, 피크 전류는 입력 전압에 비례, L 이 작을수록 주파수가 높아집니다(영점 부근이 가장 높음)." + NOTE },
      { name: "DCM (불연속)", inputs: [...PFCIN, ["f", "fsw", "kHz", 100], ["L", "부스트 인덕턴스 L", "µH", 100]], build: pfcDCM,
        note: "고정 주파수·고정 on-time. L 이 클수록 ton 이 길어지고 피크 전류가 작아지며, 주기 사용률이 100%를 넘으면 DCM 이 유지되지 않습니다(L 을 줄여야 함)." + NOTE }],
    bridge: [
      { name: "하프브리지", inputs: BRIN, rects: RECT3, build: bridgeB("hb"),
        note: "1차 FET Q1/Q2 와 센터탭 2차 정류 소자 2개(D1/D2 또는 SR1/SR2)를 모두 표시합니다. 출력 인덕터 리플 주파수는 2f, 환류 구간에는 두 정류 소자가 전류를 나눠 갖고(각 IL/2), 경부하에서는 DCM 이 됩니다." + NOTE },
      { name: "풀브리지", inputs: BRIN, rects: RECT3, build: bridgeB("fb"),
        note: "1차 FET Q1~Q4(대각 Q1·Q4, Q2·Q3)와 2차 정류 소자 2개를 모두 표시합니다. 같은 권선비면 하프브리지의 2배 2차 전압이 나옵니다." + NOTE },
      { name: "위상천이 풀브리지 (PSFB)", inputs: [...BRIN, ["Llk", "누설(공진) 인덕턴스 Llk", "µH", 4]], rects: RECT3, build: bridgeB("ps"),
        note: "선행 레그(Q1/Q2)·지연 레그(Q3/Q4) 4개 FET 와 2차 정류 소자 2개를 모두 표시합니다. 지연 레그를 φ 만큼 이동해 Vab 폭을 조절하고, 극성 전환 시 Llk 때문에 tc 동안 선형 전환되어 2차 유효 듀티가 줄어듭니다(ΔD)." + NOTE }],
    fwd2: [
      { name: "투스위치 Forward", inputs: FWIN, rects: RECT3, build: tsB,
        note: "상측/하측 FET(Q1, Q2)와 클램프 다이오드 전류, 2차 정류·환류 소자를 모두 표시합니다. OFF 시 클램프 다이오드가 자화 에너지를 입력으로 돌려보내(리셋 −Vin) 스위치 전압은 Vin 이하이며 D≤0.5 입니다." + NOTE },
      { name: "액티브 클램프 Forward", inputs: [["Vin", "입력 전압", "V", 48], ["ns", "권선비 Ns/Np", "", 0.35], ["Vo", "출력 전압", "V", 12], ["Io", "출력 전류", "A", 10], ["f", "fsw", "kHz", 200], ["L", "출력 인덕터 Lo", "µH", 10], ["Lm", "자화 인덕턴스 Lm", "µH", 100], ...RIN], rects: RECT3, build: acfB,
        note: "메인 FET(Q1)와 클램프 FET(Q2), 2차 정류·환류 소자를 모두 표시합니다. 클램프 전압 Vc=Vin·D/(1−D) 로 자화 전류가 −Im~+Im 양방향으로 흘러 ZVS 에 유리하고 D>0.5 가 가능합니다." + NOTE }],
    oring: [{ name: "ORing 고장 전환", inputs: ORIN, elems: [["mosfet", "MOSFET ORing"], ["diode", "다이오드 ORing"]], build: oringB,
      note: "두 모듈의 ORing 소자(1, 2) 전압강하·전류를 모두 표시합니다. 모듈1 출력이 떨어져 역바이어스가 되면 다이오드는 스스로 차단하고, MOSFET 은 컨트롤러가 역전류를 검출해 턴오프할 때까지(지연) 역전류가 흐릅니다. 대신 도통 전압강하와 손실은 MOSFET 이 훨씬 작습니다." + NOTE }],
  };

  /* ---------- 하단 설계 계산기와 연동 ----------
     LINK["탭:세트번호"] = [{ calc: 계산기 카드 번호, map: { 파형입력id: I(계산기 입력id) | O(계산기 결과 라벨) | {fn} } }] */
  const I = id => ({ i: id }), O = (lab, nan) => ({ o: lab, nan });   // nan: 계산 불가(—)일 때 대신 넣을 값
  const LINK = {
    "buck:0": [{ calc: 0, map: { Vin: I("Vin"), Vo: I("Vo"), Io: I("Io"), f: I("f"), L: O("인덕턴스 L") } }],
    "boost:0": [{ calc: 0, map: { Vin: I("Vin"), Vo: I("Vo"), Io: I("Io"), f: I("f"), L: O("인덕턴스 L") } }],
    "buckboost:0": [{ calc: 0, map: { Vin: I("Vin"), Vo: I("Vo"), Io: I("Io"), f: I("f"), L: O("인덕턴스 L") } }],
    "buckboost:1": [{ calc: 1, map: { Vin: I("Vmax"), Vo: I("Vo"), Io: I("Io"), f: I("f"), L: O("선정 L (큰 값)") } }],
    "buckboost:2": [{ calc: 1, map: { Vin: I("Vmin"), Vo: I("Vo"), Io: I("Io"), f: I("f"), L: O("선정 L (큰 값)") } }],
    "flyback:0": [{ calc: 0, map: { Vin: I("Vmin"), Vo: I("Vo"), Io: I("Io"), f: I("f"), Vf: I("Vf"), L: O("1차 인덕턴스 Lp"), n: O("권선비 n (Np/Ns)") } }],
    "forward:0": [{ calc: 0, map: { Vin: I("Vmin"), Vo: I("Vo"), Io: I("Io"), f: I("f"), Vf: I("Vf"), ns: O("Ns/Np"), L: O("출력 인덕터 Lo") } }],
    "llc:0": [{ calc: 0, map: { Vin: I("Vin"), Vo: I("Vo"), n: I("n"), Lr: I("Lr"), Cr: I("Cr"), Lm: I("Lm"), fs: O("Vin 에서 필요한 동작 fs", 0), Io: { fn: v => v.Po / v.Vo } } }],
    "pfc:0": [{ calc: 0, map: { Vac: I("Vac"), Vo: I("Vo"), Po: I("Po"), eta: I("eta"), fL: I("fL"), f: I("f"), L: O("부스트 인덕턴스 L") } }],
    "pfc:1": [{ calc: 1, map: { Vac: I("Vac"), Vo: I("Vo"), Po: I("Po"), eta: I("eta"), L: O("인덕턴스 L") } }],
    "pfc:2": [{ calc: 2, map: { Vac: I("Vac"), Vo: I("Vo"), Po: I("Po"), eta: I("eta"), f: I("f"), L: O("부스트 인덕턴스 L (최대)") } }],
    "oring:0": [{ calc: 2, map: { V1: I("V1"), V2: I("V2"), R1: I("R1"), R2: I("R2"), Il: I("Iload"), Vf: I("Vf") } }, { calc: 0, map: { Rds: I("Rds") } }],
    "fwd2:0": [{ calc: 0, map: { Vin: I("Vmin"), Vo: I("Vo"), Io: I("Io"), f: I("f"), Vf: I("Vf"), Lm: I("Lm"), ns: O("Ns/Np"), L: O("출력 인덕터 Lo") } }],
    "fwd2:1": [{ calc: 1, map: { Vin: I("Vmin"), Vo: I("Vo"), Io: I("Io"), f: I("f"), Vf: I("Vf"), Lm: I("Lm"), ns: O("Ns/Np"), L: O("출력 인덕터 Lo") } }],
  };
  [0, 1, 2].forEach(k => {                                   // 하프브리지 / 풀브리지 / PSFB
    const base = { Vin: I("Vmin"), Vo: I("Vo"), Io: I("Io"), f: I("f"), Vf: I("Vf"), ns: O("Ns/Np"), L: O("출력 인덕터 Lo") };
    LINK["bridge:" + k] = [{ calc: k, map: k === 2 ? Object.assign({ Llk: I("Llk") }, base) : base }];
  });
  let _calcL = null;

  /* ---------- 그리기 ---------- */
  // 보이는 파형만 샘플링 (hid: 숨긴 파형 이름)
  function prepare(set, P, hid, ovl) {
    const b = set.build(P), N = b.n || 1000;
    const rows = b.traces.map(t => {
      const hidden = !!(hid && hid[t.name]);
      if (hidden && !(ovl && ovl[t.name])) return { t, hidden: true };
      let pts = t.pts;
      if (!pts) { pts = []; for (let j = 0; j <= N; j++) { const x = b.span * j / N; pts.push([x, t.f(x)]); } }
      if (pts.some(p => !isFinite(p[1]))) throw new Error("입력값을 확인하세요 (계산 불가)");
      let lo = Math.min(0, ...pts.map(p => p[1])), hi = Math.max(0, ...pts.map(p => p[1]));
      const rg = (hi - lo) || 1; lo -= rg * 0.1; hi += rg * 0.1;
      return { t, pts, lo, hi, hidden };
    });
    return { b, rows };
  }
  const ticksOf = b => b.period ? Array.from({ length: Math.round(b.span / b.period) + 1 }, (_, k) => k * b.period) : [0, b.span / 2, b.span];
  function rowSvg(row, b, pw, H) {
    const X = t => 4 + (t / b.span) * (pw - 8), Y = v => H - 3 - ((v - row.lo) / (row.hi - row.lo)) * (H - 6), t_ = row.t;
    let s = `<svg width="${pw}" height="${H}" viewBox="0 0 ${pw} ${H}" class="wsvg">`;
    ticksOf(b).forEach(x => { s += `<line x1="${X(x).toFixed(1)}" x2="${X(x).toFixed(1)}" y1="0" y2="${H}" class="wg"/>`; });
    // 기준선(0, Vin 등)은 선 위치만 높이에 따라 바뀌고, 라벨은 크기·위치(가로)가 고정되어 항상 보인다
    const lines = [[0, "0", "wz"], ...(t_.levels || []).map(([v, lab]) => [v, esc(lab) + " " + nf(+v), "wl"])];
    let lx = 6;
    lines.forEach(([v, txt, cls]) => {
      const y = Y(v), ty = Math.min(H - 3, Math.max(11, y - 3)), w = txt.length * 6.4 + 12;
      s += `<line x1="0" x2="${pw}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="${cls}"/><text x="${lx}" y="${ty.toFixed(1)}" class="lb">${txt}</text>`;
      lx += w;
    });
    return s + `<path d="${row.pts.map((p, j) => (j ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join("")}" fill="none" stroke="${t_.color}" stroke-width="2" stroke-linejoin="round"${t_.dash ? ' stroke-dasharray="6 4"' : ""}/></svg>`;
  }
  /* 겹쳐보기: 선택한 파형을 한 그래프에 겹쳐 그린다. 단위(V, A …)별로 축 배율을 따로 쓰되 0 기준선은 모두 같은 높이에 맞춘다 */
  const OPAL = ["#2f81f7", "#e5534b", "#2da44e", "#d29922", "#a371f7", "#1fb6c1", "#e86aa8", "#8b949e", "#f0883e", "#56d364"];
  const unitOf = n => { const m = /\[([^\]]+)\]\s*$/.exec(n); return m ? m[1] : ""; };
  function overlay(rows, b, pw, H) {
    const pad = 8, X = t => 4 + (t / b.span) * (pw - 8), units = [...new Set(rows.map(r => unitOf(r.t.name)))], g = {};
    units.forEach(u => {
      const rs = rows.filter(r => unitOf(r.t.name) === u);
      const lo = Math.min(0, ...rs.map(r => r.lo + 0)), hi = Math.max(0, ...rs.map(r => r.hi));
      const dl = Math.min(0, ...rs.map(r => Math.min(...r.pts.map(p => p[1])))), dh = Math.max(0, ...rs.map(r => Math.max(...r.pts.map(p => p[1]))));
      g[u] = { dl, dh, lo: Math.min(lo, dl), hi: Math.max(hi, dh) };
      if (g[u].hi - g[u].lo < 1e-12) g[u].hi = g[u].lo + 1;
    });
    let f0 = 0; units.forEach(u => { f0 = Math.max(f0, -g[u].lo / (g[u].hi - g[u].lo)); }); f0 = Math.min(f0, 0.9);
    units.forEach(u => {
      const rg = (f0 > 0 ? Math.max(g[u].hi / (1 - f0), -g[u].lo / f0) : g[u].hi) * 1.04;
      g[u].a = -f0 * rg; g[u].z = (1 - f0) * rg;
    });
    const Y = (u, v) => pad + (H - 2 * pad) * (1 - (v - g[u].a) / (g[u].z - g[u].a));
    let s = `<svg width="${pw}" height="${H}" viewBox="0 0 ${pw} ${H}" class="wsvg">`;
    ticksOf(b).forEach(x => { s += `<line x1="${X(x).toFixed(1)}" x2="${X(x).toFixed(1)}" y1="0" y2="${H}" class="wg"/>`; });
    const y0 = Y(units[0], 0);
    s += `<line x1="0" x2="${pw}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" class="wz"/>`;
    units.slice(0, 2).forEach((u, k) => {                        // 눈금 라벨: 첫 단위 왼쪽, 둘째 단위 오른쪽 (크기 고정)
      const col = k === 0 ? "start" : "end", x = k === 0 ? 6 : pw - 6, vs = [g[u].dh];
      if (g[u].dl < 0) vs.push(g[u].dl);
      vs.forEach(v => { const y = Y(u, v); if (Math.abs(y - y0) < 12) return; s += `<text x="${x}" y="${Math.min(H - 3, Math.max(11, y + (v > 0 ? 11 : -2))).toFixed(1)}" text-anchor="${col}" class="lb">${nf(v)} ${esc(u)}</text>`; });
      s += `<text x="${x}" y="${Math.min(H - 3, y0 - 3).toFixed(1)}" text-anchor="${col}" class="lb">0 ${esc(u)}</text>`;
    });
    rows.forEach((r, i) => {
      const u = unitOf(r.t.name);
      s += `<path d="${r.pts.map((p, j) => (j ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(u, p[1]).toFixed(1)).join("")}" fill="none" stroke="${OPAL[i % OPAL.length]}" stroke-width="2" stroke-linejoin="round"${r.t.dash ? ' stroke-dasharray="6 4"' : ""}/>`;
    });
    return { svg: s + "</svg>", ranges: units.map(u => ({ u, lo: g[u].dl, hi: g[u].dh })) };
  }
  const axisSvg = (b, pw) => {
    const X = t => 4 + (t / b.span) * (pw - 8);
    return `<svg width="${pw}" height="20" class="wsvg">${ticksOf(b).map(x => `<text x="${X(x).toFixed(1)}" y="14" text-anchor="middle" class="ws">${nf(x)} ${b.unit}</text>`).join("")}</svg>`;
  };

  window.__wavesTest = { WAVES, prepare, overlay };
  const LABW = 200;
  let _redraw = null;
  window.addEventListener("resize", () => { if (_redraw) _redraw(); });

  window.renderWaveCard = function (tabId) {
    const sets = WAVES[tabId]; if (!sets) return null;
    const ls = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
    const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 무시 */ } };
    let cur = 0, open = ls("smps.wave.open", "1") !== "0", HH = +ls("smps.wv.h", 64), ZZ = +ls("smps.wv.z", 100), hid = {}, ovl = {};
    let tool = ls("smps.wv.tool", "ptr") === "hand" ? "hand" : "ptr";          // ptr: 일반 마우스 커서, hand: 손 모양(드래그로 좌우 이동)
    const card = h("div", { class: "card wave" });
    const tog = h("button", { class: "fbtn", type: "button", title: "파형 보기/숨기기" }, open ? "▾ 접기" : "▸ 펼치기");
    const body = h("div", { class: "wbody" });
    card.append(h("h2", {}, h("span", { class: "ttl" }, "📈 파형 (입력값 연동)"), tog), body);
    body.hidden = !open;
    const chips = h("div", { class: "wchips" }), bar = h("div", { class: "wbar" }), plot = h("div", { class: "wplot" }), rectRow = h("div", { class: "wrect" });
    const wins = h("div", { class: "wins" }), ro = h("div", { class: "wro" }), note = h("div", { class: "hint" });
    /* ---- 손 모양 도구: 마우스 왼쪽 버튼을 누른 채 움직이면 파형 화면이 좌우로 이동 ---- */
    const ICON_PTR = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.04 4.69a.5.5 0 0 1 .65-.65l16 6.5a.5.5 0 0 1-.06.95l-6.12 1.58a2 2 0 0 0-1.44 1.43l-1.58 6.13a.5.5 0 0 1-.95.06z"/></svg>';
    const ICON_HAND = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>';
    const applyTool = () => {
      plot.classList.toggle("hand", tool === "hand");
      plot.querySelectorAll(".wtools .tb").forEach(b => b.classList.toggle("on", b.dataset.t === tool));
    };
    const setTool = t => { tool = t; store("smps.wv.tool", t); applyTool(); };
    const makeTools = () => {
      const mk = (t, icon, title) => { const b = h("button", { class: "tb", type: "button", "data-t": t, title }); b.innerHTML = icon; b.onclick = () => setTool(t); return b; };
      return h("div", { class: "wtools" }, mk("ptr", ICON_PTR, "마우스 커서 (일반)"), mk("hand", ICON_HAND, "손 모양 — 왼쪽 버튼을 누른 채 움직이면 화면이 좌우로 이동 (가로 확대를 키우면 이동 가능)"));
    };
    let pan = null;
    plot.addEventListener("pointerdown", e => {
      if (tool !== "hand" || e.button !== 0 || e.target.closest(".wlab, button, input, select")) return;
      pan = { x: e.clientX, left: plot.scrollLeft }; plot.classList.add("drag"); try { plot.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ }
      e.preventDefault();
    });
    plot.addEventListener("pointermove", e => { if (pan) plot.scrollLeft = pan.left - (e.clientX - pan.x); });
    const endPan = e => { if (!pan) return; pan = null; plot.classList.remove("drag"); try { plot.releasePointerCapture(e.pointerId); } catch (er) { /* 무시 */ } };
    plot.addEventListener("pointerup", endPan); plot.addEventListener("pointercancel", endPan);
    // 크기 조절 + VIEW 일괄 선택
    const hs = h("input", { type: "range", min: 36, max: 220, step: 4, value: HH }), zs = h("input", { type: "range", min: 50, max: 300, step: 10, value: ZZ });
    const hv = h("b", {}, HH + "px"), zv = h("b", {}, ZZ + "%");
    hs.oninput = () => { HH = +hs.value; hv.textContent = HH + "px"; store("smps.wv.h", HH); redraw(); };
    zs.oninput = () => { ZZ = +zs.value; zv.textContent = ZZ + "%"; store("smps.wv.z", ZZ); redraw(); };
    const saveHid = () => store(`smps.wv.hid.${tabId}.${cur}`, JSON.stringify(hid));
    const saveOvl = () => store(`smps.wv.ovl.${tabId}.${cur}`, JSON.stringify(ovl));
    const ovClear = h("button", { class: "chip", type: "button", onclick: () => { ovl = {}; saveOvl(); redraw(); } }, "겹침 해제");
    const allOn = h("button", { class: "chip", type: "button", onclick: () => { hid = {}; saveHid(); redraw(); } }, "전체 보기");
    const allOff = h("button", { class: "chip", type: "button", onclick: () => { (sets[cur]._names || []).forEach(n => { hid[n] = 1; }); ovl = {}; saveOvl(); saveHid(); redraw(); } }, "전체 숨김");
    bar.append(h("label", {}, "파형 높이 ", hs, " ", hv), h("label", {}, "가로 확대 ", zs, " ", zv), allOn, allOff, ovClear, h("span", { class: "u" }, "※ 이름 앞 체크박스 = VIEW(보이기), 오른쪽 '겹침' 체크 = 맨 위 겹쳐보기 그래프에 추가 (VIEW 를 끄면 겹침도 함께 해제)"));
    body.append(chips, bar, plot, rectRow, wins, ro, note);
    let els = {}, rowEls = {}, rectSel = null, linkOn = ls("smps.wv.link", "1") !== "0";
    // 하단 계산기 카드의 입력/결과를 파형 입력칸에 반영 (값이 바뀌면 true)
    const applyLinks = () => {
      const src = linkOn && LINK[tabId + ":" + cur]; if (!src) return false;
      const cs = window.__calcState || {}; let ch = false;
      src.forEach(sc => {
        const st = cs[tabId + ":" + sc.calc]; if (!st) return;
        for (const wid in sc.map) {
          if (!els[wid]) continue;
          const sp = sc.map[wid]; let val = sp.i !== undefined ? st.v[sp.i] : sp.o !== undefined ? (st.out.find(r => r[0] === sp.o) || [])[1] : sp.fn(st.v, st.out);
          if ((typeof val !== "number" || !isFinite(val)) && sp.nan !== undefined) val = sp.nan;
          if (typeof val !== "number" || !isFinite(val)) continue;
          const t = String(+val.toPrecision(5));
          if (els[wid].value !== t) { els[wid].value = t; store(key(cur, wid), t); ch = true; }
        }
      });
      return ch;
    };
    if (_calcL) window.removeEventListener("smps-calc", _calcL);
    _calcL = e => { if (e.detail.tab === tabId && applyLinks()) redraw(); };
    window.addEventListener("smps-calc", _calcL);
    const applyVis = () => {
      const dio = !rectSel || rectSel.value === "diode";
      for (const id in rowEls) rowEls[id].style.display = (id === "Vf" ? !dio : (id === "Rds" || id === "td" || id === "tdel") ? dio : false) ? "none" : "";
    };
    const key = (i, id) => `smps.wv.${tabId}.${i}.${id}`;
    function readP() { const P = {}; for (const id in els) P[id] = parseFloat(els[id].value); if (rectSel) P[rectSel.dataset.id] = rectSel.value; return P; }
    function redraw() {
      const set = sets[cur], pageEl = plot.closest("#main"), keep = { y: plot.scrollTop, x: plot.scrollLeft, py: pageEl ? pageEl.scrollTop : 0 };   // 다시 그려도 스크롤 위치 유지
      plot.innerHTML = ""; ro.innerHTML = "";
      try {
        const { b, rows } = prepare(set, readP(), hid, ovl);
        set._names = b.traces.map(t => t.name);
        const pw = Math.max(320, Math.floor(((plot.clientWidth || 760) - LABW - 22) * ZZ / 100)), grid = h("div", { class: "wgrid" });
        const sel = rows.filter(r => ovl[r.t.name] && r.pts);
        if (sel.length) {                                         // 겹쳐보기 그래프 (맨 위)
          const OH = Math.min(420, Math.max(150, HH * 3)), o = overlay(sel, b, pw, OH), obox = h("div", { class: "wsvgbox" });
          obox.innerHTML = o.svg;
          const leg = h("div", { class: "wlab ovl" }, h("b", {}, "🔀 겹쳐보기 (" + sel.length + ")"), makeTools(),
            ...sel.map((r, i) => h("span", { class: "lg" }, h("i", { style: "background:" + OPAL[i % OPAL.length] }), r.t.name)),
            ...o.ranges.map(x => h("span", { class: "sub" }, (x.u || "값") + " 범위 " + nf(x.lo) + " ~ " + nf(x.hi))));
          grid.append(h("div", { class: "wrow ovrow" }, leg, obox));
        } else grid.append(h("div", { class: "wrow ovrow empty" }, h("div", { class: "wlab ovl" }, h("b", {}, "🔀 겹쳐보기"), makeTools()), h("div", { class: "wsvgbox ovhint" }, "파형 이름 오른쪽의 '겹침'을 체크하면 이곳에 겹쳐서 표시됩니다 (단위별 축, 0 기준선 공통)")));
        rows.forEach(r => {
          const cb = h("input", { type: "checkbox" }); cb.checked = !r.hidden;
          cb.onchange = () => { if (cb.checked) delete hid[r.t.name]; else { hid[r.t.name] = 1; delete ovl[r.t.name]; saveOvl(); } saveHid(); redraw(); };   // VIEW 해제 → 겹침도 함께 해제
          const co = h("input", { type: "checkbox" }); co.checked = !!ovl[r.t.name]; co.disabled = !!r.hidden;
          co.onchange = () => { if (co.checked) ovl[r.t.name] = 1; else delete ovl[r.t.name]; saveOvl(); redraw(); };
          const lab = h("div", { class: "wlab" }, h("div", { class: "wl1" }, h("label", {}, cb, h("b", { style: "color:" + r.t.color }, r.t.name)), h("label", { class: "ovchk", title: "맨 위 겹쳐보기 그래프에 추가" }, co, "겹침")), h("span", { class: "sub" }, r.t.sub || ""));
          const box = h("div", { class: "wsvgbox" }); if (!r.hidden) box.innerHTML = rowSvg(r, b, pw, HH);
          grid.append(h("div", { class: "wrow" + (r.hidden ? " off" : "") }, lab, box));
        });
        const ax = h("div", { class: "wsvgbox" }); ax.innerHTML = axisSvg(b, pw);
        grid.append(h("div", { class: "wrow axis" }, h("div", { class: "wlab" }, h("span", { class: "sub" }, "시간 (" + b.unit + ")")), ax));
        plot.append(grid); applyTool();
        plot.scrollTop = keep.y; plot.scrollLeft = keep.x; if (pageEl) pageEl.scrollTop = keep.py;
        b.info.forEach(([l, v, u, w]) => ro.append(h("span", { class: "rd" + (w ? " warn" : "") }, l + " ", h("b", {}, nf(v) + (u ? " " + u : "")))));
      } catch (e) { plot.append(h("div", { class: "hint warn" }, "⚠ " + e.message)); }
    }
    _redraw = redraw;
    tog.onclick = () => { open = !open; body.hidden = !open; tog.textContent = open ? "▾ 접기" : "▸ 펼치기"; store("smps.wave.open", open ? "1" : "0"); if (open) redraw(); };
    function pick(i) {
      cur = i; const set = sets[i]; chips.innerHTML = ""; rectRow.innerHTML = ""; wins.innerHTML = ""; els = {}; rowEls = {}; rectSel = null;
      try { hid = JSON.parse(ls(`smps.wv.hid.${tabId}.${i}`, "{}")) || {}; } catch (e) { hid = {}; }
      try { ovl = JSON.parse(ls(`smps.wv.ovl.${tabId}.${i}`, "{}")) || {}; } catch (e) { ovl = {}; }
      if (sets.length > 1) sets.forEach((st, k) => chips.append(h("button", { class: "chip" + (k === i ? " on" : ""), type: "button", onclick: () => pick(k) }, st.name)));
      const opts = set.rects || set.elems;
      if (opts) {
        const id = set.rects ? "rect" : "elem", saved = ls(key(i, id), null);
        rectSel = h("select", { class: "date", "data-id": id }, opts.map(([v, l]) => h("option", { value: v }, l)));
        rectSel.value = opts.some(o => o[0] === saved) ? saved : opts[0][0];
        rectSel.onchange = () => { store(key(i, id), rectSel.value); applyVis(); redraw(); };
        rectRow.append(h("label", {}, (set.rects ? "정류 방식 " : "ORing 소자 "), rectSel));
      }
      set.inputs.forEach(([id, label, unit, def]) => {
        const saved = ls(key(i, id), null), inp = h("input", { type: "number", step: "any", value: saved === null ? def : saved });
        inp.oninput = () => { store(key(i, id), inp.value); redraw(); };
        els[id] = inp; rowEls[id] = h("div", { class: "f" }, h("label", {}, label), inp, h("span", { class: "u" }, unit)); wins.append(rowEls[id]);
      });
      const lk = LINK[tabId + ":" + i];
      if (lk) {
        lk.forEach(sc => Object.keys(sc.map).forEach(id => { if (rowEls[id]) rowEls[id].classList.add("lnk"); }));
        wins.classList.toggle("linkon", linkOn);
        const lkc = h("input", { type: "checkbox" }); lkc.checked = linkOn;
        lkc.onchange = () => { linkOn = lkc.checked; store("smps.wv.link", linkOn ? "1" : "0"); wins.classList.toggle("linkon", linkOn); if (applyLinks()) redraw(); };
        rectRow.append(h("label", { class: "lkl", title: "켜면 아래 설계 계산기 카드의 입력·결과(L, 권선비 등)가 이 입력칸에 자동으로 반영됩니다" }, lkc, "🔗 하단 설계 계산기와 연동"));
      }
      const rst = h("button", { class: "fbtn rbtn", type: "button", title: "기본값으로 초기화" }, "↺ Reset");
      rst.onclick = () => { set.inputs.forEach(([id, , , def]) => { els[id].value = def; try { localStorage.removeItem(key(i, id)); } catch (e) { /* 무시 */ } }); applyLinks(); redraw(); };
      rectRow.append(rst);
      note.textContent = set.note || ""; applyVis(); applyLinks(); redraw();
    }
    pick(0);
    return card;
  };
})();
