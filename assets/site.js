
const reveal = ()       => {
  const items = Array.from(document.querySelectorAll             ("[data-reveal]"));
  const seen = new Map                 ();
  for (const el of items) {
    const parent = el.parentElement ?? document.body;
    const i = seen.get(parent) ?? 0;
    el.style.setProperty("--i", String(Math.min(i, 6)));
    seen.set(parent, i + 1);
  }
  if (!("IntersectionObserver" in window)) { for (const el of items) el.classList.add("is-in"); return; }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
  for (const el of items) io.observe(el);
};

const picker = ()       => {
  const box = document.querySelector             ("[data-picker]");
  if (!box) return;
  box.hidden = false;
  const buttons = Array.from(box.querySelectorAll                   ("button"));
  const count = box.querySelector             ("[data-count]");
  const rows = Array.from(document.querySelectorAll               (".toc li[data-min]"));
  const groups = Array.from(document.querySelectorAll             ("[data-group]"));
  const apply = (btn                   )       => {
    const max = Number(btn.dataset.max ?? 999);
    const min = Number(btn.dataset.min ?? 0);
    let shown = 0;
    for (const r of rows) {
      const m = Number(r.dataset.min);
      const ok = m <= max && m >= min;
      r.hidden = !ok;
      if (ok) shown++;
    }
    for (const g of groups) g.classList.toggle("is-empty", !g.querySelector(".toc li:not([hidden])") && !!g.querySelector(".toc"));
    for (const b of buttons) b.setAttribute("aria-pressed", String(b === btn));
    if (count) count.textContent = `${shown} ${shown === 1 ? "story" : "stories"}`;
  };
  for (const b of buttons) b.addEventListener("click", () => apply(b));
};

                                                                                                                   
const norm = (s        )         => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
const squash = (s        )         => norm(s).replace(/[^a-z0-9+]/g, "");
const escHtml = (s        )         => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
let indexPromise                          = null;
const loadIndex = (url        )                   => {
  indexPromise ??= fetch(url).then((r) => {
    if (!r.ok) throw new Error(`Search index failed to load: ${r.status}`);
    return r.json()                    ;
  });
  return indexPromise;
};
const score = (e       , words          )         => {
  let total = 0;
  for (const w of words) {
    const sq = squash(w);
    const hit = (field        , weight        )         => (norm(field).includes(norm(w)) || (sq.length > 2 && squash(field).includes(sq)) ? weight : 0);
    const s = Math.max(hit(e.t, 10), hit(e.k, 8), hit(e.p, 5), hit(e.d, 4), hit(e.c + " " + e.e, 3), hit(e.b, 1));
    if (!s) return 0;
    total += s;
  }
  return total;
};
const snippet = (e       , words          )         => {
  const text = e.p + " " + e.b;
  const lower = norm(text);
  let at = -1;
  for (const w of words) { at = lower.indexOf(norm(w)); if (at >= 0) break; }
  const start = Math.max(0, at - 60);
  let out = escHtml((start > 0 ? "\u2026" : "") + text.slice(start, start + 170) + "\u2026");
  for (const w of words) if (w.length > 1) out = out.replace(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"), "<mark>$1</mark>");
  return out;
};
const search = ()       => {
  const forms = Array.from(document.querySelectorAll                 ("[data-search]"));
  for (const form of forms) {
    const input = form.querySelector                  ("input") ;
    const panel = form.querySelector             (".search__panel") ;
    const root = form.dataset.root ;
    let active = -1;
    const options = ()                      => Array.from(panel.querySelectorAll                   ("[role=option]"));
    const close = ()       => { panel.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); active = -1; };
    const setActive = (i        )       => {
      const opts = options();
      if (!opts.length) return;
      active = (i + opts.length) % opts.length;
      opts.forEach((o, n) => o.setAttribute("aria-selected", String(n === active)));
      input.setAttribute("aria-activedescendant", opts[active].id);
      opts[active].scrollIntoView({ block: "nearest" });
    };
    const render = async ()                => {
      const q = input.value.trim();
      if (!q) { close(); return; }
      const entries = await loadIndex(form.dataset.index );
      const words = q.split(/\s+/).filter(Boolean);
      const hits = entries.map((e) => ({ e, s: score(e, words) })).filter((h) => h.s > 0).sort((a, b) => b.s - a.s);
      const id = input.id;
      panel.innerHTML = hits.length
        ? `<p class="search__count">${hits.length} ${hits.length === 1 ? "story" : "stories"}</p>` + hits.slice(0, 8).map((h, n) => `<a role="option" id="${id}-opt-${n}" aria-selected="false" href="${root}${h.e.u}"><span class="search__t">${escHtml(h.e.t)}</span><span class="search__m">${escHtml(h.e.e)} / ${escHtml(h.e.c)}, ${h.e.m} min</span><span class="search__s">${snippet(h.e, words)}</span></a>`).join("") + (hits.length > 8 ? `<p class="search__more">Showing the best 8. Add a word to narrow it down.</p>` : "")
        : `<p class="search__none">No stories match \u201c${escHtml(q)}\u201d. Try a compound like BPC-157, or a topic like sleep, or <a href="${root}topics/">browse every topic</a>.</p>`;
      panel.hidden = false;
      input.setAttribute("aria-expanded", "true");
      active = -1;
    };
    input.addEventListener("input", () => { void render(); });
    input.addEventListener("focus", () => { void loadIndex(form.dataset.index ); if (input.value.trim()) void render(); });
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowDown") { ev.preventDefault(); if (panel.hidden) void render(); setActive(active + 1); }
      else if (ev.key === "ArrowUp") { ev.preventDefault(); setActive(active - 1); }
      else if (ev.key === "Escape") { if (!panel.hidden) { ev.preventDefault(); close(); } else { input.value = ""; } }
      else if (ev.key === "Enter") {
        const opts = options();
        const target = opts[active >= 0 ? active : 0];
        if (target) { ev.preventDefault(); window.location.href = target.href; }
      }
    });
    form.addEventListener("submit", (ev) => { if (options().length) ev.preventDefault(); });
    document.addEventListener("click", (ev) => { if (!form.contains(ev.target        )) close(); });
    const q = new URLSearchParams(window.location.search).get("q");
    if (q && forms[0] === form) { input.value = q; openFinder(); input.dispatchEvent(new Event("input")); }
  }
  document.addEventListener("keydown", (ev) => {
    const t = ev.target instanceof Element ? ev.target : null;
    if (ev.key !== "/" || ev.metaKey || ev.ctrlKey || t?.closest("input, textarea, select, [contenteditable]")) return;
    ev.preventDefault();
    openFinder();
  });
};

