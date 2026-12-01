// Bind. People make bonds, keep or break them, and contest them when they cannot all be met.
// Use makes a holding; a taking makes a debt; a debt falls due; two people wed.

import { designationAt } from '../regions.ts';
import { BY_HARM, St, Kn, NEEDS, NK, NN, P, TOIL } from '../tables.ts';
import { askAhead, cover, drive } from '../value.ts';
import { around, bond, leaves, living, sheltered, setTie, dist, head, holdsByCell, kinOf, might, muster, rec, served as remember, struggle, tie, top, warm, tap } from '../util.ts';
import { hitStatute, obeys, staffed, measureOf, rateOf, statute, dialAt } from '../court/court.ts';
import type { Body, Bond, Person, State } from '../types.ts';

/** The needs a kind serves, for saying why someone's cover fell. */
const served = (kind: number): number[] => NEEDS.map((_, n) => n).filter(n => Kn[kind]!.serves[n]! > 0);

/** Whether a body can part with q of a kind and still hold a few weeks of everything it serves. */
function canSpare(s: State, b: Body, kind: number, q: number): boolean {
  if (b.store[kind]! < q) return false;
  const after = b.store.slice();
  after[kind] = after[kind]! - q;
  const c = cover(after, askAhead(s, b));
  for (let n = 0; n < NN; n++) if (Kn[kind]!.serves[n]! > 0 && c[n]! < P.short) return false;
  return true;
}

