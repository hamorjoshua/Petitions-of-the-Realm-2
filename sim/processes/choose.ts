// Choose. A body takes the acts it believes will most ease its scarcest need: work, trade, give,
// promise, take, move. Nothing more specific exists. Every body reads the realm as the step began.

import { acrossPale, designationAt } from '../regions.ts';
import { exp } from '../math.ts';
import { AIDERS, BY_HARM, Kn, NEEDS, NK, NN, NS, P, Rc, St, TOIL } from '../tables.ts';
import { askAhead, cover, drive, welfare, welfareLater, zeros } from '../value.ts';
import { around, bloodPriceWeight, bond, dist, grown, head, hearthIndex, holdsByCell, kinOf, muster, near, rec, struggle, sheltered, tenancies, tie, top, warm, type Tenancy, tap } from '../util.ts';
import { bear } from './grow.ts';
import { tBar } from './sky.ts';
import { creditTerm, peaceBetween, hitStatute, staffed, boundByLaw, chilled, workBarred, obeys, freeByLaw, rateOf, statute, tollOn, toCrown, underWatch, upheld } from '../court/court.ts';
import { weekOf, type Body, type Bond, type Person, type State } from '../types.ts';

interface Opt { r: number; cell: number; mine: number; take: boolean; score: number; rent: number }
interface Ctx {
  b: Body; h: Person; days: number; grown: number;
  ahead: number[]; cov: number[]; W: number;
  /** What a day of its best work is worth to it. */
  dayWorth: number;
  /** How hard it reaches for what others cannot also have. */
  drive: number;
  /** Worth of one more unit of each kind; `extra` is the part that comes from what it can be made into or help make. */
  v: number[]; extra: number[];
  scarce: number; press: number; pressNeed: number;
  opts: Opt[];
  /** What it expects to gather later from what already stands on its own ground. */
  pend: number[];
  /** Things on its own ground that it could not gather in the time the cold leaves, were it to wait. */
  rush: boolean[];
}

/** Everything about the land that is worked out once a week. */
interface Land { kin: Map<number, Set<number>>; ctx: Map<number, Ctx>; bars: Bond[]; landOf: Map<number, Bond[]>; letsOf: Map<number, Tenancy[]>; letOn: Set<number>; pledged: Set<number>; at: Ctx[][]; lets: Tenancy[]; holds: Map<number, Bond[]>; bears: number[][]; left: Map<number, number>; homes: number[] }

/** Where a living thing will stand after T more growing weeks. */
const ripen = (x: number, K: number, r: number, T: number): number => (x <= 0 || K <= 0 ? 0 : K / (1 + (K / x - 1) * exp(-r * T)));

/** Growing weeks left to a thing on a cell in the usual year. */
function weeksLeft(s: State, L: Land, cell: number, st: number): number {
  const key = cell * NS + st;
  let n = L.left.get(key);
  if (n === undefined) {
    n = 0;
    const high = s.cells[cell]!.high, w = weekOf(s.t), lo = St[st]!.lo;
    while (n < 40 && tBar(high, (w + n + 1) % 52) >= lo) n++;
    n = Math.max(0, n - P.prudence);
    L.left.set(key, n);
  }
  return n;
}

/** The temperature expected on a cell i weeks on: the usual year, shifted by how far this week is from usual, fading. */
function outlook(s: State, cell: number, i: number): number {
  const high = s.cells[cell]!.high, w = weekOf(s.t);
  let fade = 1;
  for (let k = 0; k < i; k++) fade *= P.skyPersist;
  return tBar(high, (w + i) % 52) + (s.sky.temp[cell]! - tBar(high, w)) * fade;
}

/** How much more there will be in four weeks if it is left alone. */
function growth(s: State, L: Land, cell: number, st: number): number {
  const r = St[st]!, x0 = s.cells[cell]!.stock[st]!;
  if (x0 <= 0) return 1;
  if (r.eater) {
    let fed = 1;
    for (const [prey, each] of r.eats) fed = Math.min(fed, (s.cells[cell]!.stock[prey]! * 0.5) / (each * x0));
    return 1 + 4 * (r.r * fed - (r.starve ?? 0) * (1 - fed));
  }
  const K = L.bears[cell]![st]!;
  let x = x0;
  for (let i = 1; i <= 4; i++) {
    const te = outlook(s, cell, i);
    if (te >= r.lo) x += K > 0 ? r.r * x * (1 - x / K) : 0;
    else if (te < r.kill) x *= 1 - r.frost;
  }
  return x / x0;
}

/** Weeks until the cold is expected to wither a thing on a cell. */
function witherIn(s: State, cell: number, st: number): number {
  const r = St[st]!;
  if (r.frost <= 0) return 99;
  for (let i = 1; i <= 12; i++) if (outlook(s, cell, i) < r.kill) return i;
  return 99;
}

function rights(L: Land, body: number, cell: number): { mine: number; free: boolean; rent: number } {
  let sum = 0, own = 0;
  for (const h of L.holds.get(cell) ?? []) { sum += h.strength; if (h.a === body) own += h.strength; }
  if (own > 0) return { mine: own / sum, free: true, rent: 0 };
  // Ground used through another's bond is used as that other might, less the share owed.
  for (const x of L.letsOf.get(body) ?? []) if (x.cell === cell) return { mine: x.root.strength / sum, free: true, rent: x.lease.share };
  return { mine: 0, free: sum < P.held, rent: 0 };
}

/** What one unit of a thing on the land becomes in the store when gathered. */
function gathered(st: number): [number, number][] {
  const r = St[st]!.reap < 0 ? null : Rc[St[st]!.reap]!;
  if (!r) return [];
  const per = r.from[0]![1];
  return r.out.map(([k, q]) => [k, q / per]);
}

function options(s: State, L: Land, b: Body): Opt[] {
  const out: Opt[] = [];
  for (let ri = 0; ri < Rc.length; ri++) {
    const r = Rc[ri]!;
    if (!r.from.length && !r.to.length) { if (workBarred(s, b, b.home, r)) continue; out.push({ r: ri, cell: b.home, mine: 1, take: false, score: 1, rent: 0 }); continue; }
    const cands: Opt[] = [];
    for (const cell of near(s.side, b.home, P.reach)) {
      const c = s.cells[cell]!, far = 1 - P.travel * dist(s.side, b.home, cell);
      if (workBarred(s, b, cell, r)) continue;
      let score = 0;
      if (r.from.length) {
        const st = r.from[0]![0], x = c.stock[st]!;
        if (x < 1) continue;
        score = (x / (x + St[st]!.thin)) * far;
      } else {
        const st = r.to[0]![0], K = L.bears[cell]![st]!;
        if (K < 20) continue;
        const T = weeksLeft(s, L, cell, st), x = c.stock[st]!;
        if (T < 6) continue;
        // What is put onto the land is expected to return what this hearth believes it returns, up to what the ground has room for.
        score = Math.min((K - x) / 10, b.hope[st] ?? 6) * far;
        if (score < 1.2) continue;
      }
      const rt = rights(L, b.id, cell);
      // Nobody puts their own onto ground another has begun to hold.
      if (r.to.length && rt.mine <= 0 && (!rt.free || (L.holds.get(cell)?.length ?? 0) > 0)) continue;
      cands.push({ r: ri, cell, mine: rt.mine, take: !rt.free, score: score * (1 - rt.rent), rent: rt.rent });
    }
    cands.sort((a, b2) => b2.score - a.score || a.cell - b2.cell);
    let free = 0, barred = 0;
    for (const c of cands) {
      if (c.take) { if (barred++ < 1) out.push(c); } else if (free++ < 3) out.push(c);
    }
  }
  return out;
}

