"use strict";
/* =====================================================================
   화면 꾸미기 전용 스크립트 (계산·파형·데이터 로직은 건드리지 않음)
   - 밝은/어두운 모드 전환 버튼
   - 모바일 메뉴(서랍) 열기/닫기
   - 사이드바 메뉴 아이콘 붙이기
   - 슬라이더 트랙 채움(포인트 컬러) 표시
   ===================================================================== */
(function () {
  const root = document.documentElement, $ = s => document.querySelector(s);
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 무시 */ } } };

  /* ---- 테마 ---- */
  const applyTheme = t => { root.setAttribute("data-theme", t); const b = $("#themeBtn"); if (b) b.title = t === "dark" ? "밝은 모드로 전환" : "어두운 모드로 전환"; };
  applyTheme(root.getAttribute("data-theme") || "light");
  $("#themeBtn").addEventListener("click", () => { const t = root.getAttribute("data-theme") === "dark" ? "light" : "dark"; applyTheme(t); ls.set("smps.theme", t); });
  try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", e => { if (!ls.get("smps.theme")) applyTheme(e.matches ? "dark" : "light"); }); } catch (e) { /* 구형 브라우저 */ }

  /* ---- 모바일 메뉴 ---- */
  const body = document.body, closeNav = () => body.classList.remove("nav-open");
  $("#menuBtn").addEventListener("click", () => body.classList.toggle("nav-open"));
  $("#scrim").addEventListener("click", closeNav);
  $("#tabs").addEventListener("click", e => { if (e.target.closest(".tab")) closeNav(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeNav(); });

  /* ---- 사이드바 아이콘 ---- */
  const P = d => '<svg class="gi" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const ICONS = [
    ["일정", P('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>')],
    ["자료", P('<path d="M4 6a2 2 0 0 1 2-2h4l2 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>')],
    ["기본", P('<path d="M18 4H6l7 8-7 8h12"/>')],
    ["토폴로지", P('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>')],
    ["부품", P('<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>')],
    ["손실", P('<path d="M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0z"/>')],
    ["제어", P('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>')],
  ];
  const nav = $("#tabs"), crumb = document.querySelector(".crumb"), crumbHome = crumb.innerHTML;
  /* 상단 경로: 그룹 › 선택한 메뉴 */
  const updCrumb = () => {
    const on = nav.querySelector(".tab.on"); if (!on) { crumb.innerHTML = crumbHome; return; }
    let g = on.previousElementSibling; while (g && !g.classList.contains("grp")) g = g.previousElementSibling;
    const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    crumb.innerHTML = (g ? "<b>" + esc((g.lastElementChild || g).textContent.trim()) + "</b><i>›</i>" : "") + '<span class="cur">' + esc(on.textContent.trim()) + "</span>";
  };
  const decorate = () => {
    obs.disconnect(); updCrumb();
    nav.querySelectorAll(".grp").forEach(g => {
      if (g.querySelector(".gi")) return;
      const name = (g.lastElementChild ? g.lastElementChild.textContent : g.textContent) || "", hit = ICONS.find(i => name.includes(i[0]));
      const ic = document.createElement("span"); ic.className = "gicon"; ic.innerHTML = hit ? hit[1] : P('<circle cx="12" cy="12" r="3"/>');
      g.insertBefore(ic, g.children[1] || null);
    });
    obs.observe(nav, { childList: true });
  };
  const obs = new MutationObserver(decorate);
  decorate();

  /* ---- 메뉴를 바꿀 때 본문 카드가 부드럽게 올라오는 효과 ---- */
  const mainEl = $("#main"); let enterT = null;
  nav.addEventListener("click", e => {
    if (!e.target.closest(".tab")) return;
    mainEl.classList.remove("enter"); void mainEl.offsetWidth; mainEl.classList.add("enter"); mainEl.scrollTop = 0;
    clearTimeout(enterT); enterT = setTimeout(() => mainEl.classList.remove("enter"), 900);
  });

  /* ---- 슬라이더: 손잡이 앞쪽 트랙을 포인트 컬러로 채움 ---- */
  const paint = r => { const mn = +r.min || 0, mx = r.max === "" ? 100 : +r.max, p = mx > mn ? (r.value - mn) / (mx - mn) * 100 : 0; r.style.setProperty("--p", p + "%"); };
  const paintAll = () => document.querySelectorAll('input[type="range"]').forEach(paint);
  document.addEventListener("input", e => { if (e.target.matches && e.target.matches('input[type="range"]')) paint(e.target); });
  document.addEventListener("click", () => setTimeout(paintAll, 0));         // 초기화 버튼 등 값이 코드로 바뀌는 경우
  new MutationObserver(paintAll).observe($("#main"), { childList: true, subtree: true });
  paintAll();
})();
