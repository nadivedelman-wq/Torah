/* Daily Torah – single-page app, no build step required. */
(function () {
  "use strict";

  const TZ = "America/New_York";
  // Day 0 of the rotation. The email script (scripts/send_reminder.py) uses the same date.
  const EPOCH_UTC = Date.UTC(2026, 0, 1);
  const STORE_KEY = "dailyTorah.v1";

  const app = document.getElementById("app");
  let DATA = null;
  let ROTATION = [];      // short divrei Torah: the daily pick
  let DEEP_ROTATION = []; // long-form sections: the daily "Go deeper" pick

  /* ---------- Dates ---------- */

  // Today's calendar date in New York, as {y, m, d}.
  function nyDate(date = new Date()) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(date);
    const get = (t) => Number(parts.find((p) => p.type === t).value);
    return { y: get("year"), m: get("month"), d: get("day") };
  }
  function dateKey({ y, m, d }) {
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  function dayIndex(nd = nyDate()) {
    return Math.floor((Date.UTC(nd.y, nd.m - 1, nd.d) - EPOCH_UTC) / 86400000);
  }
  function shiftKey(key, days) {
    const [y, m, d] = key.split("-").map(Number);
    const t = new Date(Date.UTC(y, m - 1, d + days));
    return dateKey({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() });
  }

  function showHebrewDate() {
    const el = document.getElementById("hebrew-date");
    try {
      const heb = new Intl.DateTimeFormat("en-u-ca-hebrew", {
        timeZone: TZ, day: "numeric", month: "long", year: "numeric",
      }).format(new Date());
      el.textContent = heb;
    } catch (e) {
      el.textContent = "";
    }
  }

  /* ---------- Rotation ----------
     Interleave sections round-robin (in the order the sections are listed),
     so consecutive days cover different topics. Must match send_reminder.py. */
  function buildRotation(data, long = false) {
    const buckets = data.sections
      .filter((s) => !!s.long === long)
      .map((s) => data.divrei.filter((d) => d.section === s.id));
    const out = [];
    const max = Math.max(...buckets.map((b) => b.length));
    for (let i = 0; i < max; i++) {
      for (const b of buckets) if (i < b.length) out.push(b[i]);
    }
    return out;
  }
  function pickForToday(list) {
    const n = list.length;
    return list[((dayIndex() % n) + n) % n];
  }
  const todaysDvar = () => pickForToday(ROTATION);
  const todaysDeep = () => pickForToday(DEEP_ROTATION);

  /* ---------- Progress (saved in this browser) ---------- */

  function loadStore() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || { learned: {}, days: [] }; }
    catch (e) { return { learned: {}, days: [] }; }
  }
  function saveStore(s) { localStorage.setItem(STORE_KEY, JSON.stringify(s)); }

  function markLearned(id) {
    const s = loadStore();
    const today = dateKey(nyDate());
    s.learned[id] = today;
    if (!s.days.includes(today)) s.days.push(today);
    saveStore(s);
  }
  function unmarkLearned(id) {
    const s = loadStore();
    delete s.learned[id];
    saveStore(s);
  }
  function streak() {
    const days = new Set(loadStore().days);
    let key = dateKey(nyDate());
    if (!days.has(key)) key = shiftKey(key, -1); // today not done yet: streak still alive from yesterday
    let count = 0;
    while (days.has(key)) { count++; key = shiftKey(key, -1); }
    return count;
  }

  /* ---------- Helpers ---------- */

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
  const sectionById = (id) => DATA.sections.find((s) => s.id === id);
  const dvarById = (id) => DATA.divrei.find((d) => d.id === id);

  function dvarHTML(dvar, { label } = {}) {
    const sec = sectionById(dvar.section);
    const learned = loadStore().learned[dvar.id];
    return `
      <article class="dvar">
        ${label ? `<p class="eyebrow">${esc(label)}</p>` : ""}
        <h1>${esc(dvar.title)}</h1>
        <div class="dvar-meta">
          <a class="chip" href="#/section/${sec.id}">${sec.icon} ${esc(sec.name)}</a>
          <span>⏱ ${dvar.minutes} min</span>
        </div>
        ${dvar.theme ? `<div class="theme"><strong>The central idea</strong>${esc(dvar.theme)}</div>` : ""}
        <div class="dvar-body">${dvar.body.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
        ${(dvar.parts || []).map((part) => `
          <section class="part ${part.story ? "part-story" : ""}">
            <h2>${esc(part.heading)}</h2>
            ${part.story ? `<p class="part-label">📖 Story</p>` : ""}
            ${part.source ? `<p class="part-source">${esc(part.source)}</p>` : ""}
            <div class="dvar-body">${part.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
          </section>`).join("")}
        <div class="takeaway"><strong>Take it with you</strong>${esc(dvar.takeaway)}</div>
        <p class="source">Source: ${esc(dvar.source)}</p>
        <div class="actions">
          <button class="btn ${learned ? "btn-done" : "btn-primary"}" data-learn="${dvar.id}">
            ${learned ? "✓ Learned" : "Mark as learned"}
          </button>
          <a class="btn" href="#/random">Another one →</a>
          <button class="btn" data-share="${dvar.id}">Share</button>
        </div>
      </article>`;
  }

  function listHTML(items) {
    const learned = loadStore().learned;
    if (!items.length) return `<p class="muted">Nothing found.</p>`;
    return `<ul class="list">${items.map((d) => {
      const sec = sectionById(d.section);
      return `<li><a href="#/dvar/${d.id}">
        <span><span class="list-title">${esc(d.title)}</span><br>
        <span class="list-sub">${sec.icon} ${esc(sec.name)} · ${d.minutes} min${d.parts ? " · long read" : ""}</span></span>
        ${learned[d.id] ? `<span class="check">✓ learned</span>` : ""}
      </a></li>`;
    }).join("")}</ul>`;
  }

  function deepCardHTML(d) {
    if (!d) return "";
    const sec = sectionById(d.section);
    const learned = loadStore().learned[d.id];
    return `
      <a class="deep-card" href="#/dvar/${d.id}">
        <p class="eyebrow">Go deeper today · ${sec.icon} ${esc(sec.name)} · ${d.minutes} min</p>
        <h2>${esc(d.title)}</h2>
        <p>${esc(d.theme || d.body[0])}</p>
        <span class="deep-cta">${learned ? "✓ Learned · read again" : "Read the full dvar Torah"} →</span>
      </a>`;
  }

  function sectionsGridHTML() {
    return `<div class="grid">${DATA.sections.map((s) => {
      const n = DATA.divrei.filter((d) => d.section === s.id).length;
      return `<a class="card" href="#/section/${s.id}">
        <div class="card-icon">${s.icon}</div>
        <h3>${esc(s.name)}</h3>
        <div class="heb">${esc(s.hebrew)}</div>
        <p>${esc(s.description)}</p>
        <div class="count">${n} divrei Torah${s.long ? " · long reads" : ""}</div>
      </a>`;
    }).join("")}</div>`;
  }

  /* ---------- Views ---------- */

  function viewToday() {
    const dvar = todaysDvar();
    const s = loadStore();
    const total = Object.keys(s.learned).length;
    const str = streak();
    app.innerHTML = `
      <div class="stats">
        <div class="stat"><b>${str} 🔥</b><span>day streak</span></div>
        <div class="stat"><b>${total}</b><span>learned of ${DATA.divrei.length}</span></div>
      </div>
      ${dvarHTML(dvar, { label: "Today's Torah" })}
      ${deepCardHTML(todaysDeep())}
      <section class="block">
        <h2>Learn more by topic</h2>
        <p class="muted">Pick a section and learn something else anytime.</p>
        ${sectionsGridHTML()}
      </section>`;
  }

  function viewSections() {
    app.innerHTML = `
      <div class="section-head">
        <h1>Sections</h1>
        <p class="muted">Choose a topic to learn.</p>
      </div>
      ${sectionsGridHTML()}`;
  }

  function viewSection(id) {
    const sec = sectionById(id);
    if (!sec) return viewNotFound();
    const items = DATA.divrei.filter((d) => d.section === id);
    app.innerHTML = `
      <a class="back" href="#/sections">← All sections</a>
      <div class="section-head">
        <p class="eyebrow">${esc(sec.hebrew)}</p>
        <h1>${sec.icon} ${esc(sec.name)}</h1>
        <p class="muted">${esc(sec.description)}</p>
      </div>
      ${listHTML(items)}
      <div class="actions"><a class="btn" href="#/random/${id}">Random from ${esc(sec.name)} →</a></div>`;
  }

  function viewDvar(id) {
    const dvar = dvarById(id);
    if (!dvar) return viewNotFound();
    const sec = sectionById(dvar.section);
    app.innerHTML = `
      <a class="back" href="#/section/${sec.id}">← ${esc(sec.name)}</a>
      ${dvarHTML(dvar)}`;
  }

  let browseState = { q: "", section: "" };
  function viewAll() {
    app.innerHTML = `
      <div class="section-head">
        <h1>Browse</h1>
        <p class="muted">Every dvar Torah on the site. Search by word, topic or source.</p>
      </div>
      <input class="search" type="search" placeholder="Search… (e.g. Shabbos, anger, Rambam)" value="${esc(browseState.q)}">
      <div class="filters">
        <button class="filter ${browseState.section ? "" : "on"}" data-filter="">All</button>
        ${DATA.sections.map((s) => `<button class="filter ${browseState.section === s.id ? "on" : ""}" data-filter="${s.id}">${s.icon} ${esc(s.name)}</button>`).join("")}
      </div>
      <div id="results"></div>`;
    const input = app.querySelector(".search");
    const render = () => {
      const q = browseState.q.trim().toLowerCase();
      const items = DATA.divrei.filter((d) => {
        if (browseState.section && d.section !== browseState.section) return false;
        if (!q) return true;
        const partText = (d.parts || []).flatMap((p) => [p.heading, p.source || "", ...p.paragraphs]);
        return [d.title, d.source, d.takeaway, d.theme || "", ...d.body, ...partText, sectionById(d.section).name]
          .join(" ").toLowerCase().includes(q);
      });
      document.getElementById("results").innerHTML = listHTML(items);
    };
    input.addEventListener("input", () => { browseState.q = input.value; render(); });
    app.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => {
      browseState.section = b.dataset.filter;
      app.querySelectorAll("[data-filter]").forEach((x) => x.classList.toggle("on", x === b));
      render();
    }));
    render();
  }

  function goRandom(sectionId) {
    let pool = sectionId ? DATA.divrei.filter((d) => d.section === sectionId) : DATA.divrei;
    const learned = loadStore().learned;
    const fresh = pool.filter((d) => !learned[d.id]);
    if (fresh.length) pool = fresh; // prefer ones not learned yet
    const pick = pool[Math.floor(Math.random() * pool.length)];
    location.replace(`#/dvar/${pick.id}`);
  }

  function viewNotFound() {
    app.innerHTML = `<p class="loading">Not found. <a href="#/">Go to today's Torah</a></p>`;
  }

  /* ---------- Router ---------- */

  function route() {
    const parts = (location.hash.replace(/^#\/?/, "") || "").split("/");
    const [page, arg] = parts;
    document.querySelectorAll(".nav a").forEach((a) => {
      const target = a.getAttribute("href").replace(/^#\/?/, "");
      a.classList.toggle("active", target === (page || "") && page !== "random");
    });
    if (!page || page === "today") viewToday();
    else if (page === "sections") viewSections();
    else if (page === "section") viewSection(arg);
    else if (page === "dvar") viewDvar(arg);
    else if (page === "all") viewAll();
    else if (page === "random") return goRandom(arg);
    else viewNotFound();
    window.scrollTo(0, 0);
  }

  app.addEventListener("click", async (e) => {
    const learnBtn = e.target.closest("[data-learn]");
    if (learnBtn) {
      const id = learnBtn.dataset.learn;
      if (loadStore().learned[id]) unmarkLearned(id); else markLearned(id);
      const y = window.scrollY;
      route();
      window.scrollTo(0, y);
      return;
    }
    const shareBtn = e.target.closest("[data-share]");
    if (shareBtn) {
      const dvar = dvarById(shareBtn.dataset.share);
      const url = `${location.origin}${location.pathname}#/dvar/${dvar.id}`;
      try {
        if (navigator.share) await navigator.share({ title: dvar.title, text: dvar.takeaway, url });
        else { await navigator.clipboard.writeText(url); shareBtn.textContent = "Link copied!"; }
      } catch (err) { /* user cancelled */ }
    }
  });

  /* ---------- Boot ---------- */

  showHebrewDate();
  fetch("data/divrei-torah.json", { cache: "no-cache" })
    .then((r) => r.json())
    .then((data) => {
      DATA = data;
      ROTATION = buildRotation(data);
      DEEP_ROTATION = buildRotation(data, true);
      window.addEventListener("hashchange", route);
      route();
    })
    .catch(() => {
      app.innerHTML = `<p class="loading">Couldn't load the learning. Please refresh the page.</p>`;
    });
})();