function context(s: State, L: Land, b: Body): Ctx | null {
  const h = head(s, b);
  if (!h) return null;
  const ahead = askAhead(s, b), cov = cover(b.store, ahead), W = welfare(b.store, ahead);
  const direct = zeros(), tmp = b.store.slice();
  for (let k = 0; k < NK; k++) { tmp[k] = tmp[k]! + 1; direct[k] = welfare(tmp, ahead) - W; tmp[k] = b.store[k]!; }
  let scarce = 0, press = 0, pressNeed = -1;
  for (let n = 0; n < NN; n++) {
    const N = NEEDS[n]!;
    if (N.harm * exp((-3 * cov[n]!) / N.horizon) > NEEDS[scarce]!.harm * exp((-3 * cov[scarce]!) / NEEDS[scarce]!.horizon)) scarce = n;
    const p = N.harm * (1 - cov[n]! / P.dire);
    if (p > press) { press = p; pressNeed = n; }
  }
  const opts = options(s, L, b), nGrown = grown(s, b).length;

  // What stands on its own ground and will be gathered later.
  const pend = zeros();
  const standing = St.map(() => 0), soon = St.map(() => 99);
  for (const [cell, over] of L.holds) {
    let sum = 0, own = 0;
    for (const x of over) { sum += x.strength; if (x.a === b.id) own += x.strength; }
    if (own <= 0) continue;
    for (let st = 0; st < NS; st++) {
      if (!St[st]!.sown) continue;
      const x = s.cells[cell]!.stock[st]!;
      if (x <= 0) continue;
      standing[st] = standing[st]! + (x * own) / sum;
      soon[st] = Math.min(soon[st]!, witherIn(s, cell, st));
      const end = ripen(x, L.bears[cell]![st]!, St[st]!.r, weeksLeft(s, L, cell, st));
      for (const [k, q] of gathered(st)) pend[k] = pend[k]! + (end * q * own) / sum;
    }
  }

  // What a day of each kind of work is worth, and so what its inputs and its helps are worth.
  const extra = zeros();
  const outWorth = (o: Opt): number => {
    const r = Rc[o.r]!;
    let w = 0;
    for (const [k, q] of r.out) w += q * (direct[k]! + extra[k]!);
    for (const [st, q] of r.to) for (const [k, per] of gathered(st)) w += q * o.score * per * direct[k]! * P.later;
    return w * (b.skill[o.r] ?? 1);
  };
  for (const k of Object.keys(AIDERS)) {
    let best = 0;
    for (const o of opts) if (!o.take && Rc[o.r]!.aid === k) best = Math.max(best, outWorth(o) * (Rc[o.r]!.from.length ? o.score : 1));
    for (const kind of AIDERS[k]!) extra[kind] = Math.max(extra[kind]!, (Kn[kind]!.aids[k]! - 1) * best * P.aidDays * Math.max(0, 1 - b.store[kind]! / Math.max(1, nGrown)));
  }
  for (let pass = 0; pass < 2; pass++) {
    for (const o of opts) {
      const r = Rc[o.r]!;
      if (o.take || !r.inp.length) continue;
      const w = outWorth(o);
      for (const [k, q] of r.inp) extra[k] = Math.max(extra[k]!, (P.inputShare * w) / q / r.inp.length - direct[k]!);
    }
  }
  // A thing it has set itself to make for another is worth what it will fetch.
  if (b.aim && b.store[b.aim.kind]! < b.aim.q) extra[b.aim.kind] = Math.max(extra[b.aim.kind]!, b.aim.worth);
  const v = direct.map((d, k) => d + extra[k]!);
  const days = muster(s, b);
  const rush = St.map((row, st) => row.reap >= 0 && standing[st]! > 0 && standing[st]! / Math.max(1, 0.5 * Rc[row.reap]!.from[0]![1] * days) >= soon[st]! - 1);
  let dayWorth = 0;
  for (const o of opts) if (!o.take) dayWorth = Math.max(dayWorth, outWorth(o) * (Rc[o.r]!.from.length ? o.score : 1));
  return { b, h, days, rush, dayWorth, drive: drive(s, b), grown: nGrown, ahead, cov, W, v, extra, scarce, press, pressNeed, opts, pend };
}

/** The good to a body of a change to a store. */
function gain(c: Ctx, store: number[], W0: number, delta: [number, number][]): number {
  const tmp = store.slice();
  let g = 0;
  for (const [k, q] of delta) { tmp[k] = Math.max(0, tmp[k]! + q); g += (c.extra[k]! * q) / (1 + store[k]! / P.pile); }
  return g + welfare(tmp, c.ahead) - W0;
}

// --- Dealings: trade, give, promise, take ---

// --- Arranging: whatever one has, for whatever one lacks ---
// A side of a dealing is one of: G goods in hand, L goods later, D days of work, U the use of ground,
// Y a share of what that ground yields; S after L or D means ground stands surety. A way of dealing is
// what is given and what is got. Nobody is told which ways exist: a hearth uses the ways it knows, and
// when it has gone without long enough it tries giving something it has for the thing it lacks.

type Side = 'G' | 'L' | 'D' | 'U' | 'Y' | 'LS' | 'DS';
interface Item { t: Side; kind: number; q: number; rb: Bond | null; cell: number }

function cellWorth(s: State, L: Land, X: Ctx, cell: number): number {
  const d = dist(s.side, X.b.home, cell);
  if (d > P.reach) return 0;
  let w = 0;
  for (let st = 0; st < NS; st++) if (St[st]!.sown) for (const [k, per] of gathered(st)) w += L.bears[cell]![st]! * per * X.v[k]!;
  return w * 0.5 * (1 - P.travel * d);
}