export function bind(s: State): void {
  const kin = kinOf(s);
  const boonDays = new Map<number, number>();

  // Tenants owe their lord days of work when he needs hands. A lord reaching for more demands more than is owed, unless
  // the court has held him to it. What is taken beyond what is owed is remembered.
  for (const T of s.bodies) if (T.alive) { T.overworked *= 0.98; T.fieldDays = 0; }
  for (const bd of s.bonds) {
    if (bd.about !== 'bond' || bd.way !== 'manor' || bd.boon <= 0 || bd.easedTo > s.t) continue;
    const T = s.bodies[bd.a], L = s.bodies[bd.b];
    if (!T || !L || !T.alive || !L.alive || (!L.pressed && s.court?.policy.mode !== 'cockpit')) continue;
    const stayed = staffed(s.court, 'stay');
    const asked = bd.capped || stayed ? bd.boon : bd.boon * (1 + 2 * drive(s, L));
    // A tenant in want is not called to the lord's fields: the lord takes its spare days, not the ones it lives by.
    const tc = cover(T.store, askAhead(s, T));
    if (s.court?.policy.mode !== 'cockpit' && BY_HARM.some(n => NEEDS[n]!.harm >= 0.5 && tc[n]! < P.short)) continue;
    const cap = s.court?.policy.mode === 'cockpit' ? (dialAt(s, 'boonCap', T.home) >= 6 ? Infinity : dialAt(s, 'boonCap', T.home)) : P.boonMax;
    const drawn = boonDays.get(T.id) ?? 0;
    const available = Math.min(asked, 0.5 * muster(s, T));
    const d = Math.min(available, Math.max(0, cap - drawn));
    if (cap < P.boonMax) {
      const kept = Math.min(available - d, P.boonMax - cap - (T.fieldDays ?? 0));
      T.fieldDays = (T.fieldDays ?? 0) + Math.max(0,kept);
    }
    if (d <= 0) continue;
    boonDays.set(T.id, drawn + d);
    tap('boon', T.id, L.id, -1, d);
    T.spent += d; L.spent -= d;
    if (d > bd.boon) T.overworked += d - bd.boon;
  }

  // A house near starving, with little scruple, may claim a spoken debt that was never made, from one it has lately dealt with.
  // The one it names denies it, truly. Nothing but the ledger can tell this from a real debt denied.
  if (s.t % 4 === 0) for (const b of s.bodies) {
    if (!b.alive || b.parts.length || !b.members.length) continue;
    const h = head(s, b);
    if (!h || h.scruple >= 0.3) continue;
    const ahead = askAhead(s, b), cov = cover(b.store, ahead), first = BY_HARM[0]!;
    if (cov[first]! >= P.dire) continue;
    const mark = b.recent.map(([sg]) => sg).filter(sg => sg.startsWith('house:')).map(sg => s.bodies[Number(sg.slice(6))]).find(x => x && x.alive && !x.parts.length && x.id !== b.id);
    if (!mark || s.bonds.some(x => x.about === 'act' && x.a === mark.id && x.b === b.id && x.fabricated)) continue;
    let k = -1;
    for (let j = 0; j < NK; j++) if (!Kn[j]!.fixed && Kn[j]!.serves[first]! > 0 && (k < 0 || Kn[j]!.keep < Kn[k]!.keep)) k = j;
    if (k < 0) continue;
    const e = rec(s, 'claim', { a: b.id, b: mark.id, kind: k });
    bond(s, { about: 'act', a: mark.id, b: b.id, kind: k, q: 3 * ahead[first]!, due: s.t, basis: 'word', proof: 'spoken', broken: true, denied: true, fabricated: true, rec: e.id });
    warm(s, mark.id, b.id, -0.4);
  }

  // Use makes and strengthens a holding, unless others already hold the ground.
  const holds = holdsByCell(s);
  for (const u of s.uses) {
    const over = holds.get(u.cell) ?? [];
    let h = over.find(x => x.a === u.body);
    const user = s.bodies[u.body]!;
    if (!h && u.cell !== user.home && obeys(s,user,u.cell)) {
      const ground = s.cells[u.cell]!;
      const common = St.find((r,k) => r.stint && ground.stock[k]! > 0 && statute(s,r.stint,u.cell) === 'stinted');
      if (common?.stint) { hitStatute(s,common.stint); continue; }
    }
    if (!h) {
      let sum = 0;
      for (const x of over) sum += x.strength;
      if (sum >= P.held) continue;
      h = bond(s, { about: 'land', a: u.body, cell: u.cell, basis: 'use', strength: 0 });
      if (over.length) over.push(h); else holds.set(u.cell, [h]);
    }
    const was = h.strength;
    h.strength = Math.min(4, h.strength + P.claim * u.days);
    h.used = s.t;
    if (was < P.held && h.strength >= P.held) h.rec = rec(s, 'bind', { a: u.body, cell: u.cell }).id;
  }
  s.uses = [];

  // A taking leaves the taker owing what was taken.
  for (const w of s.wrongs) {
    if (w.q <= 0 || w.by === w.to) continue;
    const old = s.bonds.find(b => b.about === 'act' && b.basis === 'wrong' && b.a === w.by && b.b === w.to && b.kind === w.kind);
    if (old) { old.q += w.q; old.strength = 1; } else bond(s, { about: 'act', a: w.by, b: w.to, kind: w.kind, q: w.q, due: s.t, basis: 'wrong', rec: w.rec, doer: w.doer, intent: w.intent ?? 'gain' });
    warm(s, w.to, w.by, -0.4);
    for (const k of kin.get(w.to) ?? []) warm(s, k, w.by, -0.15);
    for (const n of served(w.kind)) s.bodies[w.to]!.why[n] = w.rec;
  }
  s.wrongs = [];

  // What is owed and due is paid, or broken, or fought over.
  // A debt is paid by the realm's measure: the lord's bushel takes more, the small measure less.
  // What cannot be paid by the measure stays owing, in the debt's own reckoning.
  const pay = (bd: Bond, D: Body, C: Body): void => {
    const m = measureOf(s, D.home), due = bd.q * m, q = Math.min(D.store[bd.kind]!, due);
    D.store[bd.kind] = D.store[bd.kind]! - q;
    C.store[bd.kind] = C.store[bd.kind]! + q;
    const short = (due - q) / m;
    if (short > 0.05) { bd.q = short; bd.due = s.t + 2; rec(s, 'keep', { a: D.id, b: C.id, kind: bd.kind, q, cause: bd.rec }); return; }
    rec(s, 'keep', { a: D.id, b: C.id, kind: bd.kind, q: bd.q, cause: bd.rec });
    remember(s, bd, true);
    warm(s, C.id, D.id, 0.3); warm(s, D.id, C.id, 0.1);
    bd.q = 0;
  };
  for (const bd of s.bonds) {
    if (bd.about !== 'act' || bd.due > s.t || bd.q <= 0) continue;
    const D = s.bodies[bd.a]!, C = s.bodies[bd.b]!;
    if (!D.alive || !C.alive) { bd.q = 0; continue; }
    if (bd.labour) {
      // Work owed is done a part of each week, for as long as the two live within reach.
      if (dist(s.side, D.home, C.home) > P.dealReach) { rec(s, 'break', { a: D.id, b: C.id, q: bd.q, q2: 1, cause: bd.rec }); warm(s, C.id, D.id, -0.3); bd.q = 0; continue; }
      // Work owed is called for when the one owed has need of hands, or when it has been owed a year.
      if (!C.pressed && s.t - bd.since < 52) continue;
      const d = Math.min(bd.q, 0.5 * muster(s, D));
      D.spent += d; C.spent -= d; bd.q -= d;
      if (bd.q <= 0.05) { remember(s, bd, true); rec(s, 'keep', { a: D.id, b: C.id, q2: 1, cause: bd.rec }); warm(s, C.id, D.id, 0.2); bd.q = 0; }
      continue;
    }
    // A body of bodies answers through the hearth that leads it.
    const lead = (x: Body) => head(s, x) ?? (x.head >= 0 ? head(s, s.bodies[x.head]!) : undefined);
    const hD = lead(D), hC = lead(C);
    if (!hD || !hC) continue;
    const have = D.store[bd.kind]!;
    if (canSpare(s, D, bd.kind, bd.q) || (!bd.broken && bd.basis === 'word' && have >= bd.q && hD.scruple > 0.8)) { pay(bd, D, C); continue; }
    // What cannot be paid in kind may be made good in something else of the same toil, if the other can spare it.
    let made = false;
    for (let j = 0; j < NK && !made; j++) {
      if (j === bd.kind || Kn[j]!.fixed) continue;
      const qj = (bd.q * TOIL[bd.kind]! * rateOf(s, bd.kind)) / (TOIL[j]! * rateOf(s, j));
      if (!Kn[j]!.serves.some(x => x > 0) || !canSpare(s, D, j, qj)) continue;
      D.store[j] = D.store[j]! - qj; C.store[j] = C.store[j]! + qj;
      rec(s, 'keep', { a: D.id, b: C.id, kind: j, q: qj, kind2: bd.kind, cause: bd.rec });
      warm(s, C.id, D.id, 0.15);
      bd.q = 0; made = true;
    }
    if (made) continue;
    // Or worked off, if the one who owes is of a mind to, or is the weaker.
    if (bd.broken && (hD.scruple > 0.4 || might(s, kin, C, D.id) > might(s, kin, D, C.id)) && dist(s.side, D.home, C.home) <= P.dealReach) {
      bd.q = bd.q * TOIL[bd.kind]! * rateOf(s, bd.kind); bd.labour = true; bd.broken = false; bd.strength = 1;
      bd.rec = rec(s, 'promise', { a: D.id, b: C.id, kind: bd.kind, q2: bd.q, kind2: 1, cause: bd.rec }).id;
      continue;
    }
    // A house that cannot pay may be answered for by the body it belongs to, out of what that body holds in common.
    // Its fellows think the less of it.
    const parent = D.of >= 0 ? s.bodies[D.of] : undefined;
    if (!bd.broken && parent && parent.alive && parent.store[bd.kind]! >= bd.q) {
      parent.store[bd.kind] = parent.store[bd.kind]! - bd.q; C.store[bd.kind] = C.store[bd.kind]! + bd.q;
      rec(s, 'keep', { a: parent.id, b: C.id, kind: bd.kind, q: bd.q, kind2: D.id, cause: bd.rec });
      for (const f of leaves(s, parent)) if (f !== D.id) warm(s, f, D.id, -0.1);
      bd.q = 0;
      continue;
    }
    // A stay of debts by ordinance: nothing is seized or forfeit while it runs.
    const stay = staffed(s.court, 'stay');
    if (stay || designationAt(s,D.home)?.kind === 'glebe') { bd.due = s.t + 4; continue; }
    if (!bd.broken) {
      // A debt secured on a holding: the holding passes, and there is nothing left to fight over.
      const pledge = s.bonds.find(x => x.about === 'bond' && x.secures === bd.id);
      const held = pledge && s.bonds.find(x => x.id === pledge.on && x.about === 'land' && x.basis !== 'vow');
      if (held && designationAt(s,held.cell)?.kind === 'glebe') { bd.due = s.t + 1; continue; }
      if (pledge && held) {
        // Those of the house remember the week the ground was lost; their children are born remembering it.
        for (const m of living(s, D)) m.lore[`claim:${held.cell}`] = s.t;
        held.a = C.id; held.basis = 'word';
        rec(s, 'take', { a: C.id, b: D.id, cell: held.cell, kind2: -2, cause: bd.rec });
        warm(s, D.id, C.id, -0.2);
        remember(s, bd, false);
        bd.q = 0; pledge.secures = -2;
        continue;
      }
      // A debt spoken with nobody by may be denied by one with little scruple. Nobody can prove it, so nobody helps take it.
      if (bd.proof === 'spoken' && !bd.denied && hD.scruple < 0.45) { bd.denied = true; rec(s, 'deny', { a: D.id, b: C.id, kind: bd.kind, q: bd.q, cause: bd.rec }); warm(s, C.id, D.id, -0.4); }
      bd.broken = true;
      remember(s, bd, false);
      bd.due = s.t + 2;
      if (bd.basis !== 'wrong') {
        bd.rec = rec(s, 'break', { a: D.id, b: C.id, kind: bd.kind, q: bd.q, cause: bd.rec }).id;
        warm(s, C.id, D.id, -0.4);
        for (const n of served(bd.kind)) C.why[n] = bd.rec;
      }
      continue;
    }
    // What cannot be proved is not taken by force.
    if (bd.denied) { bd.due = s.t + 13; continue; }
    // The one owed weighs what is at stake against their own temper, and their strength against the other's.
    const aheadC = askAhead(s, C);
    let stake = 0.5;
    for (const n of served(bd.kind)) if (aheadC[n]! > 0) stake = Math.max(stake, Math.min(1.5, (bd.q * Kn[bd.kind]!.serves[n]!) / Kn[bd.kind]!.use / aheadC[n]! / 4));
    if (stake < hC.temper * 0.6) { bd.due = s.t + 13; continue; }
    const mC = might(s, kin, C, D.id), mD = might(s, kin, D, C.id);
    if (mC < 0.6 * mD) {
      if (tie(s, C.id, D.id) > -0.8) { setTie(s, C.id, D.id, -0.8); rec(s, 'bar', { a: C.id, b: D.id, cause: bd.rec }); }
      bd.due = s.t + 26;
      continue;
    }
    const want = Math.min(bd.q, have);
    // Nothing there to take: no one fights over an empty store.
    if (want < 0.05) { bd.due = s.t + 13; continue; }
    const covD = cover(D.store, askAhead(s, D));
    const pressed = served(bd.kind).some(n => covD[n]! < P.short);
    const resists = pressed && mD >= 0.6 * mC;
    let got = want;
    if (sheltered(s, C, D, bd.id)) { bd.due = s.t + 4; continue; }
    if (resists) {
      const e = rec(s, 'take', { a: C.id, b: D.id, kind: bd.kind, q: 0, q2: 1, cause: bd.rec });
      got = want * struggle(s, kin, C, D, e.id, 'claim');
      e.q = got;
      for (const n of served(bd.kind)) D.why[n] = e.id;
    } else if (got > 0.01) {
      rec(s, 'take', { a: C.id, b: D.id, kind: bd.kind, q: got, cause: bd.rec });
      warm(s, D.id, C.id, -0.2);
    }
    D.store[bd.kind] = have - got;
    C.store[bd.kind] = C.store[bd.kind]! + got;
    bd.q -= got;
    bd.due = s.t + 13;
  }

  // Two unwed people within reach of one another, and not of one blood, wed.
  const taken = new Set<number>();
  const women: Person[][] = s.cells.map(() => []);
  for (const w of s.people) if (w.alive && w.sex === 1 && w.spouse < 0) women[s.bodies[w.body]!.home]!.push(w);
  for (const m of s.people) {
    if (!m.alive || m.sex !== 0 || m.spouse >= 0 || (s.t - m.born) / 52 < P.wedHe) continue;
    const mb = s.bodies[m.body]!;
    let best = -1, bestScore = Infinity;
    for (const w of around(women, s.side, mb.home, P.far)) {
      if (!w.alive || w.sex !== 1 || w.spouse >= 0 || taken.has(w.id)) continue;
      // Merchet: marriage only near at hand, or never across two lords' lands.
      const wb0 = s.bodies[w.body]!, wed = statute(s, 'marriage', wb0.home), lordA = top(s, mb), lordB = top(s, wb0);
      const prohibited = (wed === 'local' && dist(s.side, mb.home, wb0.home) > P.reach)
        || (wed === 'barred' && lordA.id !== lordB.id && (lordA.rank === 'lord' || lordB.rank === 'lord'));

      const age = (s.t - w.born) / 52;
      if (age < P.wedShe || age > P.bearTo + 8) continue;
      if (w.id === m.mother || w.father === m.id) continue;
      if ((m.mother >= 0 && m.mother === w.mother) || (m.father >= 0 && m.father === w.father)) continue;
      if (prohibited && (obeys(s, mb, wb0.home) || obeys(s, wb0, wb0.home))) { hitStatute(s,'marriage'); continue; }
      const wb = s.bodies[w.body]!, d = dist(s.side, mb.home, wb.home), gap = Math.abs((w.born - m.born) / 52);
      if (d > P.far || gap > 15 || tie(s, mb.id, wb.id) < P.barAt || tie(s, wb.id, mb.id) < P.barAt) continue;
      const score = d * 10 + gap;
      if (score < bestScore) { bestScore = score; best = w.id; }
    }
    if (best < 0) continue;
    const w = s.people[best]!;
    taken.add(best);
    m.spouse = w.id; w.spouse = m.id;
    // By the lord's leave: the bride's house pays him a fine, a twentieth of what it holds.
    if (statute(s, 'marriage', s.bodies[w.body]!.home) === 'leave') { const wb1 = s.bodies[w.body]!, Lr = top(s, wb1); if (Lr.rank === 'lord' && Lr !== wb1 && obeys(s, wb1, wb1.home)) { hitStatute(s,'marriage'); for (let k = 0; k < wb1.store.length; k++) { const q = wb1.store[k]! * 0.05; wb1.store[k] = wb1.store[k]! - q; Lr.store[k] = Lr.store[k]! + q; } } }
    bond(s, { about: 'person', a: m.id, b: w.id, basis: 'word' });
    rec(s, 'wed', { a: m.id, b: w.id, cell: mb.home });
  }
}