const openFinder = ()       => {
  const d = document.querySelector                   ("[data-finder]");
  if (!d) return;
  if (!d.open) d.showModal();
  d.querySelector                  ("input")?.focus();
};
const finder = ()       => {
  const d = document.querySelector                   ("[data-finder]");
  if (!d) return;
  for (const a of Array.from(document.querySelectorAll                   ("[data-find]"))) {
    a.addEventListener("click", (ev) => { ev.preventDefault(); openFinder(); });
  }
  d.querySelector("[data-finder-close]")?.addEventListener("click", () => d.close());
  d.addEventListener("click", (ev) => { if (ev.target === d) d.close(); });
  const input = d.querySelector                  ("input") ;
  const empty = d.querySelector             ("[data-finder-empty]") ;
  input.addEventListener("input", () => { empty.hidden = input.value.trim() !== ""; });
};

const secnav = ()       => {
  const nav = document.querySelector             ("[data-secnav]");
  const head = document.querySelector             (".mh");
  if (!nav || !head) return;
  const logo = nav.querySelector             (".secnav__logo");
  const list = nav.querySelector             (".secnav__list");
  if (!logo || !list) throw new Error("Section bar is missing its name or its list");
  const measure = ()       => {
    const gap = parseFloat(getComputedStyle(nav.querySelector(".secnav__in") ).columnGap) || 0;
    const shift = logo.offsetWidth ? logo.offsetLeft + logo.offsetWidth + gap - list.offsetLeft : 0;
    nav.style.setProperty("--logo-w", `${Math.max(0, Math.round(shift))}px`);
  };
  new ResizeObserver(measure).observe(logo);
  new ResizeObserver(measure).observe(nav);
  new IntersectionObserver(([e]) => nav.classList.toggle("is-stuck", !e.isIntersecting && e.boundingClientRect.bottom <= 0)).observe(head);
};

const filter = ()       => {
  const box = document.querySelector             ("[data-filter]");
  const list = document.querySelector             ("[data-list]");
  if (!box || !list) return;
  box.hidden = false;
  const buttons = Array.from(box.querySelectorAll                   ("button"));
  const count = box.querySelector             ("[data-filter-count]");
  const items = Array.from(list.querySelectorAll             (".card"));
  for (const b of buttons) b.addEventListener("click", () => {
    const ev = b.dataset.ev ?? "";
    let shown = 0;
    for (const it of items) { const ok = !ev || it.dataset.evidence === ev; it.hidden = !ok; if (ok) shown++; }
    for (const x of buttons) x.setAttribute("aria-pressed", String(x === b));
    if (count) count.textContent = `${shown} ${shown === 1 ? "story" : "stories"}`;
  });
};

const onPage = ()       => {
  const d = document.querySelector                    (".onpage details");
  if (d && window.matchMedia("(max-width: 63.99em)").matches) d.open = false;
};

const ladderPick = ()       => {
  const box = document.querySelector             ("[data-ladder]");
  if (!box) return;
  box.classList.add("is-live");
  const tabs = Array.from(box.querySelectorAll                   ("[role=tab]"));
  const show = (t                   , focus = false)       => {
    for (const x of tabs) {
      const on = x === t;
      x.setAttribute("aria-selected", String(on));
      x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute("aria-controls") ) .hidden = !on;
    }
    if (focus) t.focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => show(t));
    t.addEventListener("keydown", (ev) => {
      const d = ev.key === "ArrowRight" || ev.key === "ArrowDown" ? 1 : ev.key === "ArrowLeft" || ev.key === "ArrowUp" ? -1 : 0;
      if (d) { ev.preventDefault(); show(tabs[(i + d + tabs.length) % tabs.length], true); }
    });
  });
  show(tabs.find((t) => t.getAttribute("aria-selected") === "true") ?? tabs[0]);
};

reveal();
finder();
secnav();
picker();
ladderPick();
search();
filter();
onPage();
