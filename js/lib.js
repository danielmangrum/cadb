/* Shared parts: the tables, words for a rule, the arithmetic as a table, marked clauses, search, charts, address and theme. */
(function () {
  "use strict";
  const C = CADB.core, Q = C.quarters, LAST = Q.length - 1, X = (window.X = { C, Q, LAST });
  const $ = (X.$ = (s, r) => (r || document).querySelector(s)), all = (X.all = (s, r) => [...(r || document).querySelectorAll(s)]);
  X.REPO = "https://github.com/danielmangrum/card-agreements-database";
  X.phone = matchMedia("(max-width: 760px)");

  /* ---- text and numbers */
  const esc = (X.esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]));
  const n0 = (X.n = (v) => (v == null ? "" : Number(v).toLocaleString("en-US")));
  const usd = (X.usd = (v) => (v == null ? "" : (v < 0 ? "−" : "") + "$" + (Number.isInteger(+v) ? Math.abs(v).toLocaleString("en-US") : Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }))));
  const usd2 = (X.usd2 = (v) => (v == null ? "" : "$" + (+v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })));
  const pct = (X.pct = (v) => (v == null ? "" : +(+v).toFixed(3) + "%"));
  X.share = (v) => (v == null ? "" : Math.round(v * 100) + "%");
  X.plural = (n, one, many) => n0(n) + " " + (n === 1 ? one : many || one + "s");
  X.fold = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘]/g, "'").toLowerCase();
  X.cap = (s) => s.replace(/^./, (z) => z.toUpperCase());
  X.und = (s) => String(s).replace(/_/g, " ");
  X.and = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);
  X.range = (a, b, f) => (a == null && b == null ? "" : a == null || b == null || a === b ? f(b == null ? a : b) : f(a) + " to " + f(b));
  X.num = (el) => { const v = parseFloat(el.value); return isNaN(v) || v < 0 ? null : v; };
  X.stop = (s) => (/[.!?]$/.test(s) ? "" : ".");
  X.tidy = (s) => String(s || "").replace(/\s+(?=[®™℠])/g, "");
  X.dot = (s) => (/[.!?]$/.test(s) ? s : s + ".");

  /* ---- quarters */
  const calOf = (q) => +q.slice(0, 4) * 4 + +q.slice(6) - 1, CAL0 = calOf(Q[0]);
  X.q = (i) => (typeof i === "number" ? Q[i] : String(i || "")).replace("_", "\u00a0");
  X.cal = (i) => calOf(typeof i === "number" ? Q[i] : i) - CAL0;                      // calendar position; gaps stay gaps
  X.NCAL = X.cal(LAST) + 1;
  X.calName = (k) => Math.floor((k + CAL0) / 4) + "_Q" + ((k + CAL0) % 4 + 1);
  X.span = (a, b) => (a === b ? X.q(a) : X.q(a) + "\u00a0to " + X.q(b));
  X.year = (i) => +Q[i].slice(0, 4);
  X.inMask = (m, k) => !!(m[Math.floor(k / C.bits)] & (1 << k % C.bits));
  X.missing = []; for (let k = 0; k < X.NCAL; k++) if (Q.indexOf(X.calName(k)) < 0) X.missing.push(k);
  X.partial = Q.map((q) => C.partial[q] || null);

  /* ---- the tables */
  X.SEG = { general_purpose: "General purpose", secured: "Secured", cobrand: "Co-brand", private_label: "Store card", business: "Business", charge: "Charge card", other: "Other" };
  X.seg = (s) => X.SEG[(s || "").split(" | ")[0]] || "Not classified";
  X.KIND = { bank: "Bank", credit_union: "Credit union", thrift: "Savings bank or thrift", finance_company: "Finance company", retailer: "Retailer", other: "Other" };
  X.TYPE = {}; C.types.forEach((t) => { X.TYPE[t[0]] = { key: t[0], label: t[1], text: t[2] }; });
  X.FORMULAS = ["p1i", "pxi", "two", "plo", "pmid", "phi"];
  X.banks = C.banks.map((b, i) => ({ i, id: b[0], name: b[1], major: b[2], kind: b[3] })); X.bankById = {}; X.banks.forEach((b) => { X.bankById[b.id] = b; });
  X.byId = {};
  function decode(rows, rules, names, on) {
    return rows.map((r) => {
      const c = {}; C.cols.forEach((k, i) => { c[k] = r[i]; });
      const b = X.banks[c.lin]; c.lineage = b.name; c.lid = b.id; c.major = b.major; c.kind = b.kind; c.bank = c.bank == null ? b.name : names[c.bank];
      c.rule = c.rule == null ? null : rules[c.rule]; c.type = Pay.type(c.rule); c.apr = c.aprHi != null ? c.aprHi : c.aprLo; c.on = on;
      c.hay = X.fold(c.name + " " + c.bank + " " + c.lineage); X.byId[c.id] = c; return c;
    });
  }
  X.cards = decode(C.cards, C.rules, C.names, true); X.past = null;
  X.withPast = () => X.load("past").then((d) => { if (!X.past) X.past = decode(d.cards, d.rules, d.names, false); return X.past; });
  X.due = (c, B, apr, late) => Pay.due(c.rule, B, apr == null ? c.apr : apr, late);

  /* ---- files read when asked for: gzip in base64, so the folder opens without a server */
  const files = {}, open = {};
  CADB.pack = (name, text) => {
    const w = open[name]; if (!w) return;
    if (typeof DecompressionStream === "undefined") return w.no(new Error("This browser is too old to unpack the data files. A current Chrome, Edge, Firefox or Safari will work."));
    const s = atob(text), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).json().then(w.ok, () => w.no(new Error("A data file could not be unpacked.")));
  };
  X.load = (name) => files[name] || (files[name] = new Promise((ok, no) => {
    open[name] = { ok, no }; const s = document.createElement("script"); s.src = "data/" + name + ".js";
    s.onerror = () => { delete files[name]; no(new Error("missing")); }; document.head.appendChild(s);
  }));

  /* ---- a rule in words. With html, each part carries the ink of its note beside the clause */
  X.words = (r, html) => {
    const t = Pay.type(r), k = (n, s) => (html ? '<span class="k k' + n + '">' + s + "</span>" : s);
    if (t === "none") return "No rule stated";
    if (t === "full") return "The full balance, every month";
    if (t === "stmt") return "Whatever the monthly statement says";
    if (!Pay.canPay(r) || r[7] == null) return r[1] != null ? "A rule of another kind, with a " + usd(r[1]) + " floor" : "A rule of another kind";
    const F = r[1], th = r[3] || 0, lo = r[4], c = r[5] || 0, top = Math.max(th, lo || 0), P = (v) => k(2, pct(v) + " of the balance"), I = k(3, "interest"), fl = F ? k(1, usd(F)) : "";
    if (t === "two") {
      const second = (c ? k(3, usd(c)) + (lo ? " and " + P(lo) : "") + " plus " : lo ? P(lo) + " plus " : "the month’s ") + I;
      return (fl ? "The largest of " + fl + ", " : "The larger of ") + P(th) + ", or " + second;
    }
    if (!top) return (fl ? "The larger of " + fl + " or " : "") + (c ? k(3, usd(c)) + " plus " : "") + I;
    if (r[7] === "excluded") return fl ? "The larger of " + fl + " or " + P(top) : X.cap(P(top));
    if (r[7] === "after_max") return fl ? "The larger of " + fl + " or " + P(top) + ", plus " + I : P(top) + " plus " + I;
    return fl ? "The larger of " + fl + ", or " + P(top) + " plus " + I : P(top) + " plus " + I;
  };
  X.short = (r) => {                                   /* one line for tables */
    const t = Pay.type(r); if (!X.FORMULAS.includes(t)) return X.TYPE[t].label;
    const th = r[3] || r[4], b = pct(th) + (t === "two" ? " or " + (r[5] ? usd(r[5]) : r[4] ? pct(r[4]) : "") + (r[5] || r[4] ? " + interest" : "interest") : r[7] === "excluded" ? "" : " + interest");
    return (r[1] ? usd(r[1]) + " or " : "") + b;
  };

  /* ---- the arithmetic, line by line */
  const HOW = { up: "up to the next dollar", down: "down to the dollar", nearest: "to the nearest dollar" };
  X.TWO = { t: ["Transactor", "Paid in full last month, no interest"], r: ["Revolver", "Carried a balance, interest charged"] };
  X.amt = (k, v) => (v == null ? "–" : '<b class="amt sm' + (k === "t" ? " open" : "") + '">' + usd2(v) + "</b>");      // open box: transactor; filled: revolver
  X.both = (z) => '<span class="both">' + X.amt("t", z.t) + X.amt("r", z.r) + "</span>";
  X.working = (r, B, apr, late) => {                     /* one row per step, a column for each of the two */
    const z = Pay.pair(r, B, apr, late); if (z.t == null) return "";
    const V = r[0] === "formula" && z.r != null ? Pay.parts(r, B, apr, late) : null, out = [];
    const cell = (v, c) => "<td" + (c ? ' class="' + c + '"' : "") + ">" + (v == null ? "–" : usd2(v)) + "</td>", row = (cls, h, t, v, ct, cv) => '<tr class="' + cls + '"><td>' + h + "</td>" + cell(t, ct) + cell(v, cv) + "</tr>";
    const wrap = () => '<table class="sum"><caption class="sr">How the two minimum payments are worked out</caption><thead><tr><td></td><th scope="col">Transactor</th><th scope="col">Revolver</th></tr></thead><tbody>' + out.join("") + "</tbody></table>";
    if (r[0] === "pay_in_full") { out.push(row("tot", "The whole balance", z.t, z.r)); return wrap(); }
    const T = Pay.parts(r, B, 0, 0), S = V || T, f = Pay.fields(r), v = (k) => (V ? V[k] : null), differ = (a, b) => Math.abs(T[a] - T[b]) > 0.004 || (V && Math.abs(V[a] - V[b]) > 0.004);
    const I = V ? B * (apr || 0) / 1200 : null, iLab = "month’s interest" + (apr == null ? "" : " at " + pct(apr)), inI = f.interest_position === "inside_max", inF = f.fees_position === "inside_max" && S.F > 0;
    const other = V && Math.abs(V.Bp - B) > 0.004, of = " of " + (other ? "that balance" : usd(B)) + (f.rounding_stage === "pct_term" && HOW[f.issuer_rounding] ? ", rounded " + HOW[f.issuer_rounding] : "");
    if (other) out.push(row("sub", "Balance before this month’s interest" + (late ? " and fees" : ""), T.Bp, V.Bp));
    const L = [], bits = (S.b0 > 0 ? 1 : 0) + (S.c > 0 ? 1 : 0) + (inI ? 1 : 0) + (inF ? 1 : 0);
    if (S.floor) L.push({ k: "floor", h: "The floor" });
    if (S.two && S.a > 0) L.push({ k: "a", h: pct(S.theta * 100) + of });
    if (S.b > 0 || !L.length) L.push(bits < 2 ? { k: "b", h: S.c ? usd(S.c) : inI && !S.b0 ? "A " + iLab : pct(S.lo * 100) + of }
      : { k: "b", h: "Together", pre: (S.b0 ? row("sub", pct(S.lo * 100) + of, T.b0, v("b0")) : "") + (S.c ? row("sub", "Fixed amount", T.c, v("c")) : "") + (inI ? row("sub", "A " + iLab, null, I) : "") + (inF ? row("sub", "Late fee", null, V.F) : "") });
    const top = (p) => (p && L.length > 1 ? L.reduce((m, l) => (p[l.k] > p[m.k] + 1e-9 ? l : m), L[0]) : null), tt = top(T), tv = top(V);
    L.forEach((l) => out.push((l.pre || "") + row("", l.h, T[l.k], v(l.k), tt && (l === tt ? "on" : "off"), tv && (l === tv ? "on" : "off"))));
    if (differ("core", "raw")) out.push(row("", "Rounded " + HOW[f.issuer_rounding], T.core, v("core")));
    if (f.interest_position === "after_max") out.push(row("", "Plus a " + iLab, null, I));
    if (f.fees_position === "after_max" && S.F) out.push(row("", "Plus the late fee", null, S.F));
    if (differ("tot", "tot0")) out.push(row("", "Rounded " + HOW[f.issuer_rounding], T.tot, v("tot")));
    if (differ("tot", "due")) out.push(row("", "Never more than the balance", T.due, v("due")));
    out.push(row("tot", "Minimum payment", z.t, z.r)); return wrap();
  };
  X.gap = (r, B, apr, late) => {                         /* what the interest does to the minimum, in a sentence */
    const z = Pay.pair(r, B, apr, late); if (z.t == null) return "";
    if (z.r == null) return "Enter an APR to work out the revolver’s minimum.";
    const p = Pay.parts(r, B, apr, late), inR = r[7] === "inside_max" || r[7] === "after_max", I = usd2(B * (apr || 0) / 1200);
    if (Math.abs(z.gap) > 0.004) return "<b>The revolver owes " + usd2(Math.abs(z.gap)) + (z.gap > 0 ? " more." : " less.</b> The percentage is taken on the balance before interest.") + (z.gap > 0 ? "</b> The month’s interest is " + I + (p && p.F ? ", and the late fee counts too." : ".") : "");
    return "<b>The two are the same here.</b> " + (r[0] === "pay_in_full" ? "The whole balance is due either way." : !inR ? "This rule does not count interest." : p.due >= B - 0.004 ? "The whole balance is due either way." : p.raw <= p.floor + 0.004 ? "The floor is larger than the percentage and the interest together." : apr ? "The larger percentage sets both." : "There is no interest at this APR.");
  };
  X.dueBox = (r, B, apr, late) => {
    const z = Pay.pair(r, B, apr, late), t = Pay.type(r), words = t === "none" || t === "stmt" ? "" : "<p>" + X.words(r) + ".</p>";
    if (z.t == null) return '<div class="due blank"><span>Minimum payment due</span><b class="none">' + (t === "none" ? "No rule in this document" : t === "stmt" ? "The agreement leaves it to the statement" : "This rule needs more than a balance") + "</b>" + words + "</div>";
    const box = (k, v) => '<div class="due ' + k + (v == null ? " blank" : v >= 1000 ? " long" : "") + '" data-due="' + k + '"><span>' + X.TWO[k][0] + "</span><small>" + X.TWO[k][1] + "</small>" + (v == null ? '<b class="none">Needs an APR</b>' : "<b>" + usd2(v) + "</b>") + "</div>";
    return '<div class="pair" role="group" aria-label="Minimum payment due">' + box("t", z.t) + box("r", z.r) + '</div><p class="gapline">' + X.gap(r, B, apr, late) + '</p><p class="muted">' + X.words(r) + ".</p>";
  };

  /* ---- the clause: the values that became data are marked, numbered as in the notes beside it */
  const WORD = { one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10 };
  X.mark = (text, r) => {
    if (!r) return esc(text);
    const yes = (i) => r[i] === "yes", fees = (r[8] || "").split(" | "), late = fees.some((f) => f === "late" || f === "all_fees" || f === "unspecified") && r[9] !== "excluded", inI = r[7] === "inside_max" || r[7] === "after_max";
    const near = (a, b) => b != null && Math.abs(a - b) < 0.005, k = (n, s) => '<mark class="k k' + n + '">' + s + "<sup>" + n + "</sup></mark>";
    return esc(text).replace(/\$\s?(\d[\d,]*(?:\.\d+)?)|(\d+(?:\.\d+)?|\bone|\btwo|\bthree|\bfour|\bfive|\bten)\s?(?:%|percent\b|per cent\b)(?:\s?\(\d+(?:\.\d+)?%\))?(?: of (?:the |your )?(?:total |new |outstanding |statement |current |unpaid |adjusted )*balance)?|((?:periodic |monthly )?\b(?:interest|finance) charge(?:s|d)?\b|\binterest\b)|(late (?:payment )?(?:fee|charge)s?)|((?:any )?past[- ]due amounts?|amounts? (?:that (?:is|are) )?past due|past due)|(over[- ]?(?:the[- ])?(?:credit[- ])?limit(?: amounts?)?|(?:exceeds?|in excess of|over) your credit (?:limit|line))/gi,
      (m, d, p, i, l, pd, ol) => {
        if (d != null) { const v = +d.replace(/,/g, ""); return near(v, r[1]) || near(v, r[2]) ? k(1, m) : near(v, r[5]) ? k(3, m) : m; }
        if (p != null) { const v = WORD[p.toLowerCase()] || +p; return near(v, r[3]) || near(v, r[4]) ? k(2, m) : m; }
        if (i) return inI ? k(3, m) : m; if (l) return late ? k(4, m) : m; if (pd) return yes(10) ? k(4, m) : m; return yes(11) ? k(4, m) : m;
      });
  };
  const col = (c) => "<code>min_payment_" + c + "</code>";
  X.notes = (r) => {
    if (!r || r[0] == null) return "";
    const f = Pay.fields(r), N = [], add = (n, t, s, cols) => N.push('<li class="n' + n + '"><b>' + (n < 5 ? "<i>" + n + "</i>" : "") + t + "</b><p>" + s + '</p><p class="cols">' + cols.map(col).join(" ") + "</p></li>");
    if (r[0] === "deferred_to_statement") add(5, "No amount in the agreement", "The agreement says the statement will show it.", ["form"]);
    else if (r[0] === "pay_in_full") add(5, "Full balance", "Nothing may be carried from month to month.", ["form"]);
    else {
      add(1, "Floor", (f.floor == null ? "None read." : usd(f.floor) + ".") + (f.floor_if_delinquent != null ? " " + usd(f.floor_if_delinquent) + " when the account is past due." : ""), ["floor"].concat(f.floor_if_delinquent != null ? ["floor_if_delinquent"] : []));
      const BASE = { new_balance: "the new balance", excl_current_charges: "the balance before this month’s interest and fees", highest_balance: "the highest balance", principal: "the principal", other: "another base" };
      add(2, "Percent", f.theta == null && f.theta_lo == null ? "None read." : pct(f.theta != null ? f.theta : f.theta_lo) + (f.theta_lo != null && f.theta != null && f.theta_lo !== f.theta ? (f.theta_lo ? ", or " + pct(f.theta_lo) + " with interest" : "") : "") + (f.pct_base ? ", taken on " + (BASE[f.pct_base] || X.und(f.pct_base)) : "") + ".", ["theta"].concat(f.theta_lo != null ? ["theta_lo"] : [], ["pct_base"]));
      add(3, "Interest", (f.interest_position === "inside_max" ? "Counted before the comparison with the floor" : f.interest_position === "after_max" ? "Added after the comparison, on top of the floor" : f.interest_position === "excluded" ? "Not added to the percent" : "Not read") + (f.interest_branch_dollars ? ", with " + usd(f.interest_branch_dollars) : "") + ".", ["interest_position"].concat(f.interest_branch_dollars ? ["interest_branch_dollars"] : []));
      const fees = (f.fees_in_min || "").split(" | ").filter((z) => z && z !== "none"), FEE = { late: "late fees", returned_payment: "returned payment fees", annual: "the annual fee", overlimit: "over-limit fees", other: "other fees", all_fees: "all fees", unspecified: "fees, not named" };
      const owed = [f.past_due_added === "yes" && "past-due amounts", f.overlimit_added === "yes" && "amounts over the limit", f.plan_payments_added === "yes" && "installment plan payments"].filter(Boolean).concat(f.fees_position === "excluded" ? [] : fees.map((z) => FEE[z] || X.und(z)));
      add(4, "Added when owed", owed.length ? X.cap(X.and(owed)) + "." : "Nothing stated.", ["past_due_added", "overlimit_added", "plan_payments_added", "fees_in_min", "fees_position"]);
      const last = [HOW[f.issuer_rounding] ? "Rounded " + HOW[f.issuer_rounding] : f.issuer_rounding === "none" ? "Not rounded" : "Rounding not stated", f.cap_at_balance === "yes" ? "never more than the balance" : ""].filter(Boolean);
      add(5, "Rounding and cap", last.join("; ") + ".", ["issuer_rounding", "rounding_stage", "cap_at_balance"]);
    }
    if (f.formula_text) N.push('<li class="n5"><b>The rule as written by the reader</b><p><code class="formula">' + esc(f.formula_text).replace(/([,+(])/g, "$1<wbr>") + '</code></p><p class="cols">' + col("formula_text") + "</p></li>");
    return '<ul class="notes" aria-label="What was read from the clause">' + N.join("") + "</ul>";
  };
  X.page = (loc) => { const m = /D(\d+)[ _]p(\d+)/.exec(loc || ""); return m ? { doc: +m[1], page: +m[2] } : null; };
  X.pages = (quotes, files) => {
    const by = {}; quotes.forEach((e) => { const p = X.page(e[0]); if (p) (by[p.doc] = by[p.doc] || new Set()).add(p.page); });
    const many = files && files.length > 1, l = Object.keys(by).map((d) => (by[d].size > 1 ? "pages " : "page ") + X.and([...by[d]].sort((a, b) => a - b)) + (many ? " of document " + d : ""));
    return X.and(l);
  };
  X.quotes = (list, r) => list.map((e) => "<p>" + X.mark(e[1], r) + "</p>").join("");
  const MARK = { judge: "two readings of this agreement disagreed on the rule, and a second model read it again and chose", bread: "this bank sets a minimum for each credit plan; the fields hold the rule for a regular purchase balance" };
  X.marker = (m) => (m ? "Corrected after the first reading" + (MARK[m] ? ": " + MARK[m] : m === "judge+bread" ? ": " + MARK.judge + "; " + MARK.bread : m === "corrected" ? "" : " (" + esc(m) + ")") + "." : "");
  X.METHOD = { learned_text: "the same sheet was filed with that agreement under one CFPB id in another quarter", title: "both were filed under the same title", title_network: "both titles name only the same card network",
    bank_one_rule: "every rule the bank filed that quarter is the same", single_agreement: "it was the only agreement the bank filed that quarter", near_title: "the same title carried the same rule in the quarters before and after",
    near_product: "the same card carried the same rule in the quarters before and after", near_bank: "the bank’s rule was the same in the quarters before and after" };

  /* ---- find a card or a bank: a combobox */
  X.search = (q, n) => {
    const w = X.fold(q).split(/\s+/).filter(Boolean); if (!w.length) return [];
    const hit = (h) => w.every((t) => (" " + h).includes(" " + t) || (t.length > 3 && h.includes(t))), out = [];
    X.banks.forEach((b) => { if (b.cards == null) b.cards = 0; });
    X.banks.forEach((b) => { if (hit(X.fold(b.name))) out.push([b.major ? 0 : 3, -1, { bank: b }]); });
    const nb = out.sort((a, b) => a[0] - b[0]).slice(0, 2), cs = [];
    X.cards.concat(X.past || []).forEach((c) => { if (hit(c.hay)) cs.push([(c.on ? 0 : 8) + (c.major ? 0 : 2) + (X.fold(c.name).startsWith(w[0]) ? 0 : 1), -c.nq, { card: c }]); });
    cs.sort((a, b) => a[0] - b[0] || a[1] - b[1]); return nb.concat(cs.slice(0, (n || 8) - nb.length)).map((z) => z[2]);
  };
  X.combo = (input, list, get, go) => {              /* get(text) gives [{html, …}], go(item) acts on the choice */
    let items = [], at = -1;
    input.setAttribute("role", "combobox"); input.setAttribute("aria-autocomplete", "list"); input.setAttribute("aria-controls", list.id); input.setAttribute("aria-expanded", "false"); list.setAttribute("role", "listbox"); list.hidden = true;
    const shut = () => { list.hidden = true; at = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
    const draw = () => {
      list.innerHTML = items.map((z, i) => '<li role="option" id="' + list.id + i + '" aria-selected="' + (i === at) + '"' + (z.none ? ' class="none"' : ' data-i="' + i + '"') + ">" + z.html + "</li>").join("");
      list.hidden = !items.length; input.setAttribute("aria-expanded", String(!list.hidden)); const on = at >= 0 && $("#" + list.id + at); if (on) { input.setAttribute("aria-activedescendant", list.id + at); on.scrollIntoView({ block: "nearest" }); } else input.removeAttribute("aria-activedescendant");
    };
    const fill = () => { items = get(input.value); at = -1; draw(); };
    const pick = (z) => { shut(); go(z); };
    input.addEventListener("input", fill); input.addEventListener("focus", fill); input.addEventListener("blur", () => setTimeout(shut, 130));
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (list.hidden) fill(); const n = items.filter((z) => !z.none).length; if (!n) return; at = at < 0 ? (e.key === "ArrowDown" ? 0 : n - 1) : (at + (e.key === "ArrowDown" ? 1 : -1) + n) % n; draw(); }
      else if (e.key === "Enter") { e.preventDefault(); const z = items[at]; if (z && !z.none) pick(z); else pick({ text: input.value }); }
      else if (e.key === "Escape") { if (!list.hidden) { e.stopPropagation(); shut(); } }
    });
    list.addEventListener("mousedown", (e) => { const l = e.target.closest("[data-i]"); if (l) { e.preventDefault(); pick(items[+l.dataset.i]); } });
    return { fill, shut };
  };
  X.finderItems = (t) => {
    if (!t.trim()) return [];
    const h = X.search(t, 9).map((z) => (z.bank ? { href: "#/b/" + z.bank.id, html: "<b>" + esc(z.bank.name) + "</b><span>Bank" + (z.bank.major ? ", one of the major issuers" : "") + "</span>" } : { href: "#/p/" + z.card.id, html: "<b>" + esc(z.card.name) + "</b><span>" + esc(z.card.bank) + (z.card.on ? "" : ", last filed " + X.q(z.card.last)) + "</span>" }));
    return h.length ? h.concat({ href: "#/cards?q=" + encodeURIComponent(t.trim()), html: "<b>List every match</b><span>" + esc(t.trim()) + "</span>" }) : [{ none: 1, html: "No card or bank matches. Try a shorter word." }];
  };

  /* ---- address, balance, theme, files to save */
  X.parse = () => { const h = location.hash.replace(/^#\/?/, ""), i = h.indexOf("?"); return { path: i < 0 ? h : h.slice(0, i), p: new URLSearchParams(i < 0 ? "" : h.slice(i + 1)) }; };
  X.address = (path, o) => { const p = new URLSearchParams(); Object.keys(o || {}).forEach((k) => { if (o[k] != null && o[k] !== "") p.set(k, o[k]); }); const s = p.toString().replace(/%3A/g, ":").replace(/%2C/g, ",").replace(/%24/g, "$"); return "#/" + path + (s ? "?" + s : ""); };
  X.setAddress = (path, o) => { const u = X.address(path, o); if (u !== location.hash) history.replaceState(history.state, "", u); return u; };
  X.keep = (o) => history.replaceState(Object.assign({}, history.state, o), "");     /* what "back" needs to land in the same place */
  const mem = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { return null; } };
  X.balance = +mem("cadb-b") || 2000; X.setBalance = (v) => { if (v > 0) { X.balance = v; mem("cadb-b", v); } };
  X.copy = (btn, hash) => {
    const url = location.href.split("#")[0] + hash, was = btn.textContent, done = () => { btn.textContent = "Link copied"; setTimeout(() => { btn.textContent = was; }, 1600); };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, () => window.prompt("Link to this page", url)); else window.prompt("Link to this page", url);
  };
  const save = (text, name, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
  X.csv = (rows, name) => save("\ufeff" + rows.map((r) => r.map((v) => { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(",")).join("\r\n"), name, "text/csv");
  X.json = (o, name) => save(JSON.stringify(o, null, 2), name, "application/json");
  X.stamp = C.built.slice(0, 10);

  /* ---- charts */
  X.svg = (tag, at, parent, text) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in at) if (at[k] != null) e.setAttribute(k, at[k]); if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };
  const tip = document.createElement("div"); tip.id = "tip"; tip.hidden = true; document.body.appendChild(tip);
  X.say = (e, h) => {
    if (!h) { tip.hidden = true; return; } tip.innerHTML = h; tip.hidden = false;
    let x = e.clientX, y = e.clientY; if (x == null || (!x && !y)) { const r = e.target.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top; }
    const w = tip.offsetWidth, t = y - tip.offsetHeight - 16; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + "px"; tip.style.top = (t < 6 ? y + 22 : t) + "px";
  };
  const steps = (top, n) => { let s = Math.pow(10, Math.floor(Math.log10(top / n))); const e = top / n / s; s *= e > 5 ? 10 : e > 2.5 ? 5 : e > 2 ? 2.5 : e > 1 ? 2 : 1; return s; };
  const COL = ["var(--s1)", "var(--s2)", "var(--s3)"];
  function frame(host, o) {
    const f = document.createElement("figure"); f.className = "fig"; host.appendChild(f);
    f.innerHTML = (o.title ? "<figcaption><h3>" + esc(o.title) + "</h3>" + (o.sub ? "<p>" + esc(o.sub) + "</p>" : "") + "</figcaption>" : "") + ((o.series || []).length > 1 && !o.nokey ? '<ul class="key">' + o.series.map((s, i) => '<li style="--c:' + (s.color || COL[i]) + '"' + (s.dash ? ' class="dash"' : "") + ">" + esc(s.name) + "</li>").join("") + "</ul>" : "") + '<div class="plot"></div>';
    return f;
  }
  function table(f, o) {                               /* the numbers behind a chart, to read or to save */
    const d = document.createElement("details"); d.className = "nums"; d.innerHTML = "<summary>Numbers</summary>"; f.appendChild(d);
    d.addEventListener("toggle", () => {
      if (d.children.length > 1) return; const fm = o.fmt || n0, head = ["Quarter"], cols = [];
      o.series.forEach((s) => { head.push(s.name); cols.push(s.values); if (s.lo) { head.push("25th percentile", "75th percentile"); cols.push(s.lo, s.hi); } });
      const rows = Q.map((q, i) => i).filter((i) => cols.some((c) => c[i] != null)), w = document.createElement("div"); w.className = "scroll short"; w.tabIndex = 0; w.setAttribute("role", "region"); w.setAttribute("aria-label", o.title || "Numbers");
      w.innerHTML = '<table class="tab"><thead><tr>' + head.map((h, i) => '<th scope="col"' + (i ? ' class="r"' : "") + ">" + esc(h) + "</th>").join("") + "</tr></thead><tbody>" + rows.map((i) => "<tr><td>" + X.q(i) + (X.partial[i] ? " (partial)" : "") + "</td>" + cols.map((c) => '<td class="r">' + (c[i] == null ? "–" : fm(c[i])) + "</td>").join("") + "</tr>").join("") + "</tbody></table>";
      const b = document.createElement("button"); b.className = "text"; b.textContent = "Download (CSV)"; b.onclick = () => X.csv([head].concat(rows.map((i) => [Q[i]].concat(cols.map((c) => c[i])))), (o.file || "cadb_series") + ".csv"); d.append(w, b);
    });
  }
  /* lines by quarter: {title, sub, series: [{name, values, lo, hi, n, color, dash, quiet}], fmt, tick, max, h, step, file} */
  X.lines = (host, o) => {
    const f = frame(host, o), box = $(".plot", f), fm = o.fmt || n0, tick = o.tick || fm, W = Math.max(260, box.clientWidth), H = o.h || 220, ser = o.series.filter((s) => s.values && s.values.some((v) => v != null));
    if (!ser.length) { box.innerHTML = '<p class="muted">No numbers for this choice.</p>'; return f; }
    const skip = (i) => !o.keepPartial && X.partial[i]; let top = o.max || 0; ser.forEach((s) => [s.values, s.lo, s.hi].forEach((v) => (v || []).forEach((z, i) => { if (z != null && !skip(i)) top = Math.max(top, z); }))); if (!top) top = 1;
    const st = steps(top, H < 180 ? 2 : 4), ytop = Math.max(top * 1.03, Math.ceil(top / st - 0.35) * st), tw = Math.max(...[0, Math.floor(ytop / st) * st].map((v) => String(tick(v)).length)) * 8.4 + 12, m = { l: tw, r: 10, t: 14, b: 26 };
    const x = (i) => m.l + (X.cal(i) + 0.5) / X.NCAL * (W - m.l - m.r), xc = (k) => m.l + k / X.NCAL * (W - m.l - m.r), y = (v) => m.t + (1 - v / ytop) * (H - m.t - m.b);
    const s = X.svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": (o.title || "") + ". " + ser.map((z) => { const e = z.values.reduce((l, v, i) => (v == null ? l : i), 0), a = z.values.findIndex((v) => v != null); return z.name + ": " + fm(z.values[a]) + " in " + X.q(a) + ", " + fm(z.values[e]) + " in " + X.q(e); }).join(". ") }, box);
    for (let g = 0; g <= ytop + 1e-9; g += st) { X.svg("line", { x1: m.l, x2: W - m.r, y1: y(g), y2: y(g), class: "gl" }, s); X.svg("text", { x: m.l - 8, y: y(g) + 5, "text-anchor": "end", class: "ax" }, s, tick(+g.toFixed(6))); }
    if (X.missing.length) X.svg("rect", { x: xc(X.missing[0]), y: m.t, width: xc(X.missing[X.missing.length - 1] + 1) - xc(X.missing[0]), height: H - m.t - m.b, class: "gap" }, s);
    const y0 = X.year(0) + 1, y1 = X.year(LAST), ev = (W - m.l) / (y1 - y0) < 24 ? 6 : (W - m.l) / (y1 - y0) < 44 ? 4 : 2; for (let z = y0; z <= y1; z += ev) { const px = xc(z * 4 - CAL0); if (px < W - 18) X.svg("text", { x: px, y: H - 6, class: "ax", "text-anchor": px < m.l + 14 ? "start" : "middle" }, s, z); }
    const runs = (v) => { const out = []; let cur = []; for (let i = 0; i <= LAST; i++) { const gap = i && X.cal(i) - X.cal(i - 1) > 1; if (gap && cur.length) { out.push(cur); cur = []; } if (v[i] == null || skip(i)) { if (v[i] == null && cur.length) { out.push(cur); cur = []; } } else cur.push(i); } if (cur.length) out.push(cur); return out; };
    ser.forEach((z) => { if (z.lo && z.hi) runs(z.lo).forEach((r) => X.svg("path", { d: "M" + r.map((i) => x(i) + " " + y(z.hi[i])).join("L") + "L" + r.slice().reverse().map((i) => x(i) + " " + y(z.lo[i])).join("L") + "Z", style: "fill:" + (z.color || COL[o.series.indexOf(z)]), class: "band" }, s)); });
    ser.forEach((z) => runs(z.values).forEach((r) => {
      let d = ""; r.forEach((i, j) => { d += !j ? "M" + x(i) + " " + y(z.values[i]) : o.step ? "H" + x(i) + "V" + y(z.values[i]) : "L" + x(i) + " " + y(z.values[i]); }); if (r.length === 1) d += "h.01";
      X.svg("path", { d, class: "ln" + (z.quiet ? " quiet" : "") + (z.dash ? " dash" : ""), style: "stroke:" + (z.color || COL[o.series.indexOf(z)]) }, s);
    }));
    const pts = Q.map((q, i) => i).filter((i) => !skip(i) && ser.some((z) => !z.quiet && z.values[i] != null)), cross = X.svg("line", { y1: m.t, y2: H - m.b, class: "cross", visibility: "hidden" }, s), dots = ser.filter((z) => !z.quiet).map((z) => X.svg("circle", { r: 4.5, class: "dot", style: "fill:" + (z.color || COL[o.series.indexOf(z)]), visibility: "hidden" }, s));
    let at = pts.length - 1; const loud = ser.filter((z) => !z.quiet);
    const show = (e, k) => { at = Math.max(0, Math.min(pts.length - 1, k)); const i = pts[at]; cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible"); loud.forEach((z, j) => { const v = z.values[i]; dots[j].setAttribute("visibility", v == null ? "hidden" : "visible"); if (v != null) { dots[j].setAttribute("cx", x(i)); dots[j].setAttribute("cy", y(v)); } });
      const r = box.getBoundingClientRect(), ys = loud.map((z) => z.values[i]).filter((v) => v != null).map(y); X.say({ clientX: r.left + x(i) / W * r.width, clientY: r.top + Math.min(...ys) / H * r.height, target: box }, "<b>" + X.q(i) + "</b>" + loud.map((z) => '<span class="kr" style="--c:' + (z.color || COL[o.series.indexOf(z)]) + '"><i></i>' + (z.values[i] == null ? "–" : fm(z.values[i])) + (loud.length > 1 ? " " + esc(z.name.toLowerCase().replace(/^prime/, "Prime")) : "") + (z.lo && z.lo[i] != null ? " (middle half " + fm(z.lo[i]) + " to " + fm(z.hi[i]) + ")" : "") + (z.n && z.n[i] != null ? ", " + n0(z.n[i]) + " " + (o.unit || "cards") : "") + "</span>").join("")); };
    const hide = () => { cross.setAttribute("visibility", "hidden"); dots.forEach((d) => d.setAttribute("visibility", "hidden")); X.say(); };
    s.addEventListener("pointermove", (e) => { const r = box.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W; let b = 0; pts.forEach((i, k) => { if (Math.abs(x(i) - px) < Math.abs(x(pts[b]) - px)) b = k; }); show(e, b); }); s.addEventListener("pointerleave", hide);
    box.tabIndex = 0; box.setAttribute("role", "group"); box.setAttribute("aria-label", (o.title || "Chart") + ". Left and right arrows read each quarter."); box.addEventListener("focus", (e) => { if (box.matches(":focus-visible")) show(e, at); }); box.addEventListener("blur", hide);
    box.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); show(e, at + (e.key === "ArrowRight" ? 1 : -1)); live(tip.textContent); } });
    table(f, Object.assign({}, o, { series: ser.filter((z) => !z.quiet) })); return f;
  };
  /* columns by quarter: {title, sub, values, unit, fmt, h, file} */
  X.columns = (host, o) => {
    const f = frame(host, o), box = $(".plot", f), fm = o.fmt || n0, W = Math.max(260, box.clientWidth), H = o.h || 180, top = Math.max(1, ...o.values.filter((v) => v != null)), st = Math.max(o.fmt ? 0 : 1, steps(top, 3)), tw = String(fm(Math.floor(top / st) * st)).length * 8.4 + 12, m = { l: tw, r: 4, t: 12, b: 26 }, bw = (W - m.l - m.r) / X.NCAL, y = (v) => m.t + (1 - v / (top * 1.04)) * (H - m.t - m.b);
    const s = X.svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": (o.title || "") + ", by quarter. The highest is " + fm(top) }, box);
    for (let g = 0; g <= top * 1.03; g += st) { X.svg("line", { x1: m.l, x2: W, y1: y(g), y2: y(g), class: "gl" }, s); X.svg("text", { x: m.l - 8, y: y(g) + 5, "text-anchor": "end", class: "ax" }, s, fm(g)); }
    if (X.missing.length) X.svg("rect", { x: m.l + X.missing[0] * bw, y: m.t, width: X.missing.length * bw, height: H - m.t - m.b, class: "gap" }, s);
    const ev = W < 420 ? 4 : 2; for (let z = X.year(0) + 1; z <= X.year(LAST); z += ev) { const px = m.l + (z * 4 - CAL0) * bw; if (W - px > 36) X.svg("text", { x: px, y: H - 6, class: "ax" }, s, z); }
    o.values.forEach((v, i) => { if (v == null) return; const px = m.l + X.cal(i) * bw, hot = X.svg("rect", { x: px, y: 0, width: bw, height: H, class: "hot" }, s), b = X.svg("rect", { x: px + 0.75, y: y(v), width: Math.max(1, bw - 1.5), height: Math.max(0, y(0) - y(v)), class: "bar still" }, s);
      [hot, b].forEach((z) => { z.addEventListener("pointermove", (e) => X.say(e, "<b>" + fm(v) + "</b>" + (o.unit ? o.unit + ", " : "") + X.q(i) + (X.partial[i] ? " (partial: " + X.partial[i] + ")" : ""))); z.addEventListener("pointerleave", () => X.say()); }); });
    table(f, { title: o.title, file: o.file, fmt: fm, series: [{ name: o.unit ? X.cap(o.unit) : "Value", values: o.values }] }); return f;
  };
  /* how many cards ask how much: one bar per step of dollars */
  X.hist = (host, vals, o) => {
    host.innerHTML = ""; const W = Math.max(270, host.clientWidth), H = o.h || 220, s0 = vals.slice().sort((a, b) => a - b); if (!s0.length) { host.innerHTML = '<p class="muted">No amounts to show.</p>'; return; }
    const cap = o.cap || s0[Math.floor(s0.length * 0.985)] || 1, step = [1, 2, 2.5, 5, 10, 20, 25, 50, 100, 250, 500, 1000, 2500].filter((s) => cap / s <= (W < 500 ? 26 : 34))[0] || 5000, n = Math.floor(cap / step + 1e-9) + 1, bins = Array(n + 1).fill(0), idx = (v) => Math.min(n, Math.floor(v / step + 1e-6));
    vals.forEach((v) => { bins[idx(v)]++; }); if (!bins[n]) bins.pop();
    const m = { l: 2, r: 2, t: o.lab ? 34 : 6, b: 26 }, bw = (W - m.l - m.r) / bins.length, mx = Math.max(...bins), y = (c) => (c ? Math.max(3, c / mx * (H - m.t - m.b)) : 0), s = X.svg("svg", { viewBox: "0 0 " + W + " " + H, role: o.pick ? "group" : "img", "aria-label": "How many cards ask for each amount" }, host);
    X.svg("line", { x1: 0, x2: W, y1: H - m.b, y2: H - m.b, class: "gl" }, s); const me = o.me == null ? -1 : idx(o.me), every = Math.ceil(56 / bw);
    bins.forEach((c, i) => {
      const x = m.l + i * bw, last = i === n, lo = i * step, hi = lo + step, h = y(c), out = o.range && (hi - 0.01 < o.range[0] || lo > o.range[1]), label = X.plural(c, "card") + ", " + (last ? usd(lo) + " or more" : usd(lo) + " to " + usd2(hi - 0.01));
      const hot = X.svg("rect", { x, y: 0, width: bw, height: H, class: "hot" }, s), b = X.svg("rect", { x: x + 1, y: H - m.b - h, width: Math.max(1, bw - 2), height: h, class: "bar" + (o.pick ? "" : " still") + (i === me ? " me" : "") + (out ? " out" : "") }, s), t = (e) => X.say(e, "<b>" + X.plural(c, "card") + "</b>" + (last ? usd(lo) + " or more" : usd(lo) + " to " + usd2(hi - 0.01)));
      [hot, b].forEach((z) => { z.addEventListener("pointermove", t); z.addEventListener("pointerleave", () => X.say()); if (o.pick) z.addEventListener("click", () => { X.say(); o.pick(lo, last ? null : +(hi - 0.01).toFixed(2)); }); });
      if (o.pick && c) { b.setAttribute("tabindex", "0"); b.setAttribute("role", "button"); b.setAttribute("aria-label", label); b.addEventListener("focus", t); b.addEventListener("blur", () => X.say()); b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); X.say(); o.pick(lo, last ? null : +(hi - 0.01).toFixed(2)); } }); }
      if (i % every === 0 && (i < bins.length - every * 0.7 || last)) X.svg("text", { x, y: H - 6, class: "ax", "text-anchor": i ? "middle" : "start" }, s, usd(lo));
    });
    if (o.lab && me >= 0) { const cx = m.l + (me + 0.5) * bw, right = cx > W * 0.55, hh = H - m.b - y(bins[me]); X.svg("line", { x1: cx, x2: cx, y1: 26, y2: hh - 3, class: "cross" }, s); X.svg("text", { x: right ? cx + 4 : cx - 4, y: 18, class: "lab", "text-anchor": right ? "end" : "start" }, s, o.lab); }
  };
  const lv = document.createElement("div"); lv.className = "sr"; lv.setAttribute("aria-live", "polite"); document.body.appendChild(lv);
  const live = (X.live = (t) => { lv.textContent = t; });

  /* ---- bits of page */
  X.sheet = (h) => '<div class="sheet">' + h + "</div>";
  X.back = (href, text) => '<p class="back"><a href="' + href + '">‹ ' + text + "</a></p>";
  X.stats = (l) => '<dl class="stats">' + l.map((z) => "<div><dt>" + z[0] + "</dt><dd>" + z[1] + "</dd></div>").join("") + "</dl>";
  X.box = (label, inner, cls) => '<label class="box' + (cls ? " " + cls : "") + '"><span>' + label + "</span><div>" + inner + "</div></label>";
  X.input = (id, v, more) => '<input id="' + id + '" type="number" min="0" inputmode="decimal" value="' + (v == null ? "" : v) + '" ' + (more || "") + ">";
  X.select = (id, opts, v) => '<select id="' + id + '">' + opts.map((o) => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v || "") ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("") + "</select>";
  X.vals = (l, f) => (l.length ? '<ul class="vals">' + l.map((v) => "<li>" + f(v[0]) + "<small>" + n0(v[1]) + "</small></li>").join("") + "</ul>" : "–");
  X.wait = (el, fn) => { const io = new IntersectionObserver((e) => { if (e.some((z) => z.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin: "500px" }); io.observe(el); };
  X.theme = (btn) => {
    const root = document.documentElement, sync = () => { const d = root.dataset.theme === "dark"; btn.textContent = d ? "Light" : "Dark"; btn.setAttribute("aria-label", "Switch to " + (d ? "light" : "dark") + " mode"); };
    btn.addEventListener("click", () => { root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark"; try { localStorage.setItem("cadb-theme", root.dataset.theme); } catch (e) { /* private window */ } sync(); }); sync();
  };
  X.route = {};                                        /* route name -> function(main, rest of path, params, saved state) */
})();
