/* Which page to show, and getting back to where you were. */
(function () {
  "use strict";
  const { $, all, esc } = X, app = $("#app"), NAV = { products: "cards", p: "cards", b: "banks", a: "agreements" };
  history.scrollRestoration = "manual"; let busy = true, width = innerWidth, wasPhone = X.phone.matches, first = true;
  X.alive = (m) => document.contains(m);
  X.lost = (main, text, href, label) => { document.title = "Not found · Card Agreements Database"; main.innerHTML = X.sheet('<h1 tabindex="-1">Not in the database</h1><p class="lede">' + esc(text) + ' It may come from an older build.</p><p class="row gap12"><a class="btn main" href="' + href + '">' + label + "</a></p>"); };

  async function go(stay) {
    busy = true; const { path, p } = X.parse(), i = path.indexOf("/"), saved = history.state || {}; let name = i < 0 ? path : path.slice(0, i), rest = i < 0 ? "" : path.slice(i + 1);
    if (name === "home") name = ""; if (!name && [...p.keys()].some((k) => k !== "by")) name = "agreements";         /* the oldest links: #/?bank=… */
    const y = stay != null ? stay : saved.y, here = NAV[name] || name, div = document.createElement("div"); X.redraw = X.focusQuery = null; X.say();
    document.body.dataset.page = name === "products" ? "cards" : name || "home"; document.body.classList.remove("trayed"); all("[data-nav]").forEach((a) => { if (a.dataset.nav === here) a.setAttribute("aria-current", name === here ? "page" : "true"); else a.removeAttribute("aria-current"); });
    app.replaceChildren(div); const slow = setTimeout(() => { if (!div.children.length) div.innerHTML = X.sheet('<p class="muted">Loading</p>'); }, 140); let at = null;
    try { if (X.route[name]) at = await X.route[name](div, rest, p, saved); else X.lost(div, "There is no page at this address.", "#/", "First page"); }
    catch (e) { console.error(e); if (X.alive(div)) div.innerHTML = X.sheet('<h1 tabindex="-1">This page could not be shown</h1><p class="lede">' + esc(e.message === "missing" ? "A data file is missing. If you copied this folder, copy all of data/ with it." : e.message) + '</p><p class="row gap12"><a class="btn main" href="#/">First page</a></p>'); }
    clearTimeout(slow); if (!X.alive(div)) return;
    if (y) scrollTo(0, y); else if (at) at.scrollIntoView({ block: "start" }); else scrollTo(0, 0);
    if (stay == null) { const link = saved.f && all("a", div).find((a) => a.getAttribute("href") === saved.f), t = link || at || $("h1", div); if (t && (!first || at)) t.focus({ preventScroll: true }); if (!first) X.live(document.title); } first = false;
    requestAnimationFrame(() => { if (y && Math.abs(scrollY - y) > 4) scrollTo(0, y); busy = false; });
  }
  addEventListener("hashchange", () => go());
  const keep = () => { if (!busy) X.keep({ y: Math.round(scrollY) }); }; let t; addEventListener("scroll", () => { clearTimeout(t); t = setTimeout(keep, 120); }, { passive: true });
  document.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest('a[href^="#/"]'); if (!a) return; clearTimeout(t); if (!busy) X.keep({ y: Math.round(scrollY), f: a.getAttribute("href") }); if (a.getAttribute("href") === location.hash) { e.preventDefault(); X.keep({ y: null, f: null }); go(); } }, true);
  let r; addEventListener("resize", () => { clearTimeout(r); r = setTimeout(() => { if (Math.abs(innerWidth - width) < 2) return; const big = Math.abs(innerWidth - width) > 80 || wasPhone !== X.phone.matches; width = innerWidth; wasPhone = X.phone.matches; if (X.redraw) X.redraw(); else if (big && !(document.activeElement && /INPUT|SELECT/.test(document.activeElement.tagName))) go(scrollY); }, 180); });

  const find = $("#find"); X.combo(find, $("#findlist"), X.finderItems, (z) => { if (z.href) { find.value = ""; find.blur(); location.hash = z.href; } else if ((z.text || "").trim()) { find.value = ""; find.blur(); location.hash = "#/cards?q=" + encodeURIComponent(z.text.trim()); } });
  document.addEventListener("keydown", (e) => { if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return; e.preventDefault(); if (X.focusQuery) X.focusQuery(); else ($("#hf") || find).focus(); });
  X.theme($("#theme")); $("#built").textContent = "Data built " + X.C.built + "."; go();
})();
