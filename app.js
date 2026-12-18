/* Card Agreements Database explorer. Plain script, no build step, opens from the folder. */
(function () {
  "use strict";
  var REPO = "https://github.com/danielmangrum/card-agreements-database";
  var IDX = window.CCA_INDEX, C = {}, ROWS = IDX.rows, INFO = IDX.info, app = document.getElementById("app");
  IDX.cols.forEach(function (c, i) { C[c] = i; });
  var PRODS = window.CCA_PRODUCTS || { cols: [], rows: [] }, P = {};
  PRODS.cols.forEach(function (c, i) { P[c] = i; });
  var MKT = window.CCA_MARKET || null;
  var QUARTERS = INFO.quarter_list, BITS = INFO.mask_bits, LATEST = QUARTERS[QUARTERS.length - 1];
  var PAGE = 50;
  var DEFAULTS = { q: "", bank: "", linked: "", etype: "", type: "", year: "", fee: "", mp: "", plan: "", di: "", arb: "", chk: "",
                   late_lo: "", late_hi: "", apr_lo: "", apr_hi: "", product: "", sort: "issuer", dir: "1", p: "0" };
  var PDEFAULTS = { q: "", bank: "", type: "", filed: "", group: "", sort: "n_quarters", dir: "-1", p: "0" };
  var state = {}, pstate = {}, lastBrowse = "#/agreements", lastProducts = "#/products";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function qlabel(q) { return q ? q.replace("_", " ") : ""; }
  function money(v) { return v == null ? "" : "$" + (Number.isInteger(v) ? v : v.toFixed(2)); }
  function pct(v, d) { return v == null ? "" : (+v).toFixed(d == null ? 1 : d).replace(/\.0+$/, "") + "%"; }
  function share(v) { return v == null ? "" : Math.round(v * 100) + "%"; }
  function words(s) { return String(s).replace(/_/g, " "); }
  function fold(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function num(s) { var v = parseFloat(s); return isNaN(v) ? null : v; }
  function n0(v) { return v == null ? "" : Number(v).toLocaleString(); }

  /* --------------------------------------------------------- quarters */
  function maskOf(list) {
    var m = [];
    for (var i = 0; i < Math.ceil(QUARTERS.length / BITS); i++) m.push(0);
    list.forEach(function (q) { var k = QUARTERS.indexOf(q); if (k >= 0) m[Math.floor(k / BITS)] |= 1 << (k % BITS); });
    return m;
  }
  function hits(mask, m) {
    for (var i = 0; i < m.length; i++) if (mask[i] & m[i]) return true;
    return false;
  }
  function inMask(mask, k) { return !!(mask[Math.floor(k / BITS)] & (1 << (k % BITS))); }
  var YEARS = [], YEARMASK = {};
  QUARTERS.forEach(function (q) { var y = q.slice(0, 4); if (YEARS.indexOf(y) < 0) YEARS.unshift(y); });
  YEARS.forEach(function (y) { YEARMASK[y] = maskOf(QUARTERS.filter(function (q) { return q.slice(0, 4) === y; })); });
  YEARMASK.latest = maskOf([LATEST]);
  var CAL = (function () {          // every calendar quarter from the first to the latest
    var out = [], y0 = +QUARTERS[0].slice(0, 4), y1 = +LATEST.slice(0, 4);
    for (var y = y0; y <= y1; y++) for (var k = 1; k <= 4; k++) { var q = y + "_Q" + k; if (q >= QUARTERS[0] && q <= LATEST) out.push(q); }
    return out;
  })();
  var MISSING = CAL.filter(function (q) { return QUARTERS.indexOf(q) < 0; });
  var PARTIAL = (MKT && MKT.partial) || { "2015_Q4": "11 large issuers only", "2019_Q2": "about 70 issuers missing" };

  /* --------------------------------------------------------- state in the address */
  function readState(qs, defs) {
    var p = new URLSearchParams(qs || ""), s = {};
    Object.keys(defs).forEach(function (k) { s[k] = p.has(k) ? p.get(k) : defs[k]; });
    return s;
  }
  function hashOf(route, st, defs) {
    var p = new URLSearchParams();
    Object.keys(defs).forEach(function (k) { if (st[k] !== defs[k]) p.set(k, st[k]); });
    var s = p.toString();
    return "#/" + route + (s ? "?" + s : "");
  }
  function stateHash() { return hashOf("agreements", state, DEFAULTS); }
  function pushState() { lastBrowse = stateHash(); history.replaceState(null, "", lastBrowse); }
  var FILTER_KEYS = ["q", "bank", "linked", "etype", "type", "year", "fee", "mp", "plan", "di", "arb", "chk", "late_lo", "late_hi", "apr_lo", "apr_hi", "product"];
  function activeCount(keys, st) { return keys.filter(function (k) { return st[k] !== ""; }).length; }

  /* --------------------------------------------------------- lookups */
  var LIN = INFO.lineages || {}, LINHAY = {};
  Object.keys(LIN).forEach(function (k) { LINHAY[k] = fold(LIN[k].search); });
  var HAY = ROWS.map(function (r) { return fold((r[C.bank] || "") + " " + (r[C.issuer] || "") + " " + (r[C.products] || "") + " " + (r[C.installment_plan_names] || "") + " " + (r[C.programme_brand] || "")); });
  var OWNHAY = ROWS.map(function (r) { return fold((r[C.issuer] || "") + " " + (r[C.bank] || "")); });
  var BANKHAY = ROWS.map(function (r, i) { return OWNHAY[i] + " " + (LINHAY[r[C.lineage_id]] || ""); });
  var BYID = {};
  ROWS.forEach(function (r, i) { r._i = i; BYID[r[C.agreement_id]] = r; });
  var PBYID = {}, PHAY = [];
  PRODS.rows.forEach(function (r, i) {
    r._i = i; PBYID[r[P.product_id]] = r;
    PHAY.push(fold(r[P.product_name] + " " + (r[P.other_names] || "") + " " + (r[P.lineage_name] || "") + " " + (LINHAY[r[P.lineage_id]] || "")));
  });
  var LINPROD = {};
  PRODS.rows.forEach(function (r) { (LINPROD[r[P.lineage_id]] = LINPROD[r[P.lineage_id]] || []).push(r); });
  var LINAG = {};
  ROWS.forEach(function (r) { (LINAG[r[C.lineage_id]] = LINAG[r[C.lineage_id]] || []).push(r); });
  var MAJOR_LIN = {};
  PRODS.rows.forEach(function (r) { if (r[P.major]) MAJOR_LIN[r[P.lineage_id]] = 1; });
  var ISSUERS = (function () {
    var n = {};
    ROWS.forEach(function (r) { var l = LIN[r[C.lineage_id]]; var k = l ? l.name : r[C.issuer]; n[k] = (n[k] || 0) + 1; });
    return Object.keys(n).sort(function (a, b) { return n[b] - n[a]; }).slice(0, 400).sort();
  })();
  var ETYPES = { bank: "bank", credit_union: "credit union", thrift: "savings bank or thrift", finance_company: "finance company", retailer: "retailer", other: "other" };
  var SEGMENTS = (function () {
    var s = {};
    ROWS.forEach(function (r) { if (r[C.card_segment]) s[r[C.card_segment]] = 1; });
    return Object.keys(s).sort();
  })();
  function linName(lid) { return LIN[lid] ? LIN[lid].name : lid; }
  function prodLink(pid) {
    var r = PBYID[pid];
    return r ? '<a href="#/p/' + esc(pid) + '">' + esc(r[P.product_name]) + "</a>" : "";
  }

  /* --------------------------------------------------------- charts (inline SVG) */
  var NS = "http://www.w3.org/2000/svg";
  function S(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  function H(tag, cls, text, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function nice(lo, hi, n) {
    if (lo === hi) { lo -= 1; hi += 1; }
    var span = hi - lo, step = Math.pow(10, Math.floor(Math.log10(span / n))), err = n / span * step;
    if (err <= 0.15) step *= 10; else if (err <= 0.35) step *= 5; else if (err <= 0.75) step *= 2;
    var a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, t = [];
    for (var v = a; v <= b + step / 2; v += step) t.push(+v.toFixed(10));
    return t;
  }
  /* spec: {title, sub, series:[{label, color, values, lo, hi, n}], quarters, fmt, height, width, zero, step, note, csv} */
  function lineChart(host, spec) {
    var fig = H("figure", "viz", null, host);
    var cap = H("figcaption", null, null, fig);
    H("b", null, spec.title, cap);
    if (spec.sub) H("span", null, spec.sub, cap);
    var series = spec.series.filter(function (s) { return s.values && s.values.some(function (v) { return v != null; }); });
    if (series.length > 1) {
      var lg = H("div", "legend", null, fig);
      series.forEach(function (s) {
        var it = H("span", "key", null, lg);
        var k = H("i", s.dash ? "dash" : null, null, it); k.style.background = s.color;
        H("span", null, s.label, it);
      });
    }
    var wrap = H("div", "plot", null, fig);
    var W = Math.round(wrap.clientWidth) || spec.width || 640, Ht = spec.height || 230;   // draw at the real width, so text keeps its size
    var m = { l: 46, r: spec.endLabels === false || series.length > 3 || W < 360 ? 14 : 96, t: 10, b: 22 };
    var skip = spec.skip || PARTIAL, qs = spec.quarters, pos = {};
    qs.forEach(function (q, i) { pos[q] = i; });
    var cx = function (q) { return m.l + CAL.indexOf(q) / (CAL.length - 1) * (W - m.l - m.r); };
    var vals = [];
    series.forEach(function (s) {
      ["values", "lo", "hi"].forEach(function (k) { (s[k] || []).forEach(function (v, i) { if (v != null && !skip[qs[i]]) vals.push(v); }); });
    });
    if (spec.extra) vals = vals.concat(spec.extra);
    if (!vals.length) { H("p", "muted small", "No data for this selection.", wrap); return fig; }
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (spec.zero !== false && lo > 0 && (spec.zero || lo < (hi - lo) * 1.2)) lo = 0;
    if (spec.max != null) hi = Math.max(hi, spec.max);
    if (spec.min != null) lo = Math.min(lo, spec.min);
    var ticks = nice(lo, hi, 4), y0 = ticks[0], y1 = ticks[ticks.length - 1];
    var cy = function (v) { return m.t + (1 - (v - y0) / (y1 - y0)) * (Ht - m.t - m.b); };
    var svg = S("svg", { viewBox: "0 0 " + W + " " + Ht, role: "img", "aria-label": spec.title }, wrap);
    var fmt = spec.fmt || function (v) { return String(v); };
    ticks.forEach(function (t) {
      S("line", { x1: m.l, x2: W - m.r, y1: cy(t), y2: cy(t), "class": t === y0 ? "axis" : "grid" }, svg);
      var tx = S("text", { x: m.l - 6, y: cy(t) + 3.5, "text-anchor": "end", "class": "tick" }, svg);
      tx.textContent = (spec.tickFmt || fmt)(t);
    });
    var every = W < 400 ? 4 : (CAL.length > 40 ? 2 : 1);
    CAL.forEach(function (q) {
      var y = +q.slice(0, 4);
      if (q.slice(5) === "Q1" && (y - +CAL[0].slice(0, 4)) % every === 0) {
        var tx = S("text", { x: cx(q), y: Ht - 6, "text-anchor": "middle", "class": "tick" }, svg);
        tx.textContent = String(y);
      }
    });
    MISSING.forEach(function (q) {          // quarters the CFPB never published
      var x = cx(q), w = (W - m.l - m.r) / (CAL.length - 1);
      S("rect", { x: x - w / 2, y: m.t, width: w, height: Ht - m.t - m.b, "class": "gapband" }, svg);
    });
    function segs(arr) {                    // runs of consecutive calendar quarters with data
      var out = [], cur = [];
      CAL.forEach(function (q) {
        var i = pos[q], v = i == null ? null : arr[i];
        if (v == null || skip[q]) { if (cur.length) out.push(cur); cur = []; }
        else cur.push([q, v, i]);
      });
      if (cur.length) out.push(cur);
      return out;
    }
    series.forEach(function (s) {
      if (s.lo && s.hi && spec.band !== false) {
        segs(s.lo).forEach(function () {});
        var pts = [], back = [];
        CAL.forEach(function (q) {
          var i = pos[q];
          var a = i == null ? null : s.lo[i], b = i == null ? null : s.hi[i];
          if (a == null || b == null || skip[q]) {
            if (pts.length) S("polygon", { points: pts.concat(back.reverse()).join(" "), fill: s.color, "class": "band" }, svg);
            pts = []; back = [];
          } else { pts.push(cx(q) + "," + cy(b)); back.push(cx(q) + "," + cy(a)); }
        });
        if (pts.length) S("polygon", { points: pts.concat(back.reverse()).join(" "), fill: s.color, "class": "band" }, svg);
      }
      segs(s.values).forEach(function (run) {
        var d = "";
        run.forEach(function (p, k) {
          var x = cx(p[0]), y = cy(p[1]);
          if (!k) d += "M" + x + " " + y;
          else if (spec.step) d += "H" + x + "V" + y;
          else d += "L" + x + " " + y;
        });
        if (run.length === 1) S("circle", { cx: cx(run[0][0]), cy: cy(run[0][1]), r: 3, fill: s.color }, svg);
        S("path", { d: d, stroke: s.color, "class": "line" + (s.dash ? " dashed" : "") }, svg);
      });
    });
    // end markers and labels (dropped when they would collide; the legend carries identity)
    var ends = series.map(function (s) {
      for (var k = CAL.length - 1; k >= 0; k--) {
        var i = pos[CAL[k]];
        if (i != null && s.values[i] != null && !skip[CAL[k]]) return { s: s, q: CAL[k], v: s.values[i] };
      }
      return null;
    }).filter(Boolean);
    ends.forEach(function (e) { S("circle", { cx: cx(e.q), cy: cy(e.v), r: 4, fill: e.s.color, "class": "end" }, svg); });
    var ys = ends.map(function (e) { return cy(e.v); }).sort(function (a, b) { return a - b; });
    var clash = ys.some(function (y, k) { return k && y - ys[k - 1] < 13; });
    if (m.r > 20 && !clash) ends.forEach(function (e) {
      var t = S("text", { x: cx(e.q) + 8, y: cy(e.v) + 4, "class": "endlabel" }, svg);
      t.textContent = fmt(e.v) + (series.length > 1 ? " " + (e.s.short || e.s.label) : "");
    });
    // crosshair and tooltip
    var cross = S("line", { y1: m.t, y2: Ht - m.b, "class": "cross", visibility: "hidden" }, svg);
    var hit = S("rect", { x: m.l, y: 0, width: W - m.l - m.r, height: Ht, fill: "transparent", tabindex: "0", "class": "hit" }, svg);
    var tip = H("div", "tip", null, wrap);
    var dataQ = CAL.filter(function (q) { return pos[q] != null && !skip[q] && series.some(function (s) { return s.values[pos[q]] != null; }); });
    var cur = dataQ.length - 1;
    function show(k) {
      if (!dataQ.length) return;
      cur = Math.max(0, Math.min(dataQ.length - 1, k));
      var q = dataQ[cur], i = pos[q], x = cx(q);
      cross.setAttribute("x1", x); cross.setAttribute("x2", x); cross.setAttribute("visibility", "visible");
      tip.textContent = "";
      H("div", "tq", qlabel(q), tip);
      series.forEach(function (s) {
        var row = H("div", "tr", null, tip), key = H("i", null, null, row);
        key.style.background = s.color;
        H("b", null, s.values[i] == null ? "–" : fmt(s.values[i]), row);
        H("span", null, s.label + (s.lo && s.lo[i] != null ? " (middle half " + fmt(s.lo[i]) + "–" + fmt(s.hi[i]) + ")" : "") +
          (s.n && s.n[i] != null ? ", n=" + Number(s.n[i]).toLocaleString() : ""), row);
      });
      if (spec.note && spec.note[q]) H("div", "tn", spec.note[q], tip);
      tip.style.display = "block";
      var bw = wrap.getBoundingClientRect().width, px = x / W * bw;
      tip.style.left = Math.min(Math.max(0, px + 12), Math.max(0, bw - tip.offsetWidth - 4)) + "px";
      if (px + 12 + tip.offsetWidth > bw) tip.style.left = Math.max(0, px - tip.offsetWidth - 12) + "px";
    }
    function hide() { cross.setAttribute("visibility", "hidden"); tip.style.display = "none"; }
    hit.addEventListener("pointermove", function (ev) {
      var r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W, best = 0, bd = 1e9;
      dataQ.forEach(function (q, k) { var d = Math.abs(cx(q) - x); if (d < bd) { bd = d; best = k; } });
      show(best);
    });
    hit.addEventListener("pointerleave", hide);
    hit.addEventListener("focus", function () { show(cur); });
    hit.addEventListener("blur", hide);
    hit.addEventListener("keydown", function (ev) {
      if (ev.key === "ArrowLeft") { ev.preventDefault(); show(cur - 1); }
      if (ev.key === "ArrowRight") { ev.preventDefault(); show(cur + 1); }
    });
    // table view and CSV
    var det = H("details", "vdata", null, fig);
    H("summary", null, "Data", det);
    var tw = H("div", "tablewrap", null, det), tb = H("table", null, null, tw), hr = H("tr", null, null, H("thead", null, null, tb));
    H("th", null, "Quarter", hr);
    series.forEach(function (s) { H("th", "num", s.label, hr); if (s.lo) { H("th", "num", "25th pct.", hr); H("th", "num", "75th pct.", hr); } });
    var body = H("tbody", null, null, tb), csv = [["quarter"]];
    series.forEach(function (s) { csv[0].push(s.label); if (s.lo) csv[0].push(s.label + " p25", s.label + " p75"); });
    qs.forEach(function (q, i) {
      if (!series.some(function (s) { return s.values[i] != null; })) return;
      var tr = H("tr", null, null, body), line = [q];
      H("td", null, qlabel(q) + (skip[q] ? " (partial)" : ""), tr);
      series.forEach(function (s) {
        H("td", "num", s.values[i] == null ? "" : fmt(s.values[i]), tr); line.push(s.values[i] == null ? "" : s.values[i]);
        if (s.lo) { H("td", "num", s.lo[i] == null ? "" : fmt(s.lo[i]), tr); H("td", "num", s.hi[i] == null ? "" : fmt(s.hi[i]), tr); line.push(s.lo[i], s.hi[i]); }
      });
      csv.push(line);
    });
    var b = H("button", "small", "Download CSV", det);
    b.onclick = function () { saveCSV(csv, (spec.file || "cadb_series") + ".csv"); };
    return fig;
  }
  function saveCSV(rows, name) {
    var q = function (v) { return v == null ? "" : /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v); };
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + rows.map(function (r) { return r.map(q).join(","); }).join("\n")], { type: "text/csv" }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }
  function barChart(host, spec) {           /* columns by calendar quarter: {title, sub, values (aligned to quarters), quarters, fmt} */
    var fig = H("figure", "viz", null, host), cap = H("figcaption", null, null, fig);
    H("b", null, spec.title, cap);
    if (spec.sub) H("span", null, spec.sub, cap);
    var wrap = H("div", "plot", null, fig), W = Math.round(wrap.clientWidth) || spec.width || 640, Ht = spec.height || 170, m = { l: 46, r: 14, t: 10, b: 22 };
    var pos = {}; spec.quarters.forEach(function (q, i) { pos[q] = i; });
    var vals = spec.values.filter(function (v) { return v != null; });
    var ticks = nice(0, Math.max.apply(null, vals.concat([1])), 3), top = ticks[ticks.length - 1];
    var svg = S("svg", { viewBox: "0 0 " + W + " " + Ht, role: "img", "aria-label": spec.title }, wrap);
    var bw = (W - m.l - m.r) / CAL.length, cy = function (v) { return m.t + (1 - v / top) * (Ht - m.t - m.b); };
    ticks.forEach(function (t) {
      S("line", { x1: m.l, x2: W - m.r, y1: cy(t), y2: cy(t), "class": t ? "grid" : "axis" }, svg);
      S("text", { x: m.l - 6, y: cy(t) + 3.5, "text-anchor": "end", "class": "tick" }, svg).textContent = (spec.fmt || n0)(t);
    });
    var tip = H("div", "tip", null, wrap);
    CAL.forEach(function (q, k) {
      var i = pos[q], v = i == null ? null : spec.values[i], x = m.l + k * bw;
      if (k % (W < 400 ? 16 : 8) === 0 && q.slice(5) === "Q1") S("text", { x: x + bw / 2, y: Ht - 6, "text-anchor": "middle", "class": "tick" }, svg).textContent = q.slice(0, 4);
      if (v == null) {
        if (MISSING.indexOf(q) >= 0) S("rect", { x: x, y: m.t, width: bw, height: Ht - m.t - m.b, "class": "gapband" }, svg);
        return;
      }
      var w = Math.min(24, Math.max(1, bw - 2)), h = Math.max(0, cy(0) - cy(v)), r = Math.min(4, w / 2, h);
      var x0 = x + (bw - w) / 2, y0 = cy(v);
      var d = "M" + x0 + " " + cy(0) + "V" + (y0 + r) + "Q" + x0 + " " + y0 + " " + (x0 + r) + " " + y0 + "H" + (x0 + w - r) +
        "Q" + (x0 + w) + " " + y0 + " " + (x0 + w) + " " + (y0 + r) + "V" + cy(0) + "Z";
      var bar = S("path", { d: d, "class": "bar" + (spec.mark && spec.mark[q] ? " partial" : ""), tabindex: "0" }, svg);
      var hb = S("rect", { x: x, y: m.t, width: bw, height: Ht - m.t - m.b, fill: "transparent" }, svg);
      var on = function () {
        tip.textContent = "";
        H("div", "tq", qlabel(q), tip);
        var row = H("div", "tr", null, tip); H("b", null, (spec.fmt || n0)(v), row); H("span", null, spec.unit || "", row);
        if (PARTIAL[q]) H("div", "tn", "Partial quarter: " + PARTIAL[q] + ".", tip);
        tip.style.display = "block";
        var bwid = wrap.getBoundingClientRect().width, px = (x + bw / 2) / W * bwid;
        tip.style.left = Math.min(Math.max(0, px + 10), Math.max(0, bwid - tip.offsetWidth - 4)) + "px";
        bar.classList.add("on");
      };
      var off = function () { tip.style.display = "none"; bar.classList.remove("on"); };
      [hb, bar].forEach(function (e) { e.addEventListener("pointerenter", on); e.addEventListener("pointerleave", off); });
      bar.addEventListener("focus", on); bar.addEventListener("blur", off);
    });
    var det = H("details", "vdata", null, fig);
    H("summary", null, "Data", det);
    var tw = H("div", "tablewrap", null, det), tb = H("table", null, null, tw), hr = H("tr", null, null, H("thead", null, null, tb));
    H("th", null, "Quarter", hr); H("th", "num", spec.unit || "Value", hr);
    var body = H("tbody", null, null, tb);
    spec.quarters.forEach(function (q, i) {
      if (spec.values[i] == null) return;
      var tr = H("tr", null, null, body); H("td", null, qlabel(q), tr); H("td", "num", (spec.fmt || n0)(spec.values[i]), tr);
    });
    return fig;
  }

  /* --------------------------------------------------------- market series helpers */
  var COLORS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)"];
  function ser(w, seg, meas, st) { return MKT && MKT.series[w + "|" + seg + "|" + meas + "|" + st]; }
  var GROUPS = { major_issuers: "Major issuers", other_issuers: "Other issuers", all: "All issuers", banks: "Banks, weighted by card loans",
                 general_purpose: "General purpose", cobrand: "Co-brand", private_label: "Private label", secured: "Secured" };
  var SHORT = { major_issuers: "major", other_issuers: "other", all: "all", banks: "by loans", general_purpose: "general", cobrand: "co-brand",
                private_label: "private label", secured: "secured" };
  var MFMT = {
    apr_purchase_min: pct, apr_purchase_max: pct, penalty_apr: pct, min_pay_pct: pct, foreign_fee_if_any: pct,
    cash_advance_fee_pct: pct, balance_transfer_fee_pct: pct,
    apr_max_over_prime: function (v) { return (+v).toFixed(1).replace(/\.0$/, "") + " pts"; },
    apr_min_over_prime: function (v) { return (+v).toFixed(1).replace(/\.0$/, "") + " pts"; },
    late_fee: money, annual_fee_if_any: money, min_pay_floor: money,
    grace_days: function (v) { return Math.round(v) + " days"; }
  };
  function mfmt(meas) { return MFMT[meas] || (MKT && MKT.measures[meas] && MKT.measures[meas][0] === "share" ? share : String); }
  function marketSeries(w, segs, meas, band) {
    var kind = MKT.measures[meas][0], st = kind === "share" ? "share" : "median";
    return segs.map(function (g, k) {
      var ww = w, gg = g;
      if (g.indexOf("|") >= 0) { ww = g.split("|")[0]; gg = g.split("|")[1]; }
      var s = { label: GROUPS[gg], short: SHORT[gg], color: COLORS[k], values: ser(ww, gg, meas, st) || [], n: ser(ww, gg, meas, "n") };
      if (band && kind !== "share") { s.lo = ser(ww, gg, meas, "p25"); s.hi = ser(ww, gg, meas, "p75"); }
      return s;
    });
  }

  /* --------------------------------------------------------- overview (home) */
  function home() {
    document.title = "Card Agreements Database";
    var hd = MKT ? MKT.headline : null, nProd = PRODS.rows.length, nLin = Object.keys(LINPROD).length;
    app.innerHTML =
      '<section class="hero"><h1>U.S. credit card agreements, ' + qlabel(QUARTERS[0]) + " to " + qlabel(LATEST) + "</h1>" +
      '<p class="lede">The terms of every credit card agreement filed with the Consumer Financial Protection Bureau: interest rates, fees, ' +
      "grace periods, the minimum payment due formula, installment plans and arbitration. Each value is quoted from the agreement, and agreement " +
      "versions are linked into card products you can follow over time.</p>" +
      '<div class="tiles">' +
      tile("Agreement texts", n0(INFO.extracted || ROWS.length), "distinct texts, each read in full") +
      tile("Card products", n0(nProd), n0(INFO.products_latest || 0) + " filed in " + qlabel(LATEST)) +
      tile("Banks and credit unions", n0(nLin), "under their names at the time of filing") +
      tile("Quarters", String(QUARTERS.length), qlabel(QUARTERS[0]) + " to " + qlabel(LATEST)) +
      tile("Quoted passages", n0(INFO.evidence_rows), "the evidence behind every value") + "</div>" +
      '<div class="finder"><label for="find">Find a card or a bank</label><input id="find" type="search" placeholder="e.g. sapphire, blue cash, navy federal" autocomplete="off">' +
      '<div id="found"></div></div></section>' +
      '<h2>What changed at the major issuers</h2><p class="muted small">Card products of the ' + (MKT ? MKT.majors.length : 15) +
      " largest bank card issuers by card loans in " + qlabel(LATEST) + " (FDIC Call Reports: " + (MKT ? esc(MKT.majors.join(", ")) : "") + "), " + qlabel(QUARTERS[0]) + " against " + qlabel(LATEST) +
      ". Each product counts once per quarter, at the median of its versions. In the charts, a third line weights every bank by its credit card loans.</p>" +
      '<div class="tiles change" id="chg"></div>' +
      '<div class="grid2" id="charts1"></div>' +
      "<h2>Terms that spread or faded</h2><p class=\"muted small\">Share of card products whose agreement has the term. Installment plans, " +
      "deferred-interest promotions and arbitration are counted over filings with an agreement text.</p><div class=\"grid3\" id=\"charts2\"></div>" +
      "<h2>Products come and go</h2><div class=\"grid2\" id=\"charts3\"></div>" +
      '<div class="note neutral"><b>How to read these numbers.</b> The CFPB files carry no account counts, so nothing here is weighted by accounts or balances. ' +
      "Counted by product, the file is dominated by hundreds of credit unions with a few cards each; the split by issuer group keeps the large issuers in view, " +
      "and the line “Banks, weighted by card loans” gives each bank its median terms weighted by its credit card loans in the FDIC Call Reports (credit unions, which report to the NCUA, are not in it). " +
      "Values were extracted by a language model and audited on a random sample; see <a href=\"#/data\">data quality</a>. " +
      "The CFPB published no files for 2015 Q1 to Q3; 2015 Q4 and 2019 Q2 are partial and left out of the charts.</div>";
    finder();
    if (!MKT) return;
    var chg = document.getElementById("chg"), w = "product", q0 = 0, q1 = MKT.quarters.length - 1;
    [["apr_purchase_max", "Highest purchase APR, median"], ["apr_max_over_prime", "Highest APR above Prime, median"],
     ["late_fee", "Late fee, median"], ["min_pay_1pct_plus_interest", "Minimum due is 1% plus interest"],
     ["installment_plan", "Offer an installment plan"], ["foreign_fee", "Charge a foreign transaction fee"]].forEach(function (t) {
      var v = ser(w, "major_issuers", t[0], MKT.measures[t[0]][0] === "share" ? "share" : "median") || [];
      var a = v[q0], b = v[q1], f = mfmt(t[0]), d = null;
      if (a != null && b != null) {
        var kind = MKT.measures[t[0]][0];
        d = kind === "share" ? Math.round((b - a) * 100) + " pts" : (t[0].indexOf("fee") >= 0 && t[0].indexOf("pct") < 0 ? money(+(b - a).toFixed(2)) : (+(b - a)).toFixed(1).replace(/\.0$/, "") + " pts");
        if (b - a > 0) d = "+" + d;
      }
      var el = H("div", "tile", null, chg);
      H("span", "label", t[1], el);
      H("span", "value", b == null ? "–" : f(b), el);
      H("span", "delta", d == null ? "" : d + " since " + qlabel(MKT.quarters[q0]) + " (" + f(a) + ")", el);
      spark(el, v);
    });
    var c1 = document.getElementById("charts1");
    lineChart(c1, { title: "Highest purchase APR above the Prime rate", sub: "Median across card products, percentage points; band: middle half of major issuers' products",
      series: marketSeries(w, ["major_issuers", "other_issuers", "balance|banks"], "apr_max_over_prime", true).map(function (s, k) { if (k) { delete s.lo; delete s.hi; } return s; }),
      quarters: MKT.quarters, fmt: mfmt("apr_max_over_prime"), file: "cadb_apr_over_prime" });
    lineChart(c1, { title: "Late fee", sub: "Median of the highest late fee each product states, dollars",
      series: marketSeries(w, ["major_issuers", "other_issuers", "balance|banks"], "late_fee", false), quarters: MKT.quarters, fmt: money, zero: false, min: 20, file: "cadb_late_fee" });
    var c2 = document.getElementById("charts2");
    [["installment_plan", "Installment plan offered"], ["arbitration", "Arbitration clause"], ["foreign_fee", "Foreign transaction fee"],
     ["deferred_interest", "Deferred-interest promotions"], ["min_pay_1pct_plus_interest", "Minimum due: 1% plus interest"], ["annual_fee", "Annual fee charged"]].forEach(function (t) {
      lineChart(c2, { title: t[1], series: marketSeries(w, ["major_issuers", "other_issuers", "balance|banks"], t[0], false), quarters: MKT.quarters,
        fmt: share, width: 320, height: 180, zero: true, max: 0.01, endLabels: false, tickFmt: share, file: "cadb_" + t[0] });
    });
    var c3 = document.getElementById("charts3"), dyn = MKT.dynamics;
    lineChart(c3, { title: "Card products on file", sub: "Products with at least one agreement filed in the quarter",
      series: [{ label: "Products", color: COLORS[0], values: dyn.products_in_force }], quarters: MKT.quarters, fmt: n0, file: "cadb_products_on_file" });
    var firsts = dyn.products_first_filed.map(function (v, i) { return MKT.quarters[i] === "2016_Q1" || PARTIAL[MKT.quarters[i]] ? null : v; });
    barChart(c3, { title: "New products", sub: "Products filed for the first time. 2016 Q1 is left out (it follows three quarters the CFPB never published, so it mixes new and returning products), as are the partial quarters.",
      values: firsts, quarters: MKT.quarters, unit: "products first filed" });
  }
  function tile(label, value, sub) {
    return '<div class="tile"><span class="label">' + esc(label) + '</span><span class="value">' + esc(value) + '</span><span class="sub">' + esc(sub || "") + "</span></div>";
  }
  function spark(host, v) {
    var pts = [], W = 120, Ht = 28, vals = v.filter(function (x, i) { return x != null && !PARTIAL[MKT.quarters[i]]; });
    if (vals.length < 2) return;
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (hi === lo) hi = lo + 1;
    var svg = S("svg", { viewBox: "0 0 " + W + " " + Ht, "class": "spark", "aria-hidden": "true" }, host), d = "", last = null;
    MKT.quarters.forEach(function (q, i) {
      if (v[i] == null || PARTIAL[q]) return;
      var x = 2 + CAL.indexOf(q) / (CAL.length - 1) * (W - 6), y = 3 + (1 - (v[i] - lo) / (hi - lo)) * (Ht - 6);
      d += (d ? "L" : "M") + x + " " + y; last = [x, y];
    });
    S("path", { d: d, "class": "sparkline" }, svg);
    if (last) S("circle", { cx: last[0], cy: last[1], r: 2.5, "class": "sparkend" }, svg);
  }
  function finder() {
    var inp = document.getElementById("find"), out = document.getElementById("found");
    var run = function () {
      var q = fold(inp.value.trim());
      if (q.length < 2) { out.innerHTML = ""; return; }
      var parts = q.split(/\s+/), hitsP = [], banks = {};
      PRODS.rows.forEach(function (r, i) { if (parts.every(function (p) { return PHAY[i].indexOf(p) >= 0; })) hitsP.push(r); });
      Object.keys(LIN).forEach(function (k) { if (LINPROD[k] && parts.every(function (p) { return LINHAY[k].indexOf(p) >= 0; })) banks[k] = LINPROD[k].length; });
      hitsP.sort(function (a, b) { return b[P.filed_in_latest] - a[P.filed_in_latest] || b[P.n_quarters] - a[P.n_quarters]; });
      var bk = Object.keys(banks).sort(function (a, b) { return banks[b] - banks[a]; }).slice(0, 4);
      out.innerHTML = (bk.length ? '<div class="small muted">Banks</div><ul class="hits">' + bk.map(function (k) {
          return '<li><a href="#/b/' + esc(k) + '">' + esc(LIN[k].name) + '</a> <span class="muted small">' + banks[k] + " products</span></li>";
        }).join("") + "</ul>" : "") +
        (hitsP.length ? '<div class="small muted">Card products</div><ul class="hits">' + hitsP.slice(0, 8).map(function (r) {
          return '<li><a href="#/p/' + esc(r[P.product_id]) + '">' + esc(r[P.product_name]) + '</a> <span class="muted small">' + esc(r[P.lineage_name]) +
            " · " + qlabel(r[P.first_quarter]) + "–" + qlabel(r[P.last_quarter]) + "</span></li>";
        }).join("") + "</ul>" + (hitsP.length > 8 ? '<a class="small" href="#/products?q=' + encodeURIComponent(inp.value.trim()) + '">All ' + hitsP.length + " matching products →</a>" : "") : "") ||
        '<p class="small muted">Nothing matches. Try a shorter word.</p>';
    };
    inp.addEventListener("input", run);
  }

  /* --------------------------------------------------------- agreements (browse) */
  function matches(r) {
    var s = state, v;
    if (s.etype === "banks" ? (r[C.entity_type] !== "bank" && r[C.entity_type] !== "credit_union" && r[C.entity_type] !== "thrift")
        : (s.etype && r[C.entity_type] !== s.etype)) return false;
    if (s.type === "none" ? r[C.card_segment] != null : (s.type && r[C.card_segment] !== s.type)) return false;
    if (s.year && !hits(r[C.qmask], YEARMASK[s.year] || [])) return false;
    if (s.product && (r[C.product_ids] || "").indexOf(s.product) < 0) return false;
    v = r[C.annual_fee_hi];
    if (s.fee === "yes" && !(v > 0)) return false;
    if (s.fee === "no" && v !== 0) return false;
    if (s.fee === "na" && v != null) return false;
    v = r[C.min_payment_form];
    if (s.mp === "formula" && v !== "formula") return false;
    if (s.mp === "other" && (v == null || v === "formula")) return false;
    if (s.mp === "na" && v != null) return false;
    if (s.plan === "yes" && r[C.installment_plan_offered] !== "yes") return false;
    if (s.di === "yes" && r[C.promo_financing_deferred_interest] !== "yes") return false;
    if (s.di === "no" && r[C.promo_financing_deferred_interest] !== "no") return false;
    if (s.arb === "yes" && r[C.arbitration_clause] !== "yes") return false;
    if (s.arb === "na" && (r[C.arbitration_clause] === "yes" || !r[C.has_agreement_text])) return false;
    if (s.chk === "yes" && !r[C.flags]) return false;
    if (s.chk === "no" && r[C.flags]) return false;
    var lo = num(s.late_lo), hi = num(s.late_hi);
    if ((lo != null || hi != null) && (r[C.late_fee_hi] == null || (lo != null && r[C.late_fee_hi] < lo) || (hi != null && r[C.late_fee_hi] > hi))) return false;
    lo = num(s.apr_lo); hi = num(s.apr_hi);
    v = r[C.apr_purchase_max] != null ? r[C.apr_purchase_max] : r[C.apr_purchase_min];
    if ((lo != null || hi != null) && (v == null || (lo != null && v < lo) || (hi != null && v > hi))) return false;
    if (s.bank) {
      var b = fold(s.bank).split(/\s+/), hay = s.linked ? BANKHAY[r._i] : OWNHAY[r._i];
      for (var j = 0; j < b.length; j++) if (hay.indexOf(b[j]) < 0) return false;
    }
    if (s.q) {
      var parts = fold(s.q).split(/\s+/);
      for (var i = 0; i < parts.length; i++) if (HAY[r._i].indexOf(parts[i]) < 0) return false;
    }
    return true;
  }
  function filtered() {
    var k = C[state.sort], d = +state.dir, fq = C.first_quarter;
    return ROWS.filter(matches).sort(function (a, b) {
      var x = a[k], y = b[k];
      if (x == null && y != null) return 1;
      if (y == null && x != null) return -1;
      if (x !== y) return (x < y ? -1 : 1) * d;
      return a[fq] < b[fq] ? -1 : a[fq] > b[fq] ? 1 : 0;
    });
  }
  function sel(id, label, opts, st) {
    st = st || state;
    return "<label>" + label + '<select id="f-' + id + '">' + opts.map(function (o) {
      return '<option value="' + esc(o[0]) + '"' + (st[id] === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>";
    }).join("") + "</select></label>";
  }
  function range(id, label) {
    return '<label>' + label + '<span class="range"><input id="f-' + id + '_lo" type="number" min="0" step="any" inputmode="decimal" placeholder="from" value="' +
      esc(state[id + "_lo"]) + '" aria-label="' + label + ', from"><input id="f-' + id + '_hi" type="number" min="0" step="any" inputmode="decimal" placeholder="to" value="' +
      esc(state[id + "_hi"]) + '" aria-label="' + label + ', to"></span></label>';
  }
  var COLS = [["issuer", "Bank", 0, "The issuing bank, as filed with the CFPB"], ["products", "Products", 0, "Card names the agreement covers"],
    ["card_segment", "Type", 0, "Card type"], ["first_quarter", "First filed", 0, "First quarter this text was filed"],
    ["last_quarter", "Last filed", 0, "Last quarter this text was filed"],
    ["apr_purchase_min", "Purchase APR", 1, "Standard purchase APR, lowest to highest; sorted by the lowest"],
    ["annual_fee_hi", "Annual fee", 1, "Highest annual fee stated"], ["late_fee_hi", "Late fee", 1, "Highest late fee stated"],
    ["min_payment_theta", "Min. payment", 1, "Percent of the balance, and the dollar minimum; sorted by the percent"]];

  function gapsNote() {
    return MISSING.length ? " The CFPB published no files for " + qlabel(MISSING[0]) + (MISSING.length > 1 ? " to " + qlabel(MISSING[MISSING.length - 1]) : "") +
      "; 2015 Q4 and 2019 Q2 are partial." : "";
  }
  function browse() {
    document.title = "Agreements · Card Agreements Database";
    var prodNote = state.product && PBYID[state.product] ? '<div class="note neutral">Showing the versions of <a href="#/p/' + esc(state.product) + '">' +
      esc(PBYID[state.product][P.product_name]) + "</a> (" + esc(PBYID[state.product][P.lineage_name]) + ').</div>' : "";
    app.innerHTML =
      "<h1>Agreements</h1>" +
      '<p class="muted">' + ROWS.length.toLocaleString() + " distinct agreement texts. Each row is one text; the same text is usually filed for several quarters, " +
      'and a new text is filed whenever any term or word changes. To follow a card over time, use <a href="#/products">Products</a>.' + gapsNote() + "</p>" + prodNote +
      '<div class="filters" role="search">' +
      '<label class="wide">Search bank, product or plan<input id="f-q" type="search" value="' + esc(state.q) + '" placeholder="e.g. freedom unlimited"></label>' +
      '<label class="wide">Bank<input id="f-bank" type="search" list="issuers" value="' + esc(state.bank) + '" placeholder="e.g. discover"><datalist id="issuers">' +
      ISSUERS.map(function (v) { return '<option value="' + esc(v) + '">'; }).join("") + "</datalist>" +
      '<span class="check"><input id="f-linked" type="checkbox"' + (state.linked ? " checked" : "") + '> include banks linked by renames, mergers and acquisitions</span></label>' +
      sel("etype", "Kind of issuer", [["", "any"], ["banks", "banks, thrifts and credit unions"]].concat(Object.keys(ETYPES).map(function (k) { return [k, ETYPES[k]]; }))) +
      sel("type", "Card type", [["", "any type"]].concat(SEGMENTS.map(function (v) { return [v, words(v)]; }), [["none", "not classified"]])) +
      sel("year", "Filed in", [["", "any year"], ["latest", "the latest quarter (" + qlabel(LATEST) + ")"]].concat(YEARS.map(function (y) { return [y, y]; }))) +
      sel("fee", "Annual fee", [["", "any"], ["yes", "has an annual fee"], ["no", "no annual fee ($0)"], ["na", "not stated"]]) +
      sel("mp", "Minimum payment", [["", "any"], ["formula", "formula stated"], ["other", "other rule"], ["na", "none found"]]) +
      sel("plan", "Installment plan", [["", "any"], ["yes", "offered"]]) +
      sel("di", "Deferred interest", [["", "any"], ["yes", "yes"], ["no", "promotions without it"]]) +
      sel("arb", "Arbitration clause", [["", "any"], ["yes", "clause found"], ["na", "none found in the agreement"]]) +
      sel("chk", "Automatic checks", [["", "any"], ["yes", "flagged"], ["no", "not flagged"]]) +
      range("late", "Late fee ($)") + range("apr", "Highest purchase APR (%)") +
      "</div><div id=\"results\"></div>";
    FILTER_KEYS.forEach(function (k) {
      var el = document.getElementById("f-" + k);
      if (!el) return;
      el.addEventListener(el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input", function () {
        state[k] = el.type === "checkbox" ? (el.checked ? "1" : "") : el.value.trim();
        state.p = "0";
        pushState();
        results();
      });
    });
    results();
  }
  function products(r) {
    var p = r[C.products];
    if (!p) return '<span class="empty">product not named</span>';
    var list = p.split(" | ");
    return esc(list.slice(0, 3).join(" · ")) + (list.length > 3 ? ' <span class="muted">+' + (list.length - 3) + " more</span>" : "");
  }
  function results() {
    var rows = filtered(), n = rows.length, pages = Math.max(1, Math.ceil(n / PAGE)), page = Math.min(+state.p || 0, pages - 1);
    var view = rows.slice(page * PAGE, (page + 1) * PAGE), na = '<span class="na" title="Not stated in the agreement">–</span>';
    var head = COLS.map(function (c) {
      var on = state.sort === c[0];
      return '<th scope="col" tabindex="0" role="button" data-sort="' + c[0] + '" title="' + esc(c[3]) + '"' + (c[2] ? ' class="num"' : "") +
        ' aria-sort="' + (on ? (+state.dir > 0 ? "ascending" : "descending") : "none") + '">' + c[1] + (on ? (+state.dir > 0 ? " ▲" : " ▼") : "") + "</th>";
    }).join("");
    var body = view.map(function (r) {
      var lo = r[C.apr_purchase_min], hi = r[C.apr_purchase_max];
      var apr = lo == null && hi == null ? na : (lo != null && hi != null && hi !== lo ? lo + "–" + hi + "%" : (lo != null ? lo : hi) + "%");
      var form = r[C.min_payment_form], mp = form == null ? na : form === "formula"
        ? ([r[C.min_payment_theta] != null ? r[C.min_payment_theta] + "%" : "", money(r[C.min_payment_floor])].filter(Boolean).join(" / ") || "formula")
        : esc(words(form));
      var tags = "";
      if (r[C.installment_plan_offered] === "yes") tags += ' <span class="tag" title="' + esc(r[C.installment_plan_names] || "Installment plan offered") + '">plan</span>';
      if (r[C.promo_financing_deferred_interest] === "yes") tags += ' <span class="tag">deferred interest</span>';
      if (r[C.flags]) tags += ' <span class="tag warn" title="' + (r[C.flags].indexOf("F") >= 0 ? "The written minimum-payment formula disagrees with the extracted fields. " : "") +
        (r[C.flags].indexOf("Q") >= 0 ? "A quoted passage was not found word for word in the text." : "") + '">check</span>';
      var lin = LIN[r[C.lineage_id]], later = lin && lin.name !== r[C.issuer] ? '<div class="small muted">later part of ' + esc(lin.name) + "</div>" : "";
      if (r[C.programme_brand]) tags = ' <span class="tag" title="Programme brand">' + esc(r[C.programme_brand]) + "</span>" + tags;
      return "<tr><td>" + esc(r[C.issuer]) + later + '</td><td class="prod"><a href="#/a/' + r[C.agreement_id] + '">' + products(r) + "</a>" + tags +
        "</td><td>" + (r[C.card_segment] ? esc(words(r[C.card_segment])) : na) + "</td><td>" + qlabel(r[C.first_quarter]) + "</td><td>" + qlabel(r[C.last_quarter]) +
        '</td><td class="num">' + apr + '</td><td class="num">' + (r[C.annual_fee_hi] == null ? na : money(r[C.annual_fee_hi])) +
        '</td><td class="num">' + (r[C.late_fee_hi] == null ? na : money(r[C.late_fee_hi])) + '</td><td class="num">' + mp + "</td></tr>";
    }).join("");
    var act = activeCount(FILTER_KEYS, state);
    document.getElementById("results").innerHTML =
      '<div class="bar"><span class="count" aria-live="polite">' + n.toLocaleString() + (n === 1 ? " agreement" : " agreements") + "</span>" +
      (act ? '<button id="clear">Clear ' + act + (act === 1 ? " filter" : " filters") + "</button>" : "") +
      '<button id="prev"' + (page ? "" : " disabled") + ">Previous</button>" +
      '<span class="small muted">page ' + (page + 1) + " of " + pages + "</span>" +
      '<button id="next"' + (page < pages - 1 ? "" : " disabled") + ">Next</button>" +
      '<button id="csv">Download these rows (CSV)</button>' +
      '<button id="link" title="Copy a link to this view">Copy link</button></div>' +
      '<div class="tablewrap"><table><caption class="sr">Agreements matching the filters</caption><thead><tr>' + head + "</tr></thead><tbody>" +
      (body || '<tr><td colspan="9" class="muted">No agreement matches these filters.</td></tr>') + "</tbody></table></div>" +
      '<p class="small muted">A dash means the agreement does not state the value. Min. payment is the percent of the balance and the dollar minimum. ' +
      "“check” marks an agreement where an automatic check on the extraction failed; hover for which. The full tables are on the Data page.</p>";
    var go = function (d) { state.p = String(page + d); pushState(); results(); window.scrollTo(0, document.getElementById("results").offsetTop - 10); };
    document.getElementById("prev").onclick = function () { go(-1); };
    document.getElementById("next").onclick = function () { go(1); };
    document.getElementById("csv").onclick = function () { download(rows); };
    document.getElementById("link").onclick = function (e) {
      var url = location.href.split("#")[0] + stateHash();
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { e.target.textContent = "Link copied"; });
      else window.prompt("Link to this view:", url);
    };
    if (act) document.getElementById("clear").onclick = function () {
      FILTER_KEYS.forEach(function (k) { state[k] = ""; });
      state.p = "0"; pushState(); browse();
    };
    sortable(function (k) {
      if (state.sort === k) state.dir = String(-state.dir); else { state.sort = k; state.dir = "1"; }
      state.p = "0"; pushState(); results();
    });
  }
  function sortable(onSort) {
    Array.prototype.forEach.call(document.querySelectorAll("th[data-sort]"), function (th) {
      var go = function () { onSort(th.getAttribute("data-sort")); };
      th.onclick = go;
      th.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } };
    });
  }
  function download(rows) {
    var cols = IDX.cols.filter(function (c) { return c !== "qmask"; });
    var out = [cols.concat(["quarters_filed"])];
    rows.forEach(function (r) {
      var qs = QUARTERS.filter(function (x, k) { return inMask(r[C.qmask], k); }).join(" ");
      out.push(cols.map(function (c) { return r[C[c]]; }).concat([qs]));
    });
    saveCSV(out, "cadb_agreements_" + INFO.built.slice(0, 10) + ".csv");
  }

  /* --------------------------------------------------------- products */
  var PCOLS = [["product_name", "Product", 0], ["lineage_name", "Bank", 0], ["card_segment", "Type", 0], ["first_quarter", "First filed", 0],
    ["last_quarter", "Last filed", 0], ["n_quarters", "Quarters", 1], ["n_agreements", "Versions", 1], ["apr_max", "Latest APR", 1],
    ["late_fee", "Late fee", 1], ["annual_fee", "Annual fee", 1]];
  var PKEYS = ["q", "bank", "type", "filed", "group"];
  function pmatch(r) {
    var s = pstate;
    if (s.type && r[P.card_segment] !== s.type) return false;
    if (s.filed === "latest" && !r[P.filed_in_latest]) return false;
    if (s.filed === "5y" && r[P.n_quarters] < 20) return false;
    if (s.filed === "10y" && r[P.n_quarters] < 36) return false;
    if (s.filed === "ended" && r[P.filed_in_latest]) return false;
    if (s.group === "major" && !r[P.major]) return false;
    if (s.group === "other" && r[P.major]) return false;
    if (s.bank) {
      var b = fold(s.bank).split(/\s+/), hay = fold(r[P.lineage_name] + " " + (LINHAY[r[P.lineage_id]] || ""));
      for (var j = 0; j < b.length; j++) if (hay.indexOf(b[j]) < 0) return false;
    }
    if (s.q) {
      var parts = fold(s.q).split(/\s+/);
      for (var i = 0; i < parts.length; i++) if (PHAY[r._i].indexOf(parts[i]) < 0) return false;
    }
    return true;
  }
  function productsPage() {
    document.title = "Products · Card Agreements Database";
    var segs = {};
    PRODS.rows.forEach(function (r) { if (r[P.card_segment]) segs[r[P.card_segment]] = 1; });
    app.innerHTML = "<h1>Card products</h1>" +
      '<p class="muted">' + PRODS.rows.length.toLocaleString() + " products: the agreement versions a bank filed for one card, linked across quarters. " +
      "A product is matched on the card's name inside a bank's lineage, so it follows the card through renames and mergers. " +
      "The grouping is a strong guess, not the bank's own record; each product page shows how it was made.</p>" +
      '<div class="filters" role="search">' +
      '<label class="wide">Search product<input id="g-q" type="search" value="' + esc(pstate.q) + '" placeholder="e.g. sapphire, double cash"></label>' +
      '<label class="wide">Bank<input id="g-bank" type="search" list="issuers2" value="' + esc(pstate.bank) + '" placeholder="e.g. capital one"><datalist id="issuers2">' +
      ISSUERS.map(function (v) { return '<option value="' + esc(v) + '">'; }).join("") + "</datalist></label>" +
      sel("type", "Card type", [["", "any type"]].concat(Object.keys(segs).sort().map(function (v) { return [v, words(v)]; })), pstate).replace('id="f-type"', 'id="g-type"') +
      sel("filed", "Filed", [["", "any time"], ["latest", "in the latest quarter (" + qlabel(LATEST) + ")"], ["ended", "no longer filed"],
        ["5y", "in 20 quarters or more"], ["10y", "in 36 quarters or more"]], pstate).replace('id="f-filed"', 'id="g-filed"') +
      sel("group", "Issuer", [["", "any"], ["major", "major issuers"], ["other", "other issuers"]], pstate).replace('id="f-group"', 'id="g-group"') +
      '</div><div id="presults"></div>';
    PKEYS.forEach(function (k) {
      var el = document.getElementById("g-" + k);
      el.addEventListener(el.tagName === "SELECT" ? "change" : "input", function () {
        pstate[k] = el.value.trim(); pstate.p = "0";
        lastProducts = hashOf("products", pstate, PDEFAULTS); history.replaceState(null, "", lastProducts); presults();
      });
    });
    presults();
  }
  function presults() {
    var k = P[pstate.sort], d = +pstate.dir;
    var rows = PRODS.rows.filter(pmatch).sort(function (a, b) {
      var x = a[k], y = b[k];
      if (x == null && y != null) return 1;
      if (y == null && x != null) return -1;
      if (x !== y) return (x < y ? -1 : 1) * d;
      return a[P.product_name] < b[P.product_name] ? -1 : 1;
    });
    var n = rows.length, pages = Math.max(1, Math.ceil(n / PAGE)), page = Math.min(+pstate.p || 0, pages - 1), na = '<span class="na">–</span>';
    var head = PCOLS.map(function (c) {
      var on = pstate.sort === c[0];
      return '<th scope="col" tabindex="0" role="button" data-sort="' + c[0] + '"' + (c[2] ? ' class="num"' : "") +
        ' aria-sort="' + (on ? (d > 0 ? "ascending" : "descending") : "none") + '">' + c[1] + (on ? (d > 0 ? " ▲" : " ▼") : "") + "</th>";
    }).join("");
    var body = rows.slice(page * PAGE, (page + 1) * PAGE).map(function (r) {
      var apr = r[P.apr_max] == null ? na : (r[P.apr_min] != null && r[P.apr_min] !== r[P.apr_max] ? r[P.apr_min] + "–" : "") + r[P.apr_max] + "%";
      var tags = (r[P.filed_in_latest] ? ' <span class="tag">filed ' + qlabel(LATEST) + "</span>" : "") +
        (r[P.template] ? ' <span class="tag old" title="The issuer files one text for many programmes">template</span>' : "") +
        (r[P.generic_name] ? ' <span class="tag old" title="Named only by its card network">generic name</span>' : "");
      return '<tr><td class="prod"><a href="#/p/' + esc(r[P.product_id]) + '">' + esc(r[P.product_name]) + "</a>" + tags + '</td><td><a href="#/b/' + esc(r[P.lineage_id]) + '">' +
        esc(r[P.lineage_name]) + "</a></td><td>" + (r[P.card_segment] ? esc(words(r[P.card_segment])) : na) + "</td><td>" + qlabel(r[P.first_quarter]) +
        "</td><td>" + qlabel(r[P.last_quarter]) + '</td><td class="num">' + r[P.n_quarters] + '</td><td class="num">' + r[P.n_agreements] +
        '</td><td class="num">' + apr + '</td><td class="num">' + (r[P.late_fee] == null ? na : money(r[P.late_fee])) +
        '</td><td class="num">' + (r[P.annual_fee] == null ? na : money(r[P.annual_fee])) + "</td></tr>";
    }).join("");
    var act = activeCount(PKEYS, pstate);
    document.getElementById("presults").innerHTML =
      '<div class="bar"><span class="count" aria-live="polite">' + n.toLocaleString() + (n === 1 ? " product" : " products") + "</span>" +
      (act ? '<button id="pclear">Clear ' + act + (act === 1 ? " filter" : " filters") + "</button>" : "") +
      '<button id="pprev"' + (page ? "" : " disabled") + ">Previous</button><span class=\"small muted\">page " + (page + 1) + " of " + pages + "</span>" +
      '<button id="pnext"' + (page < pages - 1 ? "" : " disabled") + '>Next</button><button id="pcsv">Download these rows (CSV)</button></div>' +
      '<div class="tablewrap"><table><caption class="sr">Card products</caption><thead><tr>' + head + "</tr></thead><tbody>" +
      (body || '<tr><td colspan="10" class="muted">No product matches these filters.</td></tr>') + "</tbody></table></div>" +
      '<p class="small muted">Latest APR, late fee and annual fee are from the last quarter the product was filed: the range across its versions that quarter. Quarters counts the quarters with at least one version filed.</p>';
    var go = function (dd) { pstate.p = String(page + dd); lastProducts = hashOf("products", pstate, PDEFAULTS); history.replaceState(null, "", lastProducts); presults(); };
    document.getElementById("pprev").onclick = function () { go(-1); };
    document.getElementById("pnext").onclick = function () { go(1); };
    document.getElementById("pcsv").onclick = function () {
      var cols = PRODS.cols.filter(function (c) { return c !== "qmask"; });
      saveCSV([cols].concat(rows.map(function (r) { return cols.map(function (c) { return r[P[c]]; }); })), "cadb_products_" + INFO.built.slice(0, 10) + ".csv");
    };
    if (act) document.getElementById("pclear").onclick = function () { PKEYS.forEach(function (x) { pstate[x] = ""; }); pstate.p = "0"; lastProducts = "#/products"; history.replaceState(null, "", lastProducts); productsPage(); };
    sortable(function (key) {
      if (pstate.sort === key) pstate.dir = String(-pstate.dir); else { pstate.sort = key; pstate.dir = PCOLS.some(function (c) { return c[0] === key && c[2]; }) ? "-1" : "1"; }
      pstate.p = "0"; lastProducts = hashOf("products", pstate, PDEFAULTS); history.replaceState(null, "", lastProducts); presults();
    });
  }

  /* --------------------------------------------------------- product page */
  var pchunks = {}, pwait = {};
  window.CCA_PRODUCT = function (key, d) { pchunks[key] = d; (pwait[key] || []).forEach(function (f) { f(); }); delete pwait[key]; };
  function loadProduct(key, then) {
    if (pchunks[key]) return then();
    if (pwait[key]) return pwait[key].push(then);
    pwait[key] = [then];
    var s = document.createElement("script");
    s.src = "data/product/" + key + ".js";
    s.onerror = function () { (pwait[key] || []).forEach(function (f) { f("missing"); }); delete pwait[key]; };
    document.head.appendChild(s);
  }
  var TERM = { apr_purchase_min: ["Lowest purchase APR", pct], apr_purchase_max: ["Highest purchase APR", pct], annual_fee_hi: ["Annual fee", money],
    late_fee_hi: ["Late fee", money], min_payment_theta: ["Minimum due: percent of balance", pct], min_payment_floor: ["Minimum due: dollar floor", money],
    apr_penalty_max: ["Penalty APR", pct], foreign_transaction_fee_pct: ["Foreign transaction fee", pct],
    grace_period_due_days_after_close: ["Days to pay", String], installment_plan_offered: ["Installment plan", String], arbitration_clause: ["Arbitration clause", String] };
  var LINKSRC = { text: "the product name printed in the agreement", title_extends_text: "the file title, which gives a fuller name than the text",
    title: "the file title (the text names no specific product)", text_network: "the card networks the text names", form_code: "the issuer's form code in the file name",
    cfpb_id: "the CFPB slot it shares with a named version", network_only: "only a card network name" };
  function productPage(pid) {
    var r = PBYID[pid];
    if (!r) { app.innerHTML = '<p class="note">No product has the id ' + esc(pid) + '.</p><p><a href="' + lastProducts + '">← All products</a></p>'; return; }
    document.title = r[P.product_name] + " · " + r[P.lineage_name] + " · CADB";
    app.innerHTML = '<p class="muted">Loading…</p>';
    loadProduct(pid.slice(-2), function (err) {
      var d = !err && pchunks[pid.slice(-2)] && pchunks[pid.slice(-2)][pid];
      if (!d) { app.innerHTML = '<p class="note">This product\'s detail file is missing.</p>'; return; }
      var panel = d.panel || [], versions = d.versions || [], changes = d.changes || [];
      var html = '<div class="crumbs"><a href="' + lastProducts + '">← All products</a></div><h1>' + esc(r[P.product_name]) + "</h1>" +
        '<p class="muted"><a href="#/b/' + esc(r[P.lineage_id]) + '">' + esc(r[P.lineage_name]) + "</a>" + (r[P.card_segment] ? " · " + esc(words(r[P.card_segment])) : "") +
        " · product " + esc(pid) + "</p>" +
        '<div class="facts"><div class="fact"><b>Filed with the CFPB</b><span>' + qlabel(r[P.first_quarter]) + " to " + qlabel(r[P.last_quarter]) + " (" + r[P.n_quarters] + " quarters)</span></div>" +
        '<div class="fact"><b>Agreement versions</b><span>' + versions.length + "</span></div>" +
        '<div class="fact"><b>Term changes recorded</b><span>' + changes.length + "</span></div>" +
        '<div class="fact"><b>Still filed</b><span>' + (r[P.filed_in_latest] ? "yes, in " + qlabel(LATEST) : "no, last in " + qlabel(r[P.last_quarter])) + "</span></div></div>";
      if (r[P.other_names]) html += '<p class="small"><b>Also filed as:</b> ' + esc(r[P.other_names].split(" | ").slice(0, 8).join("; ")) + "</p>";
      if (r[P.template]) html += '<div class="note">This bank files one agreement text under many programme slots each quarter; the documents do not say which store card each copy belongs to. Treat this product as the bank\'s template.</div>';
      if (r[P.generic_name]) html += '<div class="note">The agreements name this card only by its network ("Visa", "Mastercard"), so it may group more than one card.</div>';
      html += '<div id="mpcalc"></div><div class="grid2" id="pcharts"></div><h2>Versions</h2><p class="small muted">Each row is one agreement text; a mark is a quarter it was filed. Select a row to open the agreement.</p><div id="gantt"></div>';
      if (changes.length) {
        html += '<h2>What changed</h2><div class="tablewrap"><table><thead><tr><th>Quarter</th><th>Term</th><th class="num">Before</th><th class="num">After</th></tr></thead><tbody>' +
          changes.slice().reverse().map(function (c) {
            var t = TERM[c[2]] || [words(c[2]), String], f = function (v) { return typeof v === "number" ? t[1](v) : String(v).split(" | ").map(function (x) { return isNaN(+x) ? words(x) : t[1](+x); }).join(" to "); };
            return "<tr><td>" + qlabel(c[0]) + (c[1] && QUARTERS.indexOf(c[0]) - QUARTERS.indexOf(c[1]) > 1 ? ' <span class="muted small">(vs ' + qlabel(c[1]) + ")</span>" : "") +
              "</td><td>" + esc(t[0]) + '</td><td class="num">' + esc(f(c[3])) + '</td><td class="num">' + esc(f(c[4])) + "</td></tr>";
          }).join("") + "</tbody></table></div>" +
          '<p class="small muted">A change is a quarter whose range of values across the versions filed differs from the previous quarter the product was filed. When several versions are filed at once, “0 to 99” means the range across them.</p>';
      }
      var srcs = {};
      versions.forEach(function (v) { if (v[5]) srcs[v[5]] = (srcs[v[5]] || 0) + 1; });
      html += '<h2>How this product was put together</h2><p class="small">Versions were linked by ' + Object.keys(srcs).map(function (k) {
        return esc(LINKSRC[k] || k) + " (" + srcs[k] + ")"; }).join("; ") + ". Products are matched on the card's name within the bank's lineage; see the <a href=\"#/data\">Data</a> page for the method and its check against the CFPB's own ids.</p>" +
        '<p><a href="#/agreements?product=' + esc(pid) + '">List these versions on the Agreements page</a> · <a href="#" id="pcsv2">Download this product\'s quarters (CSV)</a></p>';
      app.innerHTML = html;
      var host = document.getElementById("pcharts"), qs = panel.map(function (x) { return x[0]; }), col = function (k) { return panel.map(function (x) { return x[k]; }); };
      var prime = MKT ? qs.map(function (q) { var i = MKT.quarters.indexOf(q); return i >= 0 ? MKT.prime[i] : null; }) : [];
      lineChart(host, { title: "Purchase APR", sub: "Lowest and highest standard rate across the versions filed. A rate stated as Prime + margin is shown at each quarter's Prime + margin.", step: true, quarters: qs, fmt: pct, skip: {},
        series: [{ label: "Highest", color: COLORS[0], values: col(3) }, { label: "Lowest", color: COLORS[1], values: col(2) },
                 { label: "Prime rate", short: "Prime", color: "var(--muted)", values: prime, dash: true }], file: "cadb_" + pid + "_apr" });
      lineChart(host, { title: "Fees", sub: "Highest late fee and highest annual fee across the versions filed, dollars", step: true, quarters: qs, fmt: money, skip: {}, zero: true,
        series: [{ label: "Late fee", color: COLORS[0], values: col(6) }, { label: "Annual fee", color: COLORS[1], values: col(5) }], file: "cadb_" + pid + "_fees" });
      if (col(7).some(function (v) { return v != null; }) || col(8).some(function (v) { return v != null; })) {
        lineChart(host, { title: "Minimum payment due: percent of the balance", step: true, quarters: qs, fmt: pct, skip: {}, zero: true, width: 640, height: 170,
          series: [{ label: "Percent of balance", color: COLORS[0], values: col(7) }], file: "cadb_" + pid + "_minpct" });
        lineChart(host, { title: "Minimum payment due: dollar floor", step: true, quarters: qs, fmt: money, skip: {}, zero: true, width: 640, height: 170,
          series: [{ label: "Floor", color: COLORS[0], values: col(8) }], file: "cadb_" + pid + "_minfloor" });
      }
      gantt(document.getElementById("gantt"), versions, changes);
      mpCalc(document.getElementById("mpcalc"), panel);
      document.getElementById("pcsv2").onclick = function (e) {
        e.preventDefault();
        saveCSV([["quarter", "versions", "apr_min", "apr_max", "annual_fee_lo", "annual_fee_hi", "late_fee", "min_pay_pct", "min_pay_floor", "penalty_apr",
          "foreign_fee_pct", "days_to_pay", "installment_plan", "deferred_interest", "arbitration", "min_pay_interest", "min_pay_form"]].concat(panel), "cadb_" + pid + ".csv");
      };
      window.scrollTo(0, 0);
    });
  }
  /* the minimum payment due on a balance, under the rule of the product's latest quarter */
  function mpCalc(host, panel) {
    var last = null;
    for (var k = panel.length - 1; k >= 0; k--) { if (panel[k][7] != null || panel[k][8] != null) { last = panel[k]; break; } }
    if (!last || String(last[16] || "").indexOf("formula") < 0) return;
    var pos = String(last[15] || ""), theta = last[7], floor = last[8], apr = last[3] != null ? last[3] : last[2];
    if (pos.indexOf(" | ") >= 0 || theta == null) return;          // versions disagree: no single rule to show
    host.innerHTML = '<div class="calc"><h2>Minimum payment due</h2><p class="small muted">The rule in ' + qlabel(last[0]) + ": " +
      esc(pct(theta, 2)) + " of the balance" + (pos === "inside_max" ? " plus the month's interest" : "") + (floor != null ? ", or " + money(floor) + " if that is more" : "") +
      (pos === "after_max" ? ", plus the month's interest" : "") + (pos === "excluded" ? " (interest not added)" : "") +
      '. Fees and past-due amounts, which most rules add, are left out.</p><div class="calcrow"><label>Balance ($)<input id="mp-b" type="number" min="0" step="50" value="2000"></label>' +
      '<label>APR (%)<input id="mp-r" type="number" min="0" max="60" step="0.01" value="' + (apr != null ? apr : 24) + '"></label>' +
      '<div class="calcout"><span class="label">Minimum due</span><span class="value" id="mp-o"></span><span class="sub" id="mp-s"></span></div></div>' +
      '<p class="small muted">An illustration of the stated rule, not a statement from the bank: interest is the balance times the APR over 12, and rounding is ignored.</p></div>';
    var run = function () {
      var B = num(document.getElementById("mp-b").value) || 0, r = (num(document.getElementById("mp-r").value) || 0) / 100;
      var I = B * r / 12, pctPart = B * theta / 100, due;
      if (pos === "inside_max") due = Math.max(pctPart + I, floor || 0);
      else if (pos === "after_max") due = Math.max(pctPart, floor || 0) + I;
      else due = Math.max(pctPart, floor || 0);
      due = Math.min(due, B + (pos === "excluded" ? 0 : I));
      document.getElementById("mp-o").textContent = "$" + due.toFixed(2);
      document.getElementById("mp-s").textContent = B > 0 ? (100 * due / B).toFixed(1) + "% of the balance; interest " + "$" + I.toFixed(2) : "";
    };
    ["mp-b", "mp-r"].forEach(function (id) { document.getElementById(id).addEventListener("input", run); });
    run();
  }
  function gantt(host, versions, changes) {
    if (!versions.length) return;
    var wrap = H("div", "plot gantt", null, host);
    var W = Math.round(wrap.clientWidth) || 760, rowH = Math.max(3, Math.min(14, Math.floor(360 / versions.length))), m = { l: 8, r: 8, t: 18, b: 22 };
    var Ht = m.t + m.b + versions.length * rowH, cw = (W - m.l - m.r) / CAL.length;
    var svg = S("svg", { viewBox: "0 0 " + W + " " + Ht, role: "img", "aria-label": "Agreement versions by quarter filed" }, wrap);
    var tip = H("div", "tip", null, wrap), cq = {};
    changes.forEach(function (c) { cq[c[0]] = (cq[c[0]] || 0) + 1; });
    CAL.forEach(function (q, k) {
      if (q.slice(5) === "Q1" && (+q.slice(0, 4) - +CAL[0].slice(0, 4)) % 2 === 0) S("text", { x: m.l + k * cw + cw / 2, y: Ht - 6, "text-anchor": "middle", "class": "tick" }, svg).textContent = q.slice(0, 4);
      if (MISSING.indexOf(q) >= 0) S("rect", { x: m.l + k * cw, y: m.t, width: cw, height: Ht - m.t - m.b, "class": "gapband" }, svg);
      if (cq[q]) S("path", { d: "M" + (m.l + k * cw + cw / 2) + " " + (m.t - 3) + "l-3.5 -6h7z", "class": "chg" }, svg)
        .appendChild(S("title", {})).textContent = qlabel(q) + ": " + cq[q] + " term change" + (cq[q] > 1 ? "s" : "");
    });
    versions.forEach(function (v, j) {
      var y = m.t + j * rowH, g = S("g", { "class": "vrow", tabindex: "0" }, svg);
      S("rect", { x: 0, y: y, width: W, height: rowH, fill: "transparent" }, g);
      v[3].forEach(function (qi) {
        var k = CAL.indexOf(QUARTERS[qi]);
        S("rect", { x: m.l + k * cw + 0.5, y: y + 1, width: Math.max(1, cw - 1), height: rowH - 2, rx: Math.min(2, rowH / 4), "class": "cell" }, g);
      });
      var on = function () {
        g.classList.add("on");
        tip.textContent = "";
        H("div", "tq", v[0], tip);
        H("div", null, qlabel(v[1]) + (v[2] !== v[1] ? " to " + qlabel(v[2]) : "") + " · " + v[3].length + " quarter" + (v[3].length > 1 ? "s" : ""), tip);
        if (v[4]) H("div", "tn", v[4].split(" | ").slice(0, 4).join("; "), tip);
        if (v[6] && v[6].length) H("div", "tn", "Filed by " + v[6].join("; "), tip);
        tip.style.display = "block";
        var bw = wrap.getBoundingClientRect().width;
        tip.style.left = Math.max(0, Math.min(bw - tip.offsetWidth - 4, (m.l + CAL.indexOf(v[2]) * cw) / W * bw + 12)) + "px";
        tip.style.top = ((y + rowH) / Ht * wrap.getBoundingClientRect().height + 6) + "px";
      };
      var off = function () { g.classList.remove("on"); tip.style.display = "none"; };
      g.addEventListener("pointerenter", on); g.addEventListener("pointerleave", off);
      g.addEventListener("focus", on); g.addEventListener("blur", off);
      g.addEventListener("click", function () { location.hash = "#/a/" + v[0]; });
      g.addEventListener("keydown", function (e) { if (e.key === "Enter") location.hash = "#/a/" + v[0]; });
    });
    var det = H("details", "vdata", null, host);
    H("summary", null, "Versions as a list", det);
    var ul = H("ul", "plain", null, det);
    versions.forEach(function (v) {
      var li = H("li", null, null, ul), a = H("a", null, v[0], li);
      a.href = "#/a/" + v[0];
      H("span", "muted small", " " + qlabel(v[1]) + (v[2] !== v[1] ? " to " + qlabel(v[2]) : "") + " (" + v[3].length + ")" + (v[4] ? ": " + v[4].split(" | ").slice(0, 3).join("; ") : ""), li);
    });
  }

  /* --------------------------------------------------------- banks */
  function bankStats(lid) {
    var ag = LINAG[lid] || [], pr = LINPROD[lid] || [], first = null, last = null;
    ag.forEach(function (r) { if (!first || r[C.first_quarter] < first) first = r[C.first_quarter]; if (!last || r[C.last_quarter] > last) last = r[C.last_quarter]; });
    return { ag: ag.length, pr: pr.length, latest: pr.filter(function (r) { return r[P.filed_in_latest]; }).length, first: first, last: last,
      kind: ag.length ? ag[0][C.entity_type] : null };
  }
  var BSTATE = { q: "", kind: "" };
  function banksPage() {
    document.title = "Banks · Card Agreements Database";
    var ids = Object.keys(LIN).filter(function (k) { return LINAG[k]; }), stats = {};
    ids.forEach(function (k) { stats[k] = bankStats(k); });
    app.innerHTML = "<h1>Banks and credit unions</h1><p class=\"muted\">" + ids.length.toLocaleString() + " issuer lineages. A lineage joins the names a bank filed under " +
      "through renames, mergers, acquisitions, portfolio sales and charter conversions; each agreement keeps the name it was filed under.</p>" +
      '<div class="filters"><label class="wide">Search<input id="b-q" type="search" placeholder="e.g. navy federal" value="' + esc(BSTATE.q) + '"></label>' +
      '<label>Kind<select id="b-kind"><option value="">any</option>' + Object.keys(ETYPES).map(function (k) { return '<option value="' + k + '"' + (BSTATE.kind === k ? " selected" : "") + ">" + ETYPES[k] + "</option>"; }).join("") +
      '<option value="major"' + (BSTATE.kind === "major" ? " selected" : "") + ">major issuers</option></select></label></div><div id=\"bres\"></div>";
    var draw = function () {
      var q = fold(BSTATE.q), list = ids.filter(function (k) {
        var s = stats[k];
        if (BSTATE.kind === "major" ? !MAJOR_LIN[k] : (BSTATE.kind && s.kind !== BSTATE.kind)) return false;
        return !q || q.split(/\s+/).every(function (p) { return LINHAY[k].indexOf(p) >= 0; });
      }).sort(function (a, b) { return stats[b].ag - stats[a].ag; });
      document.getElementById("bres").innerHTML = '<div class="bar"><span class="count">' + list.length.toLocaleString() + " lineages</span></div>" +
        '<div class="tablewrap"><table><thead><tr><th>Bank</th><th>Kind</th><th class="num">Agreements</th><th class="num">Products</th><th class="num">Products filed ' + qlabel(LATEST) +
        "</th><th>First filed</th><th>Last filed</th></tr></thead><tbody>" + list.slice(0, 300).map(function (k) {
          var s = stats[k], l = LIN[k];
          return '<tr><td><a href="#/b/' + esc(k) + '">' + esc(l.name) + "</a>" + (MAJOR_LIN[k] ? ' <span class="tag">major</span>' : "") +
            (l.chain.length > 1 ? '<div class="small muted">' + esc(l.chain.map(function (c) { return c[0]; }).join(" → ")) + "</div>" : "") +
            "</td><td>" + esc(ETYPES[s.kind] || words(s.kind || "")) + '</td><td class="num">' + n0(s.ag) + '</td><td class="num">' + n0(s.pr) + '</td><td class="num">' + n0(s.latest) +
            "</td><td>" + qlabel(s.first) + "</td><td>" + qlabel(s.last) + "</td></tr>";
        }).join("") + "</tbody></table></div>" + (list.length > 300 ? '<p class="small muted">Showing the 300 with the most agreements; search to narrow.</p>' : "");
    };
    document.getElementById("b-q").addEventListener("input", function (e) { BSTATE.q = e.target.value; draw(); });
    document.getElementById("b-kind").addEventListener("change", function (e) { BSTATE.kind = e.target.value; draw(); });
    draw();
  }
  function bankPage(lid) {
    var l = LIN[lid];
    if (!l) { app.innerHTML = '<p class="note">No bank lineage has the id ' + esc(lid) + '.</p><p><a href="#/banks">← All banks</a></p>'; return; }
    document.title = l.name + " · CADB";
    var s = bankStats(lid), ag = LINAG[lid] || [], pr = (LINPROD[lid] || []).slice().sort(function (a, b) {
      return b[P.filed_in_latest] - a[P.filed_in_latest] || b[P.n_quarters] - a[P.n_quarters]; });
    var LINKWORD = { rename: "renamed", merger: "merged", acquisition: "acquired", portfolio_sale: "card portfolio sold",
                     charter_conversion: "charter converted", holding_company_name: "filed under its holding company" };
    var html = '<div class="crumbs"><a href="#/banks">← All banks</a></div><h1>' + esc(l.name) + "</h1>" +
      '<p class="muted">' + esc(ETYPES[s.kind] || "") + (l.parent && l.parent !== l.name ? " · part of " + esc(l.parent) : "") + (MAJOR_LIN[lid] ? " · one of the major issuers in the statistics" : "") + "</p>" +
      '<div class="facts"><div class="fact"><b>Agreement texts</b><span>' + n0(s.ag) + '</span></div><div class="fact"><b>Card products</b><span>' + n0(s.pr) +
      '</span></div><div class="fact"><b>Products filed in ' + qlabel(LATEST) + "</b><span>" + n0(s.latest) + '</span></div><div class="fact"><b>Filed</b><span>' +
      qlabel(s.first) + " to " + qlabel(s.last) + "</span></div></div>";
    if (l.chain.length > 1) html += '<div class="note neutral"><b>Names in this lineage.</b> ' + l.chain.map(function (c) {
      return esc(c[0]) + ' <span class="muted">(' + qlabel(c[1]) + "–" + qlabel(c[2]) + (c[3] ? "; " + (LINKWORD[c[3]] || words(c[3])) + (c[4] ? " " + esc(c[4]) : "") : "") + ")</span>";
    }).join(" · ") + "</div>";
    html += '<div id="bchart"></div><h2>Card products</h2><div class="tablewrap"><table><thead><tr><th>Product</th><th>Type</th><th>First filed</th><th>Last filed</th><th class="num">Quarters</th><th class="num">Versions</th><th class="num">Latest APR</th><th class="num">Late fee</th></tr></thead><tbody>' +
      pr.map(function (r) {
        return '<tr><td class="prod"><a href="#/p/' + esc(r[P.product_id]) + '">' + esc(r[P.product_name]) + "</a>" + (r[P.filed_in_latest] ? ' <span class="tag">filed ' + qlabel(LATEST) + "</span>" : "") +
          "</td><td>" + esc(words(r[P.card_segment] || "")) + "</td><td>" + qlabel(r[P.first_quarter]) + "</td><td>" + qlabel(r[P.last_quarter]) + '</td><td class="num">' + r[P.n_quarters] +
          '</td><td class="num">' + r[P.n_agreements] + '</td><td class="num">' + (r[P.apr_max] == null ? "–" : (r[P.apr_min] != null && r[P.apr_min] !== r[P.apr_max] ? r[P.apr_min] + "–" : "") + r[P.apr_max] + "%") +
          '</td><td class="num">' + (r[P.late_fee] == null ? "–" : money(r[P.late_fee])) + "</td></tr>";
      }).join("") + "</tbody></table></div>" +
      '<p><a href="#/agreements?bank=' + encodeURIComponent(l.name.toLowerCase()) + '&linked=1">Every agreement in this lineage</a></p>';
    app.innerHTML = html;
    var counts = QUARTERS.map(function (q, k) { var n = 0; ag.forEach(function (r) { if (inMask(r[C.qmask], k)) n++; }); return n || null; });
    barChart(document.getElementById("bchart"), { title: "Agreement texts on file", sub: "Distinct texts filed in each quarter", values: counts, quarters: QUARTERS, unit: "agreements" });
    window.scrollTo(0, 0);
  }

  /* --------------------------------------------------------- market */
  var MSTATE = { m: "apr_max_over_prime", by: "group", w: "product" };
  var MGROUPS = [["Interest rates", ["apr_purchase_max", "apr_purchase_min", "apr_max_over_prime", "apr_min_over_prime", "variable_apr", "penalty_apr_stated", "penalty_apr"]],
    ["Fees", ["late_fee", "annual_fee", "annual_fee_if_any", "foreign_fee", "foreign_fee_if_any", "cash_advance_fee_pct", "balance_transfer_fee_pct"]],
    ["Minimum payment and grace", ["min_pay_pct", "min_pay_floor", "min_pay_interest_added", "min_pay_1pct_plus_interest", "grace_days", "grace_on_purchases", "adb_including_new"]],
    ["Plans, promotions, disputes", ["installment_plan", "deferred_interest", "arbitration", "class_action_waiver"]],
    ["Late fee bands", ["late_fee_25_or_less", "late_fee_26_to_30", "late_fee_31_to_35", "late_fee_36_to_40", "late_fee_over_40"]]];
  var MLABEL = { apr_purchase_max: "Highest purchase APR", apr_purchase_min: "Lowest purchase APR", apr_max_over_prime: "Highest APR above Prime",
    apr_min_over_prime: "Lowest APR above Prime", variable_apr: "Variable purchase APR", penalty_apr_stated: "States a penalty APR", penalty_apr: "Penalty APR",
    late_fee: "Late fee", annual_fee: "Charges an annual fee", annual_fee_if_any: "Annual fee, when charged", foreign_fee: "Charges a foreign transaction fee",
    foreign_fee_if_any: "Foreign transaction fee, when charged", cash_advance_fee_pct: "Cash advance fee (%)", balance_transfer_fee_pct: "Balance transfer fee (%)",
    min_pay_pct: "Minimum due: percent of balance", min_pay_floor: "Minimum due: dollar floor", min_pay_interest_added: "Minimum due adds interest",
    min_pay_1pct_plus_interest: "Minimum due is 1% plus interest", grace_days: "Days to pay", grace_on_purchases: "Grace period on purchases",
    adb_including_new: "Average daily balance including new purchases", installment_plan: "Installment plan offered", deferred_interest: "Deferred-interest promotions",
    arbitration: "Arbitration clause", class_action_waiver: "Class action waiver", late_fee_25_or_less: "Late fee $25 or less", late_fee_26_to_30: "Late fee $26–30",
    late_fee_31_to_35: "Late fee $31–35", late_fee_36_to_40: "Late fee $36–40", late_fee_over_40: "Late fee over $40" };
  function marketPage() {
    document.title = "Market · Card Agreements Database";
    if (!MKT) { app.innerHTML = '<p class="note">The market statistics file is missing.</p>'; return; }
    app.innerHTML = "<h1>Terms over time</h1><p class=\"muted\">Medians and shares by quarter, " + qlabel(QUARTERS[0]) + " to " + qlabel(LATEST) +
      ". Choose a term, how to split the market and how to count. The shaded band is the middle half (25th to 75th percentile).</p>" +
      '<div class="filters"><label class="wide">Term<select id="m-m">' + MGROUPS.map(function (g) {
        return '<optgroup label="' + esc(g[0]) + '">' + g[1].filter(function (k) { return MKT.measures[k]; }).map(function (k) {
          return '<option value="' + k + '"' + (MSTATE.m === k ? " selected" : "") + ">" + esc(MLABEL[k] || words(k)) + "</option>"; }).join("") + "</optgroup>";
      }).join("") + "</select></label>" +
      '<label>Split by<select id="m-by"><option value="group"' + (MSTATE.by === "group" ? " selected" : "") + '>issuer group</option><option value="segment"' + (MSTATE.by === "segment" ? " selected" : "") +
      '>card type</option><option value="all"' + (MSTATE.by === "all" ? " selected" : "") + ">no split</option></select></label>" +
      '<label>Count each<select id="m-w"><option value="product"' + (MSTATE.w === "product" ? " selected" : "") + '>card product once</option><option value="agreement"' +
      (MSTATE.w === "agreement" ? " selected" : "") + '>agreement text once</option><option value="balance"' + (MSTATE.w === "balance" ? " selected" : "") +
      ">bank, weighted by its card loans</option></select></label></div>" +
      '<div id="mchart"></div><p id="mdesc" class="small"></p>' +
      '<h2>Products whose terms moved</h2><p class="small muted">Card products filed in the quarter and an earlier one, counted by whether their highest value went up or down since the previous quarter filed.</p><div class="grid2" id="mdyn"></div>' +
      '<div class="note neutral small"><b>Counting.</b> “Card product once” gives each product the median of its versions filed that quarter, so an issuer that files dozens of pricing variants of one card counts once. “Agreement text once” counts each distinct text in force. ' +
      "“Bank, weighted by its card loans” gives each bank lineage the median of its products and weights it by its credit card loans that quarter (FDIC Call Reports, matched by name; about 99% of bank card loans are matched; credit unions are not covered). " +
      "Major issuers are the " + MKT.majors.length + " largest bank parents by card loans in " + qlabel(LATEST) + ": " + esc(MKT.majors.join(", ")) + ". The full table is <code>market_quarterly.csv</code> on the Data page.</div>";
    var draw = function () {
      var host = document.getElementById("mchart"); host.textContent = "";
      var segs = MSTATE.w === "balance" ? ["banks"] : MSTATE.by === "group" ? ["major_issuers", "other_issuers"] : MSTATE.by === "segment" ? ["general_purpose", "cobrand", "private_label", "secured"] : ["all"];
      var kind = MKT.measures[MSTATE.m][0];
      lineChart(host, { title: MLABEL[MSTATE.m] || words(MSTATE.m), sub: MSTATE.w === "balance" ? (kind === "share" ? "Share across banks" : "Median across banks") + ", each bank at the median of its products and weighted by its credit card loans; the split does not apply" :
        (kind === "share" ? "Share of " : "Median across ") + (MSTATE.w === "product" ? "card products" : "agreement texts"),
        series: marketSeries(MSTATE.w, segs, MSTATE.m, segs.length <= 2), quarters: MKT.quarters, fmt: mfmt(MSTATE.m), tickFmt: kind === "share" ? share : null,
        zero: kind === "share" ? true : null, height: 300, file: "cadb_" + MSTATE.m + "_" + MSTATE.by + "_" + MSTATE.w,
        note: { "2019_Q3": "2019 Q2 is left out: the CFPB file lacks about 70 issuers." } });
      document.getElementById("mdesc").textContent = MKT.measures[MSTATE.m][1];
    };
    ["m", "by", "w"].forEach(function (k) {
      document.getElementById("m-" + k).addEventListener("change", function (e) { MSTATE[k] = e.target.value; draw(); });
    });
    draw();
    var dyn = MKT.dynamics, dh = document.getElementById("mdyn");
    [["late_fee", "Late fee"], ["apr_max", "Highest purchase APR"], ["annual_fee", "Annual fee"], ["min_pay_floor", "Minimum due: dollar floor"]].forEach(function (t) {
      if (!dyn[t[0] + "_rose"]) return;
      lineChart(dh, { title: t[1], series: [{ label: "Raised", color: COLORS[0], values: dyn[t[0] + "_rose"] }, { label: "Cut", color: COLORS[1], values: dyn[t[0] + "_fell"] }],
        quarters: MKT.quarters, fmt: n0, zero: true, width: 640, height: 190, file: "cadb_changes_" + t[0],
        note: { "2016_Q1": "Compared with 2014 Q4 or 2015 Q4: the CFPB published nothing for 2015 Q1 to Q3." } });
    });
  }

  /* --------------------------------------------------------- agreement */
  var chunks = {}, waiting = {};
  function fail(key, msg) {
    (waiting[key] || []).forEach(function (f) { f(msg); });
    delete waiting[key];
  }
  window.CCA_DETAIL = function (key, b64) {
    try {
      var bin = atob(b64), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).json().then(function (d) {
        chunks[key] = d;
        (waiting[key] || []).forEach(function (f) { f(); });
        delete waiting[key];
      }).catch(function () { fail(key, "This browser could not unpack the agreement's detail file."); });
    } catch (e) {
      fail(key, "This browser is too old to open agreement pages. A current Chrome, Edge, Firefox or Safari will work.");
    }
  };
  function load(key, then) {
    if (chunks[key]) return then();
    if (waiting[key]) return waiting[key].push(then);
    waiting[key] = [then];
    var s = document.createElement("script");
    s.src = "data/detail/" + key + ".js";
    s.onerror = function () { fail(key, "No agreement has that id."); };
    document.head.appendChild(s);
  }
  var GROUPS_T = [
    ["Interest rates", [["apr_purchase", "Purchase APR"], ["apr_intro_purchase", "Introductory purchase APR"],
      ["apr_balance_transfer", "Balance transfer APR"], ["apr_cash_advance", "Cash advance APR"],
      ["apr_penalty", "Penalty APR"], ["apr_cap", "Cap on variable APRs"]]],
    ["Fees", [["annual_fee", "Annual fee"], ["monthly_fee", "Monthly fee"], ["late_fee", "Late fee"],
      ["returned_payment_fee", "Returned payment fee"], ["overlimit_fee", "Over-limit fee"],
      ["cash_advance_fee", "Cash advance fee"], ["balance_transfer_fee", "Balance transfer fee"],
      ["foreign_transaction_fee", "Foreign transaction fee"], ["expedited_payment_fee", "Expedited payment fee"],
      ["other_account_fee", "Other account fees"]]],
    ["Minimum payment", [["min_payment", "Minimum payment rule"]]],
    ["Grace period and balance", [["grace_period", "Grace period"], ["balance_method", "Balance method"],
      ["min_interest_charge", "Minimum interest charge"], ["payment_allocation", "Payment allocation"]]],
    ["Plans and promotions", [["installment_plan", "Installment plans"], ["promo_financing", "Promotional financing"]]],
    ["Account terms", [["card_segment", "Card type"], ["credit_limit_stated", "Credit limit stated"],
      ["security_deposit", "Security deposit"], ["security_interest", "Security interest"],
      ["arbitration", "Arbitration"], ["debt_protection", "Debt protection product"]]]
  ];
  var PCT = { pct: 1, rate: 1, theta: 1, theta_lo: 1, margin: 1, margin_min: 1, margin_max: 1, fee_pct_max: 1, apr_min: 1, apr_max: 1 };
  var USD = { first: 1, repeat: 1, max_stated: 1, min_dollar: 1, floor: 1, floor_if_delinquent: 1, first_year: 1, after: 1, amount: 1,
              interest_branch_dollars: 1, min_amount: 1 };
  var LABEL = { theta: "percent of balance", theta_lo: "percent paired with interest", pct_base: "percent applies to", fees_in_min: "fees included",
                first_year: "first year", max_stated: "up to", min_dollar: "minimum", dpr_basis: "days in year", fee_pct_max: "fee up to",
                due_days_after_close: "days from statement to due date", restore_cycles: "cycles to regain grace" };
  function unit(field, key, x) {
    if (typeof x !== "number") return esc(typeof x === "string" ? words(x) : x);
    var apr = field.indexOf("apr_") === 0, fee = /fee|deposit|limit|charge/.test(field);
    if (PCT[key] || (apr && (key === "min" || key === "max" || key === ""))) return x + "%";
    if (USD[key] || (fee && (key === "min" || key === "max" || key === ""))) return money(x);
    return String(x);
  }
  function value(v, field) {
    if (v == null) return '<span class="empty">no value</span>';
    if (Array.isArray(v)) {
      if (!v.length) return '<span class="empty">none listed</span>';
      if (typeof v[0] === "object" && v[0] !== null)
        return '<ul class="plain">' + v.map(function (x) { return "<li>" + value(x, field) + "</li>"; }).join("") + "</ul>";
      return esc(v.map(function (x) { return typeof x === "number" ? unit(field, "", x) : words(x); }).join(", "));
    }
    if (typeof v === "object") {
      var parts = Object.keys(v).filter(function (k) { return v[k] != null && !(Array.isArray(v[k]) && !v[k].length); })
        .map(function (k) {
          var x = v[k];
          var shown = k === "formula_text" ? "<code>" + esc(x) + "</code>"
            : Array.isArray(x) ? (typeof x[0] === "object" ? value(x, field) : esc(x.map(function (y) { return typeof y === "number" ? unit(field, k === "discrete" ? "min" : k, y) : words(y); }).join(", ")))
            : unit(field, k, x);
          return "<span><b>" + esc(LABEL[k] || words(k)) + "</b>" + shown + "</span>";
        });
      return parts.length ? '<div class="kv">' + parts.join("") + "</div>" : '<span class="empty">no value</span>';
    }
    return unit(field, "", v);
  }
  function term(rec, key, label) {
    var F = rec[key], inner;
    if (!(key in rec)) {
      inner = '<span class="empty">Not collected: this agreement was extracted with an earlier prompt.</span>';
    } else if (!F || typeof F !== "object" || F.status === "not_stated") {
      inner = '<span class="empty">Not stated in the agreement.</span>';
    } else {
      inner = value(F.value, key) + (F.status && F.status !== "stated" ? ' <span class="tag old">' + esc(words(F.status)) + "</span>" : "") +
        (F.evidence || []).map(function (e) {
          return "<blockquote>" + esc(e.quote) + "<cite>" + esc(e.loc || "") + "</cite></blockquote>";
        }).join("");
    }
    return '<div class="term"><div class="name">' + label + "</div><div>" + inner + "</div></div>";
  }
  function agreement(id) {
    app.innerHTML = '<p class="muted">Loading…</p>';
    if (!/^cca-[0-9a-f]{12}$/.test(id)) { app.innerHTML = '<p class="note">No agreement has the id ' + esc(id) + '.</p><p><a href="' + lastBrowse + '">← All agreements</a></p>'; return; }
    load(id.slice(-2), function (err) {
      var d = !err && chunks[id.slice(-2)][id];
      if (!d) { app.innerHTML = '<p class="note">' + esc(err || "No agreement has the id " + id + ".") + '</p><p><a href="' + lastBrowse + '">← All agreements</a></p>'; return; }
      var rec = d.rec, m = d.meta, names = m.products ? m.products.split(" | ") : [];
      var title = names.length ? names.slice(0, 3).join("; ") + (names.length > 3 ? " and " + (names.length - 3) + " more" : "") : "Product not named in the agreement";
      document.title = title + " · " + m.issuer + " · CADB";
      var issue = REPO + "/issues/new?title=" + encodeURIComponent("Extraction error: " + id) +
        "&body=" + encodeURIComponent("Agreement: " + id + "\nBank: " + m.bank + "\nField:\nWhat is wrong:\nWhat the agreement says:\n");
      var checks = [];
      if (m.implausible_removed) checks.push("an implausible APR was removed from the tables (" + m.implausible_removed + "); the value below is as extracted");
      if (m.check_formula && m.check_formula !== "ok" && m.check_formula !== "n/a")
        checks.push("the written minimum-payment formula does not match the extracted fields (" + m.check_formula + ")");
      if (m.check_quotes_not_found > 0) checks.push(m.check_quotes_not_found + " of " + m.check_quotes + " quoted passages were not found word for word in the text");
      if (m.check_numbers_unsupported > 0) checks.push(m.check_numbers_unsupported + " value(s) have a number that is not in their quotes");
      if (m.check_enum > 0) checks.push(m.check_enum + " value(s) are outside the allowed list");
      var lin = LIN[m.lineage_id];
      var ownLink = "#/agreements?bank=" + encodeURIComponent(m.issuer.toLowerCase());
      var bankLink = "#/agreements?bank=" + encodeURIComponent((lin ? lin.name : m.issuer).toLowerCase()) + "&linked=1";
      var LINKWORD = { rename: "renamed", merger: "merged", acquisition: "acquired", portfolio_sale: "card portfolio sold",
                       charter_conversion: "charter converted", holding_company_name: "filed under its holding company" };
      var chain = lin && lin.chain.length > 1 ? '<div class="note neutral"><b>Bank lineage.</b> ' + lin.chain.map(function (c) {
        var here = c[0] === m.issuer ? "<b>" + esc(c[0]) + "</b>" : esc(c[0]);
        return here + ' <span class="muted">(' + qlabel(c[1]) + "–" + qlabel(c[2]) +
          (c[3] ? "; " + (LINKWORD[c[3]] || words(c[3])) + (c[4] ? " " + esc(c[4]) : "") : "") + ")</span>";
      }).join(" · ") + '. <a href="#/b/' + esc(m.lineage_id) + '">The lineage’s page</a> · <a href="' + bankLink + '">every agreement in it</a>.</div>' : "";
      var row = BYID[id], pids = row && row[C.product_ids] ? row[C.product_ids].split(" | ") : [];
      var html = '<div class="crumbs"><a href="' + lastBrowse + '">← All agreements</a></div><h1>' + esc(title) + "</h1>" +
        '<p class="muted"><a href="' + ownLink + '" title="This bank\'s agreements">' + esc(m.issuer) + "</a> · agreement " + esc(id) +
        (m.product_name_source === "document_title" ? " · product name taken from the file name" : "") + "</p>";
      if (pids.length) html += '<div class="note neutral prodnav" id="prodnav"><b>Card product' + (pids.length > 1 ? "s" : "") + ".</b> " +
        pids.map(function (p) { return '<span data-pid="' + esc(p) + '">' + prodLink(p) + "</span>"; }).join(" · ") + "</div>";
      html += '<div class="facts">' +
        '<div class="fact"><b>Filed with the CFPB</b><span>' + qlabel(m.first_quarter) + " to " + qlabel(m.last_quarter) +
        " (" + m.n_quarters + (m.n_quarters === 1 ? " quarter" : " quarters") + ")</span></div>" +
        '<div class="fact"><b>Model</b><span>' + esc(m.model) + "</span></div>" +
        '<div class="fact"><b>Effort</b><span>' + esc(m.effort) + "</span></div>" +
        '<div class="fact"><b>Processed</b><span>' + esc(m.processed_date) + "</span></div>" +
        '<div class="fact"><b>Prompt and schema</b><span>' + esc(m.prompt_version) + " · " + esc(m.schema_version || "") + "</span></div>" +
        '<div class="fact"><b>Model\'s confidence</b><span>' + esc(m.confidence || "") + "</span></div></div>";
      html += chain;
      if (m.programme_brand) html += '<p class="small"><b>Programme brand:</b> ' + esc(m.programme_brand) + " (issued by " + esc(m.issuer) + ")</p>";
      if (m.filed_as) html += '<p class="small muted">Filed with the CFPB as “' + esc(m.bank) + "”, " + (m.filed_as === "holding_company_name" ? "its holding company's name" : "a short form of the bank's name") + ".</p>";
      if (checks.length) html += '<div class="note">Automatic checks: ' + esc(checks.join("; ")) + ".</div>";
      if (rec.notes) html += '<p><b>Extraction notes.</b> ' + esc(rec.notes) + "</p>";
      if (names.length > 3) html += '<p class="small"><b>All products covered:</b> ' + esc(names.join("; ")) + "</p>";
      html += '<div class="strip" aria-label="Quarters filed">' + QUARTERS.map(function (q) {
        return '<i class="' + (d.quarters.indexOf(q) >= 0 ? "on" : "") + '" title="' + qlabel(q) + (d.quarters.indexOf(q) >= 0 ? ": filed" : ": not filed") + '"></i>';
      }).join("") + '</div><p class="small muted">Quarters filed, ' + qlabel(QUARTERS[0]) + " to " + qlabel(LATEST) + ": " + d.quarters.map(qlabel).join(", ") + ".</p>";
      GROUPS_T.forEach(function (g) {
        html += "<h2>" + g[0] + '</h2><div class="terms">' + g[1].map(function (f) { return term(rec, f[0], f[1]); }).join("") + "</div>";
      });
      html += "<h2>Source files</h2><div class=\"tablewrap\"><table class=\"files\"><thead><tr><th>Doc</th><th>CFPB archive</th><th>Path in the archive</th><th>Role</th><th>Pages used</th></tr></thead><tbody>" +
        d.files.map(function (f) {
          return "<tr><td>" + esc(f.doc) + "</td><td>" + esc(f.source || "") + "<br><code>" + esc(f.archive || "") + "</code></td><td><code>" +
            esc(f.path || "") + "</code></td><td>" + esc(f.role || "") + "</td><td>" + esc(f.pages_used) + " of " + esc(f.pages || "?") + "</td></tr>";
        }).join("") + "</tbody></table></div>" +
        '<p class="small muted">The files are those of ' + qlabel(d.files.length ? d.files[0].quarter : m.first_quarter) +
        ", the quarter this text was extracted from. Quote locations such as “D1 p2” mean document 1, page 2.</p>" +
        (d.bank_names.length > 1 ? '<p class="small muted">Filed under these bank names: ' + esc(d.bank_names.join("; ")) + ".</p>" : "") +
        '<p><a href="' + issue + '" target="_blank" rel="noopener">Report an error in this record</a></p>';
      app.innerHTML = html;
      window.scrollTo(0, 0);
      pids.forEach(function (p) {          // previous and next version of each product
        loadProduct(p.slice(-2), function (e2) {
          var pd = !e2 && pchunks[p.slice(-2)] && pchunks[p.slice(-2)][p], span = document.querySelector('#prodnav span[data-pid="' + p + '"]');
          if (!pd || !span) return;
          var vs = pd.versions || [], k = -1;
          vs.forEach(function (v, j) { if (v[0] === id) k = j; });
          if (k < 0) return;
          var extra = ' <span class="small muted">version ' + (k + 1) + " of " + vs.length + "</span>" +
            (k > 0 ? ' <a class="small" href="#/a/' + vs[k - 1][0] + '">← earlier</a>' : "") + (k < vs.length - 1 ? ' <a class="small" href="#/a/' + vs[k + 1][0] + '">later →</a>' : "");
          span.insertAdjacentHTML("beforeend", extra);
        });
      });
    });
  }

  /* --------------------------------------------------------- data page */
  function coverage() {
    var by = INFO.filings_by_quarter || {}, all = CAL;
    var max = Math.max.apply(null, all.map(function (q) { return by[q] || 0; })), w = 12, h = 120, W = all.length * w;
    var bars = all.map(function (q, i) {
      var v = by[q] || 0, bh = Math.round(v / max * (h - 4));
      return v ? '<rect x="' + (i * w + 1) + '" y="' + (h - bh) + '" width="' + (w - 2) + '" height="' + bh + '"><title>' + qlabel(q) + ": " + v.toLocaleString() + " filings</title></rect>"
        : '<rect class="gap" x="' + (i * w + 1) + '" y="0" width="' + (w - 2) + '" height="' + h + '"><title>' + qlabel(q) + ": not published by the CFPB</title></rect>";
    }).join("");
    var ticks = all.map(function (q, i) { return q.slice(5) === "Q1" ? '<text x="' + (i * w + 1) + '" y="' + (h + 14) + '">' + q.slice(0, 4) + "</text>" : ""; }).join("");
    return '<figure class="chart"><svg viewBox="0 0 ' + W + " " + (h + 18) + '" role="img" aria-label="Agreement filings per quarter">' + bars + ticks +
      "</svg><figcaption>Agreement filings per quarter (highest: " + max.toLocaleString() + "). Grey quarters were not published by the CFPB.</figcaption></figure>";
  }
  function quality() {
    var q = INFO.quality;
    if (!q) return "";
    var rows = q.fields.map(function (f) {
      return "<tr><td>" + esc(f.field) + '</td><td class="num">' + f.errors + '</td><td class="num">' + share(f.rate) + '</td><td class="num">' + share(f.lo) + "–" + share(f.hi) + "</td></tr>";
    }).join("");
    var era = q.era.map(function (e) { return esc(e.era) + ": " + share(e.rate) + " (" + e.errors + " of " + e.n + ")"; }).join("; ");
    var fl = q.flagged.map(function (e) { return (e.flagged ? "flagged by the automatic checks " : "not flagged ") + share(e.rate) + " (" + e.errors + " of " + e.n + ")"; }).join("; ");
    return "<h2>Data quality</h2><p>An independent audit re-read a random sample of " + q.n + " agreement texts with a second model (Claude Sonnet 5.5, maximum effort) " +
      "that did not see the database's answers; a third, neutral reading settled every disagreement. Below is the share of agreements where the database's value is " +
      "materially wrong: a value that changes the number (a different payment, rate or fee), not a different way of writing the same rule.</p>" +
      '<p class="small"><b>Measured on the previous extraction.</b> This audit checked the November 2026 extraction (prompt v7). The values shown now come from a December 2026 re-run of every text with a revised prompt (v8c). ' +
      "The same audit applied to the major issuers&rsquo; agreements of 2013 Q1 and 2026 Q2 found a material error in at least one of the six core terms below (the &ldquo;any of the six&rdquo; row) in 20% and 13% of them under v8c, against 31% and 34% under v7. An audit of a random sample of the current values is planned.</p>" +
      '<div class="tablewrap"><table><thead><tr><th>Term</th><th class="num">Agreements wrong</th><th class="num">Share</th><th class="num">95% interval</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      '<p class="small">By era of the agreement: ' + era + ". By the automatic checks: " + fl + ".</p>" +
      '<p class="small muted"><b>These are lower bounds.</b> On a hand-coded gold set the audit caught 12 of the 26 errors a person found; the rest are readings both models share ' +
      "(which balance a percentage applies to, when rounding happens, which fees count). The automatic checks flag errors only weakly, so a flag is a reason to read the quotes, and its absence is no guarantee.</p>";
  }
  function datapage() {
    document.title = "Data and documentation · Card Agreements Database";
    var i = INFO, CB = window.CCA_CODEBOOK || [];
    var files = (i.downloads || []).map(function (f) {
      return '<tr><td><a href="downloads/' + esc(f.file) + '" download><code>' + esc(f.file) + '</code></a></td><td class="num">' +
        (f.rows != null ? f.rows.toLocaleString() : "") + '</td><td class="num">' + (f.mb < 0.1 ? "&lt; 0.1" : f.mb) + " MB</td><td>" + esc(f.text) + "</td></tr>";
    }).join("");
    app.innerHTML = "<h1>Data and documentation</h1>" +
      '<p class="muted">Build of ' + esc(i.built) + ". Preview for comment; not yet for citation or redistribution.</p>" +
      '<div class="facts"><div class="fact"><b>Distinct agreements</b><span>' + i.distinct_agreements.toLocaleString() + "</span></div>" +
      '<div class="fact"><b>Extracted</b><span>' + i.extracted.toLocaleString() + "</span></div>" +
      '<div class="fact"><b>Card products</b><span>' + n0(i.products) + "</span></div>" +
      '<div class="fact"><b>Agreement-quarter filings</b><span>' + i.filings.toLocaleString() + "</span></div>" +
      '<div class="fact"><b>Source PDFs</b><span>' + i.documents.toLocaleString() + "</span></div></div>" +
      "<h2>Coverage</h2>" + coverage() +
      '<h2>Download</h2><div class="tablewrap"><table><thead><tr><th>File</th><th class="num">Rows</th><th class="num">Size</th><th>Contents</th></tr></thead><tbody>' +
      files + "</tbody></table></div>" +
      '<p class="small muted">Tables join on <code>agreement_id</code>; products join on <code>product_id</code> through <code>agreement_products</code>. <code>panel</code> (agreement by quarter) and <code>product_panel</code> (product by quarter) are the ones to start from for anything over time. Parquet keeps the column types; the CSV files are gzipped.</p>' +
      "<h2>Load it</h2>" +
      '<pre><code># R\nlibrary(arrow)\nagreements &lt;- read_parquet("agreements.parquet")\npanel      &lt;- read_parquet("panel.parquet")          # agreement x quarter\nproducts   &lt;- read.csv("products.csv")\nppanel     &lt;- read_parquet("product_panel.parquet")  # product x quarter\n\n' +
      '# Python\nimport pandas as pd\nagreements = pd.read_parquet("agreements.parquet")\npanel = pd.read_parquet("panel.parquet")\nlinks = pd.read_csv("agreement_products.csv")   # agreement -> product\n\n' +
      '* Stata\nimport delimited using "panel.csv", clear varnames(1)    // after unzipping panel.csv.gz</code></pre>' +
      "<h2>Card products: how agreements are linked</h2>" +
      "<p>A bank files a new agreement text whenever any word or price changes, and before 2022 nothing in the CFPB files survives the change. A <b>product</b> groups the versions of one card: " +
      "a card name inside one bank lineage, so it follows the card through renames and mergers. Each agreement is linked from the product names printed in its text; when the text names none, " +
      "from the file's title (the CFPB's own description in 2013–2014), the issuer's form code, or the CFPB slot it shares with a named version. Names are compared after dropping document words, " +
      "the bank's own name, card networks and network tiers (Signature, World Elite).</p>" +
      "<p><b>A check against the CFPB's own ids.</b> From 2022 the CFPB gives each agreement slot an id that survives changes to its text. Where a slot holds one agreement per quarter, " +
      "consecutive versions land in the same product " + (i.linking ? Math.round(i.linking.slot_rate * 100) + "% of the time (" + n0(i.linking.slot_same) + " of " + n0(i.linking.slot_pairs) + " pairs)" : "about 9 times in 10") +
      "; most of the rest are retail-card slots reused for another store's card. The linking does not use these ids to decide, except to join two names when one contains the other. " +
      "Two limits: some issuers file generic agreements that cover several cards without naming them (Chase from 2020), and one bank files one identical text for many store cards (marked as a template).</p>" +
      quality() +
      "<h2>What to keep in mind</h2><ul>" +
      "<li>Values were extracted by a language model (the model, effort and date are on every record) and checked automatically, not read one by one. Every value carries the passage it came from.</li>" +
      "<li>An agreement is one distinct text. Counts of agreements and products are not counts of accounts or balances.</li>" +
      "<li>A blank means the agreement text does not state the value. For installment plans, promotional financing and arbitration, a blank means the feature is not mentioned; about one filing in ten is a pricing sheet with no agreement text, where those fields are blank by construction.</li>" +
      "<li>The CFPB published no files for 2015 Q1 to Q3; 2015 Q4 and 2019 Q2 are partial. Before 2022 the files carry no agreement id, so some pricing sheets are not matched to their agreement.</li>" +
      "<li>Bank names are shown as they were at the time of filing; renames, mergers and acquisitions link them into lineages.</li>" +
      "<li>APR values above 60 percent are treated as misread and blanked in the tables; the column <code>implausible_removed</code> lists them.</li></ul>" +
      '<h2>Codebook: the <code>agreements</code> table</h2>' +
      '<div class="filters"><label class="wide">Search columns<input id="cb-q" type="search" placeholder="e.g. late fee"></label></div>' +
      '<div class="tablewrap"><table><thead><tr><th>Column</th><th>Type</th><th class="num">Filled</th><th>Description</th></tr></thead><tbody id="cb"></tbody></table></div>' +
      '<h2>Codebook: product and market tables</h2><div class="tablewrap"><table><thead><tr><th>Table</th><th>Column</th><th>Description</th></tr></thead><tbody>' +
      (window.CCA_CODEBOOK2 || []).map(function (r) { return "<tr><td><code>" + esc(r[0]) + "</code></td><td><code>" + esc(r[1]) + "</code></td><td>" + esc(r[2]) + "</td></tr>"; }).join("") +
      "</tbody></table></div>";
    var draw = function () {
      var q = fold(document.getElementById("cb-q").value);
      document.getElementById("cb").innerHTML = CB.filter(function (r) { return !q || fold(r[0] + " " + r[3]).indexOf(q) >= 0; }).map(function (r) {
        return "<tr><td><code>" + esc(r[0]) + "</code></td><td>" + esc(r[1]) + '</td><td class="num">' + Number(r[2]).toLocaleString() + "</td><td>" + esc(r[3]) + "</td></tr>";
      }).join("") || '<tr><td colspan="4" class="muted">No column matches.</td></tr>';
    };
    document.getElementById("cb-q").addEventListener("input", draw);
    draw();
  }

  /* --------------------------------------------------------- minimum payment rules */
  var MP = window.CCA_MINPAY || null, MPKEY = {}, MPSTATE = { g: "major_issuers", q: "", grp: "", rule: "" };
  if (MP) MP.types.forEach(function (t) { MPKEY[t[0]] = t; });
  var MPMAIN = ["p1i", "plo", "pmid", "phi"];             // the four rule types drawn over time (fixed colors s1..s4)
  var MPSTATED = ["p1i", "pxi", "plo", "pmid", "phi", "full", "stmt", "other"];
  function mpTotal(group, i) { var s = MP.share[group], t = 0; MPSTATED.forEach(function (k) { t += s[k][i]; }); return t; }
  function mpShare(group, key) {           // share of products with a stated rule ("not stated" left out)
    return MP.quarters.map(function (q, i) { var t = mpTotal(group, i); return t ? MP.share[group][key][i] / t : null; });
  }
  function mpMix(group) {
    var L = MP.quarters.length - 1, t = mpTotal(group, L);
    return MPSTATED.map(function (k) { return { key: k, label: MPKEY[k][1], n: MP.share[group][k][L], share: t ? MP.share[group][k][L] / t : 0 }; });
  }
  function mixFigure(title, sub, rows) {
    return '<figure class="viz mix"><figcaption><b>' + esc(title) + "</b><span>" + esc(sub) + "</span></figcaption>" + rows.map(function (r) {
      return '<div class="mixrow"><span class="mixlabel">' + esc(r.label) + '</span><span class="mixbar" aria-hidden="true"><i style="width:' + (r.share * 100).toFixed(1) +
        '%"></i></span><span class="mixval">' + Math.round(r.share * 100) + "%<small>" + n0(r.n) + "</small></span></div>";
    }).join("") + "</figure>";
  }
  function mpRule(key) {                    // a typical rule of each type, from the latest quarter's medians
    var bt = MP.by_type[key] || {}, F = bt.floor_median || 25, th = (bt.theta_median || 1) / 100;
    var plus = key === "p1i" || key === "pxi";
    return { key: key, F: F, th: th, plus: plus,
      label: (key === "p1i" ? "1%" : pct(th * 100)) + " of the balance" + (plus ? " + interest" : "") + ", $" + F + " floor",
      due: function (S, I) { return Math.min(S, Math.max(F, th * S + (plus ? I : 0))); } };
  }
  function mpSim(rule, B0, apr) {           // pay only the minimum, no new purchases, interest = balance × APR / 12
    var B = B0, r = apr / 1200, interest = 0, first = null;
    for (var m = 1; m <= 600; m++) {
      var I = B * r, S = B + I, due = rule.due(S, I);
      if (first == null) first = due;
      interest += I; B = S - due;
      if (B <= 0.005) return { first: first, months: m, interest: interest };
    }
    return { first: first, months: null, interest: null, grows: B > B0 };
  }
  function minpayPage() {
    document.title = "Minimum payment rules · Card Agreements Database";
    if (!MP) { app.innerHTML = '<p class="note">The minimum payment file is missing (run pipeline/build_minpay.py).</p>'; return; }
    var L = MP.quarters.length - 1, mj = mpMix("major_issuers"), ot = mpMix("other_issuers");
    var mixShare = function (rows, keys) { return rows.filter(function (r) { return keys.indexOf(r.key) >= 0; }).reduce(function (a, r) { return a + r.share; }, 0); };
    var common = function (list, f) {      // the five values most products state, exact, with their counts
      var top = list.slice().sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5).map(function (v) { return f(v[0]) + " (" + v[1].toLocaleString("en-US") + ")"; });
      return top.length > 1 ? top.slice(0, -1).join(", ") + " and " + top[top.length - 1] : top.join("");
    };
    var floorMed = ser("product", "all", "min_pay_floor", "median"), fm = floorMed ? floorMed[floorMed.length - 1] : null;
    var html = '<section class="hero"><p class="kicker">Minimum payment rules</p><h1>How credit card minimum payments are set</h1>' +
      '<p class="lede">Every agreement says how the minimum payment due is computed. Across ' + n0(MP.products_latest) + " card products filed in " + qlabel(LATEST) +
      ", " + n0(MP.stated_latest) + " state a formula. This page sorts those formulas into a few rule types, shows which banks use which, and how the rules have shifted since " +
      qlabel(QUARTERS[0]) + ". It is meant for researchers who need the rule behind a card's required payment, for example to tell a minimum payment from a larger one in account data.</p></section>" +
      '<div class="tiles">' +
      tile("Major issuers: 1% + interest", mixShare(mj, ["p1i"]) ? Math.round(mixShare(mj, ["p1i"]) * 100) + "%" : "–", "of their products with a stated rule, " + qlabel(LATEST)) +
      tile("Major issuers: any % + interest", Math.round(mixShare(mj, ["p1i", "pxi"]) * 100) + "%", "the month's interest is added to the percent") +
      tile("Other issuers: under 2.5% of balance", Math.round(mixShare(ot, ["plo"]) * 100) + "%", "a percent of the balance, interest not added") +
      tile("Other issuers: 2.5% to 3.5%", Math.round(mixShare(ot, ["pmid"]) * 100) + "%", "mostly 3% of the balance") +
      tile("Dollar floor, median", fm == null ? "–" : money(fm), "across card products, " + qlabel(LATEST)) + "</div>" +
      '<h2>How a rule is written</h2><div class="anatomy"><div class="formula" role="img" aria-label="minimum due equals the smaller of the balance and the larger of the floor and theta times the balance plus interest and fees, plus any past-due amount">' +
      '<span class="f-op">min</span>( <span class="f-v">B</span>, <span class="f-op">max</span>( <span class="f-v">F</span>, <span class="f-v">θ</span>·<span class="f-v">B</span> + <span class="f-v f-opt">I</span> + <span class="f-v f-opt">fees</span> ) ) + <span class="f-v f-opt">past due</span></div>' +
      '<dl class="defs"><div><dt>B</dt><dd>The statement balance (some agreements exclude new charges).</dd></div>' +
      "<div><dt>θ</dt><dd>A percent of the balance. Most common, by number of products: " + common(MP.thetas, function (v) { return (+(+v).toFixed(2)) + "%"; }) + ".</dd></div>" +
      "<div><dt>F</dt><dd>A dollar floor. Most common, by number of products: " + common(MP.floors, money) + ".</dd></div>" +
      "<div><dt>I, fees</dt><dd>The month's interest, and often late and other fees. “Plus interest” rules add them, so the percent pays down principal; flat rules leave them out.</dd></div>" +
      "<div><dt>min(B, …)</dt><dd>Never more than the balance. Any past-due amount is added on top.</dd></div></dl></div>" +
      '<div class="tablewrap"><table class="types"><thead><tr><th>Rule type</th><th>What it means</th><th>A typical formula, as extracted</th><th class="num">Products, ' + qlabel(LATEST) +
      "</th></tr></thead><tbody>" + MP.types.map(function (t) {
        return "<tr><td><b>" + esc(t[1]) + "</b></td><td>" + esc(t[2]) + "</td><td>" + (MP.examples[t[0]] ? "<code>" + esc(MP.examples[t[0]]) + "</code>" : '<span class="na">–</span>') +
          '</td><td class="num">' + n0(MP.by_type[t[0]] ? MP.by_type[t[0]].n : 0) + "</td></tr>";
      }).join("") + "</tbody></table></div>" +
      '<p class="small muted">In the formulas, <code>B</code> is the balance, <code>Bp</code> the balance before new charges, <code>I</code> interest, <code>PD</code> past due, <code>OL</code> over-limit and <code>PLAN</code> installment-plan payments. ' +
      'In the data, the rule is in <code>min_payment_theta</code>, <code>min_payment_floor</code>, <code>min_payment_interest_position</code> (<code>inside_max</code>, <code>after_max</code> or <code>excluded</code>), the <code>min_payment_fees_*</code> fields and <code>min_payment_formula_text</code>; see the <a href="#/data">codebook</a>.</p>' +
      "<h2>The rules in use today</h2><p class=\"muted small\">Card products filed in " + qlabel(LATEST) + " with a stated rule. Each product counts once, under the rule type of its versions filed that quarter.</p>" +
      '<div class="grid2">' + mixFigure("Major issuers", n0(mpTotal("major_issuers", L)) + " products", mj) + mixFigure("Other issuers", n0(mpTotal("other_issuers", L)) + " products", ot) + "</div>" +
      '<h2>Changes over time</h2><div class="filters narrow"><label>Issuers<select id="mp-g"><option value="major_issuers">major issuers</option><option value="other_issuers">other issuers</option><option value="all">all issuers</option></select></label></div>' +
      '<div id="mp-trend"></div><div class="grid2" id="mp-mkt"></div>' +
      '<h3>Products that switched rule type</h3><p class="small muted">A product counts when its rule type differs from the previous quarter it was filed. Moves into or out of “not stated” and “other formula” are left out, since they mostly reflect how an agreement was written or read.</p>' +
      '<div class="grid2"><div id="mp-swq"></div><div id="mp-sw"></div></div>' +
      '<h2>Which banks use which rules</h2><p class="muted small">Banks and credit unions with products filed in ' + qlabel(LATEST) + ". Percent and floor list each value stated in their agreements, with the number of products that state it.</p>" +
      '<div class="filters"><label class="wide">Search<input id="mp-q" type="search" placeholder="e.g. capital one, navy federal"></label>' +
      '<label>Issuers<select id="mp-grp"><option value="">all</option><option value="major">major issuers</option><option value="other">other issuers</option></select></label>' +
      '<label>Uses rule<select id="mp-rule"><option value="">any</option>' + MP.types.map(function (t) { return '<option value="' + t[0] + '">' + esc(t[1]) + "</option>"; }).join("") + "</select></label></div>" +
      '<div id="mp-banks"></div>' +
      '<h2>Same balance, different rules</h2><div class="calc"><p class="small muted">Paying only the minimum, with no new purchases. Each row is a typical rule of its type, with the median percent and floor of ' + qlabel(LATEST) +
      ". An illustration, not any bank's statement: interest is the balance times the APR over 12, and fees are left out.</p>" +
      '<div class="calcrow"><label>Balance ($)<input id="mp-b" type="number" min="0" step="100" value="2000"></label><label>APR (%)<input id="mp-r" type="number" min="0" max="60" step="0.25" value="24"></label></div>' +
      '<div class="tablewrap"><table class="mpsim"><thead><tr><th>Rule</th><th class="num">First minimum</th><th class="num">Months to pay off</th><th class="num">Interest paid</th></tr></thead><tbody id="mp-sim"></tbody></table></div></div>' +
      '<div class="note neutral small"><b>How this is counted.</b> Rule types come from the extracted formula fields: the percent (<code>θ</code>), whether interest is added (<code>min_payment_interest_position</code>) and the form of the rule. ' +
      "Shares are over products with a stated rule. Major issuers are the " + (MKT ? MKT.majors.length : 15) + " largest bank parents by card loans in " + qlabel(LATEST) + (MKT ? ": " + esc(MKT.majors.join(", ")) : "") +
      ". Built by <code>pipeline/build_minpay.py</code>; every value links back to the quoted agreement text on the agreement pages.</div>";
    app.innerHTML = html;

    var gsel = document.getElementById("mp-g"); gsel.value = MPSTATE.g;
    var drawTrend = function () {
      var host = document.getElementById("mp-trend"); host.textContent = "";
      lineChart(host, { title: "Which rules products use", sub: "Share of card products with a stated rule, " + GROUPS[MPSTATE.g].toLowerCase(),
        series: MPMAIN.map(function (k, i) { return { label: MPKEY[k][1], short: MPKEY[k][1], color: COLORS[i], values: mpShare(MPSTATE.g, k) }; }),
        quarters: MP.quarters, fmt: share, tickFmt: share, zero: true, height: 300, file: "cadb_minpay_types_" + MPSTATE.g });
    };
    gsel.addEventListener("change", function (e) { MPSTATE.g = e.target.value; drawTrend(); });
    drawTrend();

    if (MKT) {
      var mk = document.getElementById("mp-mkt"), three = ["major_issuers", "other_issuers", "balance|banks"];
      lineChart(mk, { title: "Dollar floor", sub: "Median across card products, dollars", series: marketSeries("product", three, "min_pay_floor", false),
        quarters: MKT.quarters, fmt: money, zero: false, file: "cadb_min_pay_floor" });
      lineChart(mk, { title: "Percent of the balance", sub: "Median across card products with a formula", series: marketSeries("product", three, "min_pay_pct", false),
        quarters: MKT.quarters, fmt: pct, zero: true, file: "cadb_min_pay_pct" });
      lineChart(mk, { title: "Adds the month's interest", sub: "Among card products whose formula says either way", series: marketSeries("product", three, "min_pay_interest_added", false),
        quarters: MKT.quarters, fmt: share, tickFmt: share, zero: true, max: 0.01, file: "cadb_min_pay_interest_added" });
      var dyn = MKT.dynamics;
      if (dyn.min_pay_floor_rose) lineChart(mk, { title: "Products that changed their floor or percent", sub: "Products filed in the quarter and an earlier one",
        series: [{ label: "Floor raised", color: COLORS[0], values: dyn.min_pay_floor_rose }, { label: "Floor cut", color: COLORS[1], values: dyn.min_pay_floor_fell },
                 { label: "Percent raised", color: COLORS[2], values: dyn.min_pay_pct_rose }, { label: "Percent cut", color: COLORS[3], values: dyn.min_pay_pct_fell }],
        quarters: MKT.quarters, fmt: n0, zero: true, file: "cadb_min_pay_changes", note: { "2016_Q1": "Compared with 2014 Q4 or 2015 Q4: the CFPB published nothing for 2015 Q1 to Q3." } });
    }
    barChart(document.getElementById("mp-swq"), { title: "Rule-type switches per quarter", sub: "Card products whose rule type changed", values: MP.switch_q, quarters: MP.quarters, unit: "products switched" });
    var swRows = function (list) {
      return list.slice(0, 8).map(function (s) { return "<tr><td>" + esc(MPKEY[s[0]][1]) + '</td><td aria-hidden="true">→</td><td>' + esc(MPKEY[s[1]][1]) + '</td><td class="num">' + n0(s[2]) + "</td></tr>"; }).join("");
    };
    document.getElementById("mp-sw").innerHTML = '<figure class="viz"><figcaption><b>Most common switches</b><span>Since ' + qlabel(MP.recent_from) + ", and over the whole file</span></figcaption>" +
      '<div class="tablewrap"><table><thead><tr><th>From</th><th></th><th>To</th><th class="num">Products</th></tr></thead><tbody>' +
      '<tr class="sep"><td colspan="4">Since ' + qlabel(MP.recent_from) + "</td></tr>" + swRows(MP.switches_recent) +
      '<tr class="sep"><td colspan="4">' + qlabel(QUARTERS[0]) + " to " + qlabel(LATEST) + "</td></tr>" + swRows(MP.switches) + "</tbody></table></div></figure>";

    var banks = MP.banks.map(function (b) {
      return { id: b[0], name: b[1], major: b[2], n: b[3], types: b[4], pcts: b[5], floors: b[6], hay: fold(b[1] + " " + (LINHAY[b[0]] || "")) };
    });
    var vals = function (list, f) {        // the exact values stated, each with its number of products
      if (!list.length) return '<span class="na">–</span>';
      return '<span class="vals">' + list.map(function (v) { return "<span>" + f(v[0]) + (list.length > 1 ? "<small>" + v[1] + "</small>" : "") + "</span>"; }).join("") + "</span>";
    };
    var drawBanks = function () {
      var q = fold(MPSTATE.q), list = banks.filter(function (b) {
        if (MPSTATE.grp === "major" && !b.major) return false;
        if (MPSTATE.grp === "other" && b.major) return false;
        if (MPSTATE.rule && !b.types[MPSTATE.rule]) return false;
        return !q || q.split(/\s+/).every(function (p) { return b.hay.indexOf(p) >= 0; });
      });
      document.getElementById("mp-banks").innerHTML = '<div class="bar"><span class="count">' + n0(list.length) + " banks and credit unions</span></div>" +
        '<div class="tablewrap"><table class="mpbanks"><thead><tr><th>Bank</th><th class="num">Products</th><th>Rule types (products)</th><th>Percent (products)</th><th>Floor (products)</th></tr></thead><tbody>' +
        list.slice(0, 200).map(function (b) {
          var ks = Object.keys(b.types).sort(function (x, y) { return b.types[y] - b.types[x]; });
          return '<tr><td><a href="#/b/' + esc(b.id) + '">' + esc(b.name) + "</a>" + (b.major ? ' <span class="tag">major</span>' : "") + '</td><td class="num">' + n0(b.n) +
            '</td><td><span class="chips">' + ks.map(function (k) { return '<span class="chip chip-' + k + '">' + esc(MPKEY[k][1]) + " <b>" + b.types[k] + "</b></span>"; }).join("") +
            '</span></td><td data-l="Percent">' + vals(b.pcts, function (v) { return (+(+v).toFixed(2)) + "%"; }) + '</td><td data-l="Floor">' + vals(b.floors, money) + "</td></tr>";
        }).join("") + "</tbody></table></div>" + (list.length > 200 ? '<p class="small muted">Showing the first 200; search or filter to narrow.</p>' : "");
    };
    [["mp-q", "q", "input"], ["mp-grp", "grp", "change"], ["mp-rule", "rule", "change"]].forEach(function (c) {
      var el = document.getElementById(c[0]); el.value = MPSTATE[c[1]];
      el.addEventListener(c[2], function (e) { MPSTATE[c[1]] = e.target.value; drawBanks(); });
    });
    drawBanks();

    var rules = ["p1i", "pxi", "plo", "pmid", "phi"].map(mpRule);
    var drawSim = function () {
      var B = num(document.getElementById("mp-b").value), apr = num(document.getElementById("mp-r").value);
      document.getElementById("mp-sim").innerHTML = rules.map(function (r) {
        if (B == null || apr == null || B <= 0) return "<tr><td>" + esc(r.label) + '</td><td class="num" colspan="3"><span class="na">enter a balance and an APR</span></td></tr>';
        var o = mpSim(r, B, apr);
        return "<tr><td>" + esc(r.label) + '</td><td class="num" data-l="First minimum">' + money(+o.first.toFixed(2)) + '</td><td class="num" data-l="Months to pay off">' +
          (o.months == null ? '<span class="warnword">' + (o.grows ? "never: the balance grows" : "over 50 years") + "</span>" : n0(o.months) + " (" + (o.months / 12).toFixed(1) + " yrs)") +
          '</td><td class="num" data-l="Interest paid">' + (o.interest == null ? "–" : "$" + n0(Math.round(o.interest))) + "</td></tr>";
      }).join("");
    };
    ["mp-b", "mp-r"].forEach(function (id) { document.getElementById(id).addEventListener("input", drawSim); });
    drawSim();
  }

  /* --------------------------------------------------------- router */
  function route() {
    var h = location.hash.replace(/^#\/?/, ""), nav = "home", path = h.split("?")[0], qs = h.indexOf("?") >= 0 ? h.slice(h.indexOf("?") + 1) : "";
    if (path.indexOf("a/") === 0) { nav = "agreements"; agreement(path.slice(2)); }
    else if (path.indexOf("p/") === 0) { nav = "products"; productPage(path.slice(2)); }
    else if (path.indexOf("b/") === 0) { nav = "banks"; bankPage(path.slice(2)); }
    else if (path === "products") { nav = "products"; pstate = readState(qs, PDEFAULTS); lastProducts = hashOf("products", pstate, PDEFAULTS); productsPage(); window.scrollTo(0, 0); }
    else if (path === "banks") { nav = "banks"; banksPage(); window.scrollTo(0, 0); }
    else if (path === "market") { nav = "market"; marketPage(); window.scrollTo(0, 0); }
    else if (path === "minpay") { nav = "minpay"; minpayPage(); window.scrollTo(0, 0); }
    else if (path === "data") { nav = "data"; datapage(); window.scrollTo(0, 0); }
    else if (path === "agreements" || (path === "" && qs)) {          // "#/?bank=…" links from before the overview page
      nav = "agreements"; state = readState(qs, DEFAULTS); lastBrowse = stateHash(); browse();
    }
    else { home(); window.scrollTo(0, 0); }
    Array.prototype.forEach.call(document.querySelectorAll("nav a"), function (a) {
      a.className = a.getAttribute("data-nav") === nav ? "on" : "";
    });
  }
  document.getElementById("buildline").textContent = "Data built " + INFO.built + ".";
  window.addEventListener("hashchange", route);
  route();
})();