/** The rights to ground a body has and is not using: its own holdings, and ground it has the use of. */
/** Work out once who holds and uses what, so that nobody has to search every bond to find out. */
function survey(s: State, L: Land): void {
  L.lets = tenancies(s);
  L.landOf = new Map(); L.letsOf = new Map(); L.letOn = new Set(); L.pledged = new Set();
  for (const b of s.bonds) {
    if (b.about === 'land') { const l = L.landOf.get(b.a); if (l) l.push(b); else L.landOf.set(b.a, [b]); }
    else if (b.about === 'bond' && b.secures >= 0) L.pledged.add(b.on);
  }
  for (const x of L.lets) { L.letOn.add(x.lease.on); const l = L.letsOf.get(x.lease.a); if (l) l.push(x); else L.letsOf.set(x.lease.a, [x]); }
}

function idleRights(s: State, L: Land, id: number): { rb: Bond; cell: number }[] {
  const out: { rb: Bond; cell: number }[] = [];
  const idle = (b: Bond): boolean => !L.letOn.has(b.id) && s.t - b.used >= P.idle && s.t - b.since >= P.idle;
  for (const b of L.landOf.get(id) ?? []) if (b.strength >= 0.5 && idle(b)) out.push({ rb: b, cell: b.cell });
  // Ground held on a letting may be let on again, unless subletting is barred.
  for (const x of L.letsOf.get(id) ?? []) if (idle(x.lease)) {
    if (statute(s,'sublet',x.cell) === 'barred' && obeys(s,s.bodies[id]!,x.cell)) hitStatute(s,'sublet');
    else out.push({ rb: x.lease, cell: x.cell });
  }
  return out;
}

/** Those a house can deal with: its neighbours, and its kin however far off, up to a long walk. */
function reachable(s: State, L: Land, A: Ctx): Ctx[] {
  return reach0(s, L, A).filter(B => !(B.h.ban > 0 && A.h.credulous >= P.heed));
}
function reach0(s: State, L: Land, A: Ctx): Ctx[] {
  const out = around(L.at, s.side, A.b.home, P.dealReach).filter(B => dist(s.side, A.b.home, B.b.home) <= P.dealReach);
  for (const k of L.kin.get(A.b.id) ?? []) { const B = L.ctx.get(k); if (B && !out.includes(B) && dist(s.side, A.b.home, B.b.home) <= P.far) out.push(B); }
  return out.filter(B => !acrossPale(s,A.b.home,B.b.home));
}

/** One who believes newcomers bring harm will not deal with a house that settled within the year. */
const shuns = (s: State, x: Body, y: Body): boolean => (x.lore.new ?? 0) > P.heed && y.since > -1e5 && s.t - y.since < 52;

