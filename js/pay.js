/* The minimum payment, worked out from the stored fields. Every amount on this site comes from here.
   minPayment() is a line-by-line port of min_payment_from_fields in pipeline/extraction/schema.py.
   A rule is an array in the order of FIELDS. Test: design/2026-12-24/test_pay.py. */
(function (root) {
  "use strict";
  const FIELDS = ["form", "floor", "floor_if_delinquent", "theta", "theta_lo", "interest_branch_dollars", "pct_base", "interest_position",
    "fees_in_min", "fees_position", "past_due_added", "overlimit_added", "plan_payments_added", "cap_at_balance", "issuer_rounding", "rounding_stage", "formula_text"];
  const fields = (r) => { const o = {}; FIELDS.forEach((k, i) => { o[k] = r[i] == null ? null : r[i]; }); return o; };
  const listed = (s) => (s ? s.split(" | ") : []);

  function round(x, how) {
    if (how === "up") return Math.ceil(+x.toFixed(6));
    if (how === "down") return Math.floor(+x.toFixed(6));
    if (how === "nearest") return Math.floor(x + 0.5);
    return x;
  }

  /* B balance, I the month's interest, late a late fee, other other fees; no past due, over-limit or plan payments */
  function minPayment(mp, B, I, late, other) {
    late = late || 0; other = other || 0;
    const theta = (mp.theta || 0) / 100, c = mp.interest_branch_dollars || 0;
    const lo = mp.theta_lo == null ? (c > 0 ? 0 : theta) : mp.theta_lo / 100;       // one stated rate also pays the interest branch
    const floor = mp.floor || 0, fees = listed(mp.fees_in_min), has = (k) => fees.indexOf(k) >= 0;
    let F = 0;
    if (has("late") || has("all_fees") || has("unspecified")) F += late;
    if (has("all_fees")) F += other;
    const Bp = mp.pct_base === "excl_current_charges" ? B - I - (late + other) : B;
    const how = mp.issuer_rounding, stage = mp.rounding_stage, Rp = (x) => (stage === "pct_term" ? round(x, how) : x);
    const ip = mp.interest_position, fp = mp.fees_position;
    const inside = (ip === "inside_max" ? I : 0) + (fp === "inside_max" ? F : 0);
    const after = (ip === "after_max" ? I : 0) + (fp === "after_max" ? F : 0);
    const a = Rp(theta * Bp), b0 = Rp(lo * Bp), b = b0 + c + inside, raw = Math.max(floor, a, b);
    const core = stage === "core" ? round(raw, how) : raw, tot0 = core + after;
    const tot = (stage === "total" || stage == null || stage === "not_stated") && (how === "up" || how === "down" || how === "nearest") ? round(tot0, how) : tot0;
    const due = mp.cap_at_balance === "yes" ? Math.min(B, tot) : tot;
    return { due, floor, a, b0, b, c, inside, after, Bp, F, raw, core, tot0, tot, lo, theta, two: mp.theta_lo != null || c > 0,
             I: ip === "inside_max" || ip === "after_max" ? I : 0 };
  }

  /* do the fields give a payment for every balance? */
  const canPay = (r) => !!r && (r[0] === "pay_in_full" || (r[0] === "formula" && (r[3] != null || r[4] != null || r[5] != null)));
  const needsApr = (r) => r[0] === "formula" && (r[7] === "inside_max" || r[7] === "after_max" || r[6] === "excl_current_charges");
  /* the payment on balance B at an APR; null when it cannot be worked out */
  function due(r, B, apr, late) {
    if (!canPay(r) || B == null) return null;
    if (r[0] === "pay_in_full") return B;
    if (apr == null && needsApr(r)) return null;
    return minPayment(fields(r), B, B * (apr || 0) / 1200, late || 0, 0).due;
  }
  const parts = (r, B, apr, late) => (r && r[0] === "formula" && canPay(r) ? minPayment(fields(r), B, B * (apr || 0) / 1200, late || 0, 0) : null);

  /* The two minimums the paper compares, on one balance. A transactor paid the last statement in full, so there is no interest and no fee:
     the minimum is the percentage or the floor. A revolver is charged the month's interest, and any late fee. gap = revolver less transactor. */
  const transactor = (r, B) => due(r, B, 0, 0);
  function pair(r, B, apr, late) {
    const t = transactor(r, B), v = due(r, B, apr, late);
    return { t, r: v, gap: t == null || v == null ? null : Math.round((v - t) * 100) / 100 };
  }
  /* the highest balance, in steps of $10, up to which the two are the same; null when they do not part by `max` */
  function split(r, apr, max) {
    for (let B = 10; B <= max; B += 10) { const g = pair(r, B, apr, 0).gap; if (g == null) return null; if (Math.abs(g) > 0.005) return B - 10; }
    return null;
  }

  /* paying only the minimum: no new purchases, no fees, interest is the balance times the APR over 12 */
  function payoff(r, B, apr) {
    if (!canPay(r) || (apr == null && needsApr(r))) return null;
    const mp = fields(r), i = (apr || 0) / 1200;
    let I = B * i, S = B, paid = 0;
    for (let m = 1; m <= 1200; m++) {
      const d = Math.min(S, r[0] === "pay_in_full" ? S : minPayment(mp, S, I, 0, 0).due), rest = S - d;
      paid += d;
      if (rest <= 0.005) return { months: m, paid };
      if (rest > B * 3) break;
      I = rest * i; S = rest + I;
    }
    return { months: null, paid: null };
  }
  function fixed(B, apr, n) { const i = apr / 1200, p = i ? B * i / (1 - Math.pow(1 + i, -n)) : B / n; return { pay: p, paid: p * n }; }

  /* the kind of rule; the same tests as rule_type in pipeline/build_site_v2.py */
  function type(r) {
    if (!r || r[0] == null) return "none";
    if (r[0] === "pay_in_full") return "full";
    if (r[0] === "deferred_to_statement") return "stmt";
    if (r[0] !== "formula" || !canPay(r) || r[7] == null) return "other";
    const th = r[3] || 0, lo = r[4], c = r[5] || 0, top = Math.max(th, lo || 0);
    if (r[7] === "inside_max" || r[7] === "after_max") {
      if (th > 0 && (c > 0 || (lo != null && lo < th - 1e-9))) return "two";
      return top === 0 ? "other" : Math.abs(top - 1) < 1e-9 ? "p1i" : "pxi";
    }
    return top === 0 ? "other" : top < 2.5 ? "plo" : top <= 3.5 ? "pmid" : "phi";
  }
  const api = { FIELDS, fields, minPayment, canPay, needsApr, due, transactor, pair, split, parts, payoff, fixed, type };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Pay = api;
})(typeof window !== "undefined" ? window : this);