function arrange(s: State, L: Land, cs: Map<number, Ctx>, A: Ctx, need: number): boolean {
  const a = A.b;
  const trust = (X: Ctx, Y: Ctx): number => Math.max(0.05, Math.min(1, P.trust + 0.6 * tie(s, X.b.id, Y.b.id)));
  const rightsOf = (id: number): number => { let n = L.letsOf.get(id)?.length ?? 0; for (const b of L.landOf.get(id) ?? []) if (b.strength >= P.held) n++; return n; };
  const myIdle = idleRights(s, L, a.id);
  const surety = (L.landOf.get(a.id) ?? []).find(x => x.strength >= 0.5 && !L.pledged.has(x.id));
  const anyRush = (X: Ctx): boolean => X.rush.some(Boolean);

  // What it lacks.
  const wants: Side[] = [];
  if (need >= 0) wants.push('G');
  else {
    if (anyRush(A)) wants.push('D');
    if (A.grown > 0 && rightsOf(a.id) < A.grown) wants.push('U');
  }
  if (!wants.length) return false;
  // What it has to give.
  const credit = statute(s, 'credit', a.home).split('@')[0]!.split('+');
  const deferredOk = !credit.includes('deferred');
  const pledgesOk = !credit.includes('pledges');
  const spokenBan = credit.includes('spoken');

  if (a.aim && (s.t - a.aim.since > P.resolve || !s.bodies[a.aim.for]!.alive)) { rec(s, 'plan', { a: a.id, b: a.aim.for, kind: a.aim.kind, q2: -1 }); a.aim = null; }
  let best: { B: Ctx; way: string; get: Item; give: Item; gainA: number; share: number } | null = null;
  let far: { B: Ctx; recvA: number; costB: number; want: Side } | null = null;
  let rulesStood = false;
  for (const B of reachable(s, L, A)) {
    if (B === A || ((tie(s, a.id, B.b.id) < P.barAt || tie(s, B.b.id, a.id) < P.barAt) && !peaceBetween(s,a.home,B.b.home))) continue;
    if (shuns(s, a, B.b) || shuns(s, B.b, a) || L.bars.some(x => (x.b === a.id && dist(s.side, x.cell, B.b.home) <= P.reach) || (x.b === B.b.id && dist(s.side, x.cell, a.home) <= P.reach))) continue;
    const witnessed = (L.kin.get(a.id)?.has(B.b.id) ?? false) || (a.of >= 0 && a.of === B.b.of);
    const privateDeal = !witnessed && !obeys(s, a, B.b.home) && !obeys(s, B.b, B.b.home);
    const haves: Side[] = ['D', 'G'];
    if (deferredOk || privateDeal) haves.unshift('L');
    if (surety && (pledgesOk || privateDeal)) {
      if (deferredOk || privateDeal) haves.push('LS');
      haves.push('DS');
    }
    if (myIdle.length) haves.push('U');
    const tB = trust(B, A);
    for (const want of wants) {
      // What A would get from B, what it is worth to A, and what it costs B.
      let get: Item | null = null, recvA = 0, costB = 0;
      if (want === 'G') {
        for (let k = 0; k < NK; k++) {
          if (Kn[k]!.fixed || Kn[k]!.serves[need]! <= 0 || B.cov[need]! <= 2 * P.short) continue;
          const q = Math.min(B.b.store[k]! * P.part, (3 * A.ahead[need]! * Kn[k]!.use) / Kn[k]!.serves[need]!);
          if (q > 0.05 && A.v[k]! * q > recvA) { get = { t: 'G', kind: k, q, rb: null, cell: -1 }; recvA = A.v[k]! * q; costB = B.v[k]! * q; }
        }
      } else if (want === 'D') {
        if (anyRush(B) || B.days < 4) continue;
        const D = Math.min(20, B.days * 2);
        get = { t: 'D', kind: -1, q: D, rb: null, cell: -1 }; recvA = A.dayWorth * D * 2 * trust(A, B); costB = B.dayWorth * D;
      } else {
        for (const r of idleRights(s, L, B.b.id)) {
          const w = cellWorth(s, L, A, r.cell);
          if (w > recvA && rights(L, a.id, r.cell).mine <= 0) { get = { t: 'U', kind: -1, q: 1, rb: r.rb, cell: r.cell }; recvA = w; costB = 0.02 * cellWorth(s, L, B, r.cell); }
        }
      }
      if (!get || recvA <= 0) continue;
      if (!privateDeal && !deferredOk) hitStatute(s,'credit');
      if (!privateDeal && surety && !pledgesOk) hitStatute(s,'credit');
      if (!far || recvA > far.recvA) far = { B, recvA, costB, want };
      for (const have of haves) {
        if (have === want && have !== 'G') continue;
        if (have === 'G' && want === 'G') continue;
        if (want === 'U' && have === 'LS') continue;
        // With spoken debts banned, a promise needs a witness: kin or a fellow of one body.
        if (spokenBan && have !== 'G' && have !== 'U' && !witnessed && !privateDeal) { hitStatute(s,'credit'); continue; }
        const way = `${want === 'U' && have === 'L' ? 'Y' : have}>${want}`;
        const known = a.ways[way];
        if (!known && a.stuck < P.stuck) continue;
        // A way believed to bring harm is not used, by either.
        if (((a.lore[`way:${way}`] ?? 0) > P.heed && !desperate(A)) || (B.b.lore[`way:${way}`] ?? 0) > P.heed) continue;
        // The other is left a margin over what it gives up, or the share of the gain it is customary to concede.
        const share = known ? known.p : Math.max(0.1, Math.min(0.6, (P.concede * 2 * B.h.temper) / (A.h.temper + B.h.temper)));
        const target = Math.max(P.margin * costB, share * recvA);
        let give: Item | null = null, costA = 0;
        // What is promised is worth to the other only what the rules they live under would let them count on.
        const sure = have === 'G' || have === 'U' ? 1 : (staffed(s.court, 'stay') ? .75 : 1) * upheld(s, want === 'U' && have === 'L' ? 'Y' : have, way, a.id, B.b.id) * (have === 'LS' || have === 'DS' ? upheld(s, 'S', way, a.id, B.b.id) : 1);
        const discount = have === 'L' || have === 'LS' ? (1 + P.term / 156) / (1 + creditTerm(s,a.home) / 156) : 1;
        const secured = have === 'LS' || have === 'DS', t = (secured ? 1 : tB) * sure * discount;
        if (have === 'G') {
          let bestRate = 0;
          for (let j = 0; j < NK; j++) {
            if (Kn[j]!.fixed || a.store[j]! < 0.05 || B.v[j]! <= 1e-6 || j === get.kind) continue;
            const q = target / B.v[j]!, rate = B.v[j]! / Math.max(A.v[j]!, 1e-6);
            // What was made for this very purpose may all be given; of anything else, half at most.
            const planned = a.aim !== null && a.aim.kind === j && a.aim.for === B.b.id;
            if (q <= a.store[j]! * (planned ? 1 : 0.5) && (planned || rate > bestRate)) { bestRate = planned ? Infinity : rate; give = { t: 'G', kind: j, q, rb: null, cell: -1 }; costA = A.v[j]! * q; }
          }
        } else if (have === 'L' || have === 'LS') {
          if (want === 'U') { if (sure < 0.5) { rulesStood = true; continue; } give = { t: 'Y', kind: -1, q: share, rb: null, cell: get.cell }; costA = share * recvA; }
          else {
            let k = get.kind >= 0 ? get.kind : 0;
            if (get.kind < 0) for (let j = 0; j < NK; j++) if (A.pend[j]! * B.v[j]! * rateOf(s, j) > A.pend[k]! * B.v[k]! * rateOf(s, k)) k = j;
            if (B.v[k]! <= 1e-6) continue;
            // Quote the principal at the assize for goods advanced; value goods promised for labour at their own rate.
            const q = get.kind >= 0 ? target * rateOf(s, get.kind) / (P.patience * t * B.v[k]!)
              : target / (P.patience * t * B.v[k]! * rateOf(s, k));
            if (get.kind >= 0 && q > 2 * get.q) { if (q * sure <= 2 * get.q) rulesStood = true; continue; }
            give = { t: have, kind: k, q, rb: null, cell: -1 }; costA = 0.6 * A.v[k]! * q;
          }
        } else if (have === 'D' || have === 'DS') {
          if (anyRush(A) || B.dayWorth <= 1e-6) continue;
          // Days of work for goods the Chancery has assized, before witnesses: the days are fixed by the schedule, and
          // either side may find the terms will not do.
          const fixed = get.kind >= 0 && get.q > 0 && rateOf(s, get.kind) !== 1;
          let D = fixed ? get.q * TOIL[get.kind]! * rateOf(s, get.kind) : target / (B.dayWorth * t);
          if (fixed && (B.dayWorth * D * t < costB || A.dayWorth * D > recvA || D > 40)) {
            if (!privateDeal) continue;
            D = target / (B.dayWorth * t);
          }
          if (D > 40) { if (D * sure <= 40) rulesStood = true; continue; }
          give = { t: have, kind: -1, q: D, rb: null, cell: -1 }; costA = A.dayWorth * D;
        } else if (have === 'U') {
          for (const r of myIdle) { const w = cellWorth(s, L, B, r.cell); if (w >= target && rights(L, B.b.id, r.cell).mine <= 0 && (!give || w < cellWorth(s, L, B, give.cell))) { give = { t: 'U', kind: -1, q: 1, rb: r.rb, cell: r.cell }; costA = 0.02 * cellWorth(s, L, A, r.cell); } }
        }
        if (!give) continue;
        if (secured && surety) costA += 0.1 * cellWorth(s, L, A, surety.cell);
        const gainA = (recvA - costA) * (known ? 1 + 0.2 * Math.min(known.w, 3) : 1);
        if (gainA > 0 && (!best || gainA > best.gainA)) best = { B, way, get, give, gainA, share };
      }
    }
  }
  if (!best) {
    a.stuck++;
    if (rulesStood) chilled(s, a.id);
    // Nothing it can offer today will do. It looks a step further: what does the one who has what it lacks
    // most want, that it could make? It sets itself to make that, and holds to it.
    if (far && !a.aim && a.stuck >= P.stuck) {
      let kind = -1, rate = 0;
      for (let k = 0; k < NK; k++) {
        if (Kn[k]!.fixed || far.B.v[k]! <= 1e-6) continue;
        if (!A.opts.some(o => !o.take && Rc[o.r]!.out.some(([x]) => x === k))) continue;
        const r = far.B.v[k]! / TOIL[k]!;
        if (r > rate) { rate = r; kind = k; }
      }
      if (kind >= 0) {
        const q = Math.max(P.margin * far.costB, P.concede * far.recvA) / far.B.v[kind]!;
        a.aim = { kind, q, for: far.B.b.id, worth: (0.8 * far.recvA) / q, since: s.t, want: far.want };
        rec(s, 'plan', { a: a.id, b: far.B.b.id, kind, q, need, way: `G>${far.want}` });
      }
    }
    return false;
  }
  if (a.aim) { if (best.B.b.id === a.aim.for) rec(s, 'plan', { a: a.id, b: a.aim.for, kind: a.aim.kind, q2: 1 }); a.aim = null; }
  a.stuck = 0;
  const { B, way, get, give, share } = best, b = B.b;
  const e = rec(s, 'promise', { a: a.id, b: b.id, kind: get.kind >= 0 ? get.kind : give.kind, q: get.t === 'G' ? get.q : give.q, q2: give.t === 'Y' ? share : give.q, need, cell: get.cell >= 0 ? get.cell : give.cell, cause: need >= 0 ? a.why[need]! : -1, way });
  // Both now know this way of dealing; the share conceded settles toward what was agreed.
  for (const x of [a, b]) {
    const w = x.ways[way];
    if (w) w.p = 0.5 * (w.p + share);
    else { x.ways[way] = { w: 1, p: share }; rec(s, 'learn', { a: x.id, b: x === a ? b.id : a.id, cause: e.id, way }); }
  }
  warm(s, a.id, b.id, P.warm); warm(s, b.id, a.id, P.warm);
  // Each side is done or bound.
  const carry = (it: Item, from: Body, to: Body): void => {
    if (it.t === 'G') { from.store[it.kind] = from.store[it.kind]! - it.q; to.store[it.kind] = to.store[it.kind]! + it.q; }
    else if (it.t === 'L' || it.t === 'LS' || it.t === 'D' || it.t === 'DS') {
      const labour = it.t === 'D' || it.t === 'DS';
      // Between strangers a promise is spoken with nobody to bear witness; kin and fellows witness one another's.
      const witnessed = (L.kin.get(from.id)?.has(to.id) ?? false) || (from.of >= 0 && from.of === to.of);
      const debt = bond(s, { about: 'act', a: from.id, b: to.id, kind: labour ? -1 : it.kind, q: it.q, due: labour ? s.t : s.t + creditTerm(s,from.home), labour, basis: 'word', rec: e.id, way, proof: witnessed ? 'witnessed' : 'spoken' });
      if ((it.t === 'LS' || it.t === 'DS') && surety) bond(s, { about: 'bond', a: to.id, b: from.id, on: surety.id, secures: debt.id, basis: 'word', rec: e.id, way });
    } else if (it.t === 'U' && it.rb) bond(s, { about: 'bond', a: to.id, b: from.id, on: it.rb.id, share: 0, due: s.t + P.lease, used: s.t, basis: 'word', rec: e.id, way });
  };
  if (give.t === 'Y' && get.rb) bond(s, { about: 'bond', a: a.id, b: b.id, on: get.rb.id, share, due: s.t + P.lease, used: s.t, basis: 'word', rec: e.id, way });
  else { carry(get, b, a); carry(give, a, b); }
  survey(s, L);
  return true;
}

function deal(s: State, L: Land, cs: Map<number, Ctx>, kin: Map<number, Set<number>>, A: Ctx): void {
  const a = A.b;
  const partners: Ctx[] = [];
  for (const B of reachable(s, L, A)) if (B !== A) partners.push(B);
  if (!partners.length) return;
  const kinds = Kn.map((_k, i) => i).filter(k => !Kn[k]!.fixed);
  const wants = kinds.slice().sort((x, y) => A.v[y]! - A.v[x]! || x - y).slice(0, 3).filter(k => A.v[k]! > 1e-6);
  const offers = kinds.filter(k => a.store[k]! > 0.01 && k !== a.aim?.kind).sort((x, y) => A.v[x]! - A.v[y]! || x - y).slice(0, 3);

  // A duty comes before any dealing. A house that holds that fellows must aid fellows, and has plenty, gives to a fellow
  // in want; one with little scruple keeps it, and is seen to.
  if ((a.lore['duty:aid'] ?? 0) > P.heed && A.cov[BY_HARM[0]!]! > P.content) {
    const first = BY_HARM[0]!;
    const needy = partners.find(B => a.of >= 0 && B.b.of >= 0 && top(s, B.b).id === top(s, a).id && B.cov[first]! < P.short);
    if (needy) {
      if (A.h.scruple < 0.35) { a.shirkedTo = needy.b.id; a.shirkedAt = s.t; rec(s, 'shirk', { a: a.id, b: needy.b.id, need: first }); }
      else {
        let k = -1;
        for (let j = 0; j < NK; j++) if (!Kn[j]!.fixed && Kn[j]!.serves[first]! > 0 && (k < 0 || a.store[j]! > a.store[k]!)) k = j;
        const q = k < 0 ? 0 : Math.min(a.store[k]! * P.part, (3 * needy.ahead[first]! * Kn[k]!.use) / Kn[k]!.serves[first]!);
        if (q > 0.05) { a.store[k] = a.store[k]! - q; needy.b.store[k] = needy.b.store[k]! + q; rec(s, 'give', { a: a.id, b: needy.b.id, kind: k, q, need: first, kind2: 2 }); return; }
      }
    }
  }
  const carryDays = (k: number, j: number, q: number, rate: number, distance: number): number =>
    Math.min(2, q * (Kn[k]!.weight + rate * Kn[j]!.weight) * distance * P.carry);
  // Trade: each gives what it values less for what it values more.
  let best: { B: Ctx; k: number; j: number; ra: number; rb: number } | null = null, bestEst = 0;
  for (const B of partners) {
    if (((tie(s, a.id, B.b.id) < P.barAt || tie(s, B.b.id, a.id) < P.barAt) && !peaceBetween(s,a.home,B.b.home)) || shuns(s, a, B.b) || shuns(s, B.b, a)) continue;
    for (const k of wants) {
      if (B.b.store[k]! < 0.05) continue;
      for (const j of offers) {
        if (j === k || B.v[j]! < 1e-6) continue;
        const ra = A.v[k]! / Math.max(A.v[j]!, 1e-6), rb = B.v[k]! / B.v[j]!;
        if (ra <= rb * P.edge) continue;
        const quote = Math.sqrt(Math.min(ra, rb * 4) * rb);
        const quantity = Math.min(B.b.store[k]! * P.part, (a.store[j]! * 0.5) / quote);
        const est = quantity * (A.v[k]! - quote * A.v[j]!) - A.dayWorth * carryDays(k, j, quantity, quote, dist(s.side, a.home, B.b.home));
        const score = designationAt(s,B.b.home)?.kind === 'liberty' ? est * 1.05 : est;
        if (score > bestEst) { bestEst = score; best = { B, k, j, ra, rb }; }
      }
    }
  }
  if (best) {
    const { B, k, j, ra, rb } = best, b = B.b;
    const agreed = Math.sqrt(Math.min(ra, rb * 4) * rb);
    // Where the Chancery has assized either good, a formal trade goes at the assized labour values. Either side may refuse
    // those terms; then strangers, with no one to witness it, may still deal at what the goods are worth to them, at a risk.
    const assized = rateOf(s, k, a.home) !== 1 || rateOf(s, j, a.home) !== 1, witnessed = (L.kin.get(a.id)?.has(b.id) ?? false) || (a.of >= 0 && a.of === b.of);
    const atAssize = (TOIL[k]! * rateOf(s, k, a.home)) / (TOIL[j]! * rateOf(s, j, a.home));
    const Wa = welfare(a.store, A.ahead), Wb = welfare(b.store, B.ahead);
    const distance = dist(s.side, a.home, b.home), cut = tollOn(s, a.home, b.home);
    const takes = (rate: number, q: number): boolean =>
      gain(A, a.store, Wa, [[k, q * (1 - cut)], [j, -q * rate]]) > A.dayWorth * carryDays(k, j, q, rate, distance)
      && gain(B, b.store, Wb, [[k, -q], [j, q * rate * (1 - cut)]]) > 0;
    const q0 = (rate: number): number => Math.min(b.store[k]! * P.part, (a.store[j]! * 0.5) / rate);
    const formal = !assized || [1, 2, 4, 8].some(divisor => q0(atAssize) / divisor > 0.01 && takes(atAssize, q0(atAssize) / divisor));
    const rate = assized && formal ? atAssize : agreed, black = assized && !formal;
    // Before witnesses no one deals off the assize: refused terms are simply no trade.
    let qk = black && (witnessed || obeys(s, a, b.home) || obeys(s, b, b.home)) ? 0 : q0(rate);
    for (let tries = 0; tries < 4 && qk > 0.01; tries++, qk /= 2) {
      const qj = qk * rate;
      if (!takes(rate, qk)) continue;
      // Between valleys the Crown takes its part of what each side receives.
      a.store[k] = a.store[k]! + qk * (1 - cut); a.store[j] = a.store[j]! - qj;
      b.store[k] = b.store[k]! - qk; b.store[j] = b.store[j]! + qj * (1 - cut);
      if (cut > 0) { toCrown(s, k, qk * cut, 'tolls'); toCrown(s, j, qj * cut, 'tolls'); tap('toll', a.id, -1, k, qk * cut); tap('toll', b.id, -1, j, qj * cut); }
      if (black) tap('offassize', a.id, b.id, k, qk);
      // A dealing off the assize, found out by strict bailiffs or the justices in eyre, forfeits a fifth of what changed hands.
      if (black && underWatch(s)) { const fa = Math.min(a.store[k]!, qk * 0.2), fb = Math.min(b.store[j]!, qj * 0.2); a.store[k] = a.store[k]! - fa; b.store[j] = b.store[j]! - fb; toCrown(s, k, fa, 'dealing off the assize'); toCrown(s, j, fb, 'dealing off the assize'); tap('forfeit', a.id, -1, k, fa); tap('forfeit', b.id, -1, j, fb); }
      a.spent += carryDays(k, j, qk, rate, distance);
      tap('carry', a.id, b.id, -1, carryDays(k, j, qk, rate, distance));
      warm(s, a.id, b.id, P.warm); warm(s, b.id, a.id, P.warm);
      rec(s, 'trade', { a: a.id, b: b.id, kind: k, q: qk, kind2: j, q2: qj, need: A.scarce, cell: b.home });
      return;
    }
  }

  // Short of a need, and nothing to trade for it: ask kin, then ask for a loan, then, if desperate, take.
  const n = A.pressNeed >= 0 ? A.pressNeed : A.scarce;
  const corp = a.of >= 0 && s.bodies[a.of]!.alive ? s.bodies[a.of]! : null;
  if (A.cov[n]! >= P.short) {
    a.stuck = 0;
    // In plenty, a part of what it values least goes into the store its body holds in common.
    if (!corp || (s.t + a.id) % 4 !== 0) return;
    const k = offers[0];
    if (k === undefined || a.store[k]! < 1 || !Kn[k]!.serves.some((sv, m) => sv > 0 && A.cov[m]! > NEEDS[m]!.horizon * 0.8)) return;
    const q = a.store[k]! * P.common;
    a.store[k] = a.store[k]! - q; corp.store[k] = corp.store[k]! + q;
    rec(s, 'give', { a: a.id, b: corp.id, kind: k, q, kind2: 1 });
    return;
  }
  // Short: what the body holds in common comes first.
  if (corp) for (const k of kinds) {
    if (Kn[k]!.serves[n]! <= 0) continue;
    const q = Math.min(corp.store[k]! * P.part, (3 * A.ahead[n]! * Kn[k]!.use) / Kn[k]!.serves[n]!);
    if (q <= 0.05) continue;
    corp.store[k] = corp.store[k]! - q; a.store[k] = a.store[k]! + q;
    rec(s, 'give', { a: corp.id, b: a.id, kind: k, q, need: n, kind2: 1, cause: a.why[n]! });
    return;
  }
  const lack = Math.max(0, 3 * A.ahead[n]!);
  const amount = (B: Ctx, k: number): number => Math.min(B.b.store[k]! * P.part, (lack * Kn[k]!.use) / Kn[k]!.serves[n]!);
  const serving = kinds.filter(k => Kn[k]!.serves[n]! > 0);
  const kinOfA = kin.get(a.id);
  let giver: Ctx | null = null, gk = -1, gBest = 0;
  for (const B of partners) {
    if (!kinOfA?.has(B.b.id)) continue;
    for (const k of serving) {
      const q = amount(B, k), worth = P.kin * A.v[k]! - B.v[k]!;
      if (q > 0.05 && worth > 0 && worth * q > gBest) { gBest = worth * q; giver = B; gk = k; }
    }
  }
  if (giver) {
    const q = amount(giver, gk);
    giver.b.store[gk] = giver.b.store[gk]! - q; a.store[gk] = a.store[gk]! + q;
    warm(s, a.id, giver.b.id, 3 * P.warm);
    rec(s, 'give', { a: giver.b.id, b: a.id, kind: gk, q, need: n, cause: a.why[n]! });
    return;
  }
  if (arrange(s, L, cs, A, n)) return;
  if (A.cov[n]! >= P.dire) return;
  let victim: Ctx | null = null, vk = -1, vBest = 0;
  for (const B of partners) {
    if (kinOfA?.has(B.b.id) || dist(s.side, a.home, B.b.home) > P.reach + 1) continue;
    const regard = tie(s, a.id, B.b.id);
    if (A.press <= A.h.scruple * Math.max(0.7, 1 + regard) * Math.sqrt(bloodPriceWeight(s))) continue;
    for (const k of serving) {
      const q = amount(B, k) * (1 - 0.5 * regard);
      if (q > vBest) { vBest = q; victim = B; vk = k; }
    }
  }
  if (victim && designationAt(s,victim.b.home)?.kind !== 'glebe' && vBest > 0.05 && !sheltered(s, a, victim.b)) {
    // The holder is at home: the taking is opposed, and the taker carries off only what their might wins.
    const e = rec(s, 'take', { a: a.id, b: victim.b.id, kind: vk, q: 0, q2: 1, need: n, cause: a.why[n]! });
    const q = amount(victim, vk) * struggle(s, kin, a, victim.b, e.id, 'need');
    e.q = q;
    victim.b.store[vk] = victim.b.store[vk]! - q; a.store[vk] = a.store[vk]! + q;
    s.wrongs.push({ by: a.id, to: victim.b.id, kind: vk, q, rec: e.id, doer: a.id, intent: 'need' });
  }
}

// --- Work: the week's days, a block at a time, each to whatever then eases most ---

function work(s: State, L: Land, c: Ctx): void {
  const b = c.b, proj = b.store.slice(), pend = c.pend.slice();
  const planned = new Map<number, number>(), sown = new Map<number, number>();
  const helpLeft = proj.map(q => q * P.days);
  const bold = c.press > c.h.scruple;
  // Choice comes in tiers, never in one sum. What a house holds forbidden it will not do, unless it is near starving
  // and has little scruple. Below contentment, need alone decides. Above it, a share of its days is set aside, in
  // proportion to its drive, for what others cannot also have; those days are not weighed against need.
  const forbidden = (o: Opt): boolean => (b.lore[`cell:${o.cell}`] ?? 0) > P.heed && !desperate(c);
  const all = muster(s, b), reserve = Math.min(all * 0.6, Math.round(c.drive * P.surplusShare * all));
  let left = all - reserve;
  let fieldDays = Math.min(left,b.fieldDays ?? 0);
  const fieldWork = fieldDays > 0 ? c.opts.filter(o => o.mine > 0 &&
    [...Rc[o.r]!.from,...Rc[o.r]!.to].some(([k]) => St[k]!.sown)) : [];
  b.plan = [];
  while (left > 0.05) {
    const tending = fieldDays > 0.05;
    const d = Math.min(P.block, tending ? fieldDays : left);
    const W0 = welfare(proj, c.ahead);
    let best: Opt | null = null, bestGain = P.rest * d, bestM = 0, bestAid = -1;
    for (const o of tending ? fieldWork : c.opts) {
      if (forbidden(o)) continue;
      const r = Rc[o.r]!, cell = s.cells[o.cell]!;
      // Only want of the very thing drives a body to take it from ground that others hold.
      if (o.take && !(bold && r.out.some(([k]) => Kn[k]!.serves[c.pressNeed]! > 0))) continue;
      let m = d * (1 - P.travel * dist(s.side, b.home, o.cell)) * (b.skill[o.r] ?? 1), aid = -1;
      if (r.aid) for (const k of AIDERS[r.aid] ?? []) if (helpLeft[k]! >= d) { m *= Kn[k]!.aids[r.aid]!; aid = k; break; }
      let waitFor = 1;
      for (const [st, q] of r.from) {
        const key = o.cell * NS + st, x = Math.max(0, cell.stock[st]! - (planned.get(key) ?? 0));
        m *= x / (x + St[st]!.thin);
        if (q * m > x * P.glean) m = (x * P.glean) / q;
        // What is still growing on one's own ground is worth leaving, unless the need is dire.
        const dire = r.out.some(([k]) => Kn[k]!.serves.some((sv, n) => sv > 0 && c.cov[n]! < P.dire && NEEDS[n]!.harm >= 0.5));
        if (!dire && o.mine > 0 && !c.rush[st]) waitFor = Math.max(0, 1 - P.waitFor * (growth(s, L, o.cell, st) - 1) * o.mine);
      }
      for (const [k, q] of r.inp) if (q * m > proj[k]!) m = proj[k]! / q;
      if (m <= 1e-6) continue;
      const delta: [number, number][] = [];
      for (const [k, q] of r.inp) delta.push([k, -q * m]);
      for (const [k, q] of r.out) delta.push([k, q * m * (1 - o.rent)]);
      let g = gain(c, proj, W0, delta) * waitFor;
      // A house past want works toward what the assize makes dear, and away from what it makes cheap, to trade.
      if (c.cov[BY_HARM[0]!]! > P.content) { const out = r.out.filter(([k]) => !Kn[k]!.fixed); if (out.length) g *= 1 + 0.6 * (out.reduce((x, [k]) => x + rateOf(s, k), 0) / out.length - 1); }
      for (const [st, q] of r.to) {
        const key = o.cell * NS + st, K = L.bears[o.cell]![st]!, T = weeksLeft(s, L, o.cell, st);
        const x = cell.stock[st]! + (sown.get(key) ?? 0);
        const more = Math.min(Math.max(0, K - x), q * m * (b.hope[st] ?? 6)) * (1 - o.rent);
        const after = pend.slice();
        for (const [k, per] of gathered(st)) after[k] = after[k]! + more * per;
        g += P.later * (welfareLater(proj, after, c.ahead, T) - welfareLater(proj, pend, c.ahead, T));
      }
      if (g > bestGain) { bestGain = g; best = o; bestM = m; bestAid = aid; }
    }
    if (!best) {
      if (tending) { fieldDays = 0; continue; }
      break;
    }
    if (tending) fieldDays -= d;
    const r = Rc[best.r]!;
    for (const [k, q] of r.inp) proj[k] = Math.max(0, proj[k]! - q * bestM);
    for (const [k, q] of r.out) proj[k] = proj[k]! + q * bestM;
    for (const [st, q] of r.from) { const key = best.cell * NS + st; planned.set(key, (planned.get(key) ?? 0) + q * bestM); }
    for (const [st, q] of r.to) {
      const key = best.cell * NS + st, K = L.bears[best.cell]![st]!, T = weeksLeft(s, L, best.cell, st);
      const x = s.cells[best.cell]!.stock[st]! + (sown.get(key) ?? 0);
      const more = Math.min(Math.max(0, K - x), q * bestM * (b.hope[st] ?? 6));
      for (const [k, per] of gathered(st)) pend[k] = pend[k]! + more * per;
      sown.set(key, (sown.get(key) ?? 0) + q * bestM);
    }
    if (bestAid >= 0) helpLeft[bestAid] = helpLeft[bestAid]! - d;
    const same = b.plan.find(w => w.r === best!.r && w.cell === best!.cell);
    if (same) same.days += d; else b.plan.push({ r: best.r, cell: best.cell, days: d });
    left -= d;
  }
  // The days set aside go to claiming ground nobody holds: putting something onto it, the richest first, as long as there
  // is seed to spare. What finds no ground to claim is rested.
  let spare = reserve;
  const open = c.opts.filter(o => !o.take && !forbidden(o) && Rc[o.r]!.to.length && o.mine <= 0 && !(L.holds.get(o.cell)?.length)).sort((x, y) => y.score - x.score || x.cell - y.cell);
  for (const o of open) {
    if (spare < 1) break;
    const r = Rc[o.r]!, d = Math.min(spare, 2 * P.block);
    const m = d * (1 - P.travel * dist(s.side, b.home, o.cell)) * (b.skill[o.r] ?? 1);
    if (r.inp.some(([k, q]) => q * m > proj[k]! * 0.5)) continue;
    for (const [k, q] of r.inp) proj[k] = proj[k]! - q * m;
    b.plan.push({ r: o.r, cell: o.cell, days: d });
    spare -= d;
  }
  // A starving house that works ground it holds cursed lives, and pays for it after: its head is stained, and the priest
  // it tithes to, and those near it who hold the same fear, think the worse of it.
  if (desperate(c) && b.plan.some(w => (b.lore[`cell:${w.cell}`] ?? 0) > P.heed)) {
    const was = c.h.stained, cursed = b.plan.find(x => (b.lore[`cell:${x.cell}`] ?? 0) > P.heed)!.cell;
    c.h.stained = Math.min(1.5, c.h.stained + P.defyStain);
    // Having worked the ground and come to no harm by it, the house fears it less; so does anyone who sees it done.
    for (const w of b.plan) {
      const sign = `cell:${w.cell}`;
      if ((b.lore[sign] ?? 0) <= P.heed) continue;
      b.lore[sign] = b.lore[sign]! * P.defyDoubt;
      for (const m of grown(s, b)) if (m.lore[sign]) m.lore[sign] *= P.defyDoubt;
    }
    for (const bd of s.bonds) if (bd.about === 'yield' && bd.way === 'tithe' && bd.a === b.id) warm(s, bd.b, b.id, -0.05);
    if (was < P.stainMark && c.h.stained >= P.stainMark) {
      rec(s, 'defy', { a: b.id, cell: cursed });
      for (const x of around(hearthIndex(s), s.side, b.home, P.reach)) if (x !== b && (x.lore[`cell:${cursed}`] ?? 0) > P.heed) warm(s, x.id, b.id, -0.15);
    }
  }
}

/** In want: the state in which a house will do what it holds forbidden, whatever its scruple, and pay for it after. Waiting
 *  until it is starving is too late: a field ploughed then feeds nobody before they die. */
const desperate = (c: Ctx): boolean => c.cov[BY_HARM[0]!]! < P.short;

// --- Moving: a body goes where the ground within reach promises more ---

function prospect(s: State, L: Land, c: Ctx, home: number): number {
  let sum = 0;
  for (const cell of near(s.side, home, P.reach)) {
    const rt = rights(L, c.b.id, cell);
    if (!rt.free) continue;
    const far = 1 - P.travel * dist(s.side, home, cell);
    const share = rt.mine > 0 ? rt.mine : 1 / (1 + L.homes[cell]!);
    for (let st = 0; st < NS; st++) {
      const have = St[st]!.sown ? L.bears[cell]![st]! : s.cells[cell]!.stock[st]! * (St[st]!.r > 0 || St[st]!.self > 0 ? 1 : 0.05);
      if (have <= 0) continue;
      for (const [k, per] of gathered(st)) sum += have * per * c.v[k]! * far * share;
    }
  }
  return sum;
}

function roam(s: State, L: Land, c: Ctx): void {
  const b = c.b;
  // One barred from where it lives must go. Otherwise only want of the most harmful thing uproots a body, and not one that has only just settled.
  const barredAt = (cell: number): boolean => L.bars.some(x => x.b === b.id && dist(s.side, x.cell, cell) <= P.reach);
  const outcast = barredAt(b.home);
  // A tenant tied to the land may not go. One that holds of a lord and could do better elsewhere, in want or reaching
  // for ground of its own, first tells its lord it will leave, and waits a season to see what comes of it.
  const manor = s.bonds.find(x => x.about === 'bond' && x.a === b.id && x.way === 'manor');
  if (manor?.basis === 'bound' && !outcast) return;
  const reaching = !!manor && c.drive > 0.3 && s.t - b.since >= 26;
  if (!outcast && !reaching && (c.pressNeed !== BY_HARM[0] || s.t - b.since < 26)) return;
  const here = prospect(s, L, c, b.home);
  let best = -1, bestP = outcast ? 0 : here * P.stay;
  for (const cell of near(s.side, b.home, P.scout)) {
    if (cell === b.home || barredAt(cell) || acrossPale(s,b.home,cell)) continue;
    const p = prospect(s, L, c, cell) * (1 - 0.05 * dist(s.side, b.home, cell));
    if (p > bestP) { bestP = p; best = cell; }
  }
  if (best < 0) return;
  if (manor && !outcast && boundByLaw(s, b.home) && obeys(s,b,b.home)) { hitStatute(s,'movement'); return; }
  if (manor && !outcast && !freeByLaw(s, b.home)) {
    if (b.threat < 0) { b.threat = s.t; rec(s, 'tell', { a: b.id, b: manor.b, cell: best }); return; }
    if (s.t - b.threat < P.wait) return;
    b.threat = -1;
  }
  b.goto = best;
  b.plan = [];
}

export function choose(s: State): void {
  const L: Land = { kin: kinOf(s), ctx: new Map(), bars: s.bonds.filter(x => x.about === 'right' && x.kind < 0 && x.b >= 0 && x.due > s.t), landOf: new Map(), letsOf: new Map(), letOn: new Set(), pledged: new Set(), at: s.cells.map(() => []), lets: [], holds: holdsByCell(s), bears: s.cells.map(c => St.map((_r, k) => bear(c, k))), left: new Map(), homes: new Array<number>(s.cells.length).fill(0) };
  for (const b of s.bodies) if (b.alive) for (const cell of near(s.side, b.home, P.reach)) L.homes[cell] = L.homes[cell]! + 1;
  survey(s, L);
  const cs = new Map<number, Ctx>();
  for (const b of s.bodies) {
    if (!b.alive) continue;
    const c = context(s, L, b);
    if (c) { cs.set(b.id, c); L.ctx.set(b.id, c); L.at[b.home]!.push(c); b.pressed = c.rush.some(Boolean); }
  }
  const kin = kinOf(s);
  for (const c of cs.values()) deal(s, L, cs, kin, c);
  for (const c of cs.values()) arrange(s, L, cs, c, -1);
  for (const c of cs.values()) { work(s, L, c); roam(s, L, c); c.b.away = 0; }
}
