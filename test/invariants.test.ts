// Invariants of the toy: determinism, purity, designated chance, conservation of people,
// and the two rules about the rules: no event and no particular row may be named in a process.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { found } from '../sim/found.ts';
import { step } from '../sim/step.ts';
import { choose } from '../sim/processes/choose.ts';
import { CHANNELS, draw } from '../sim/rng.ts';
import { KINDS, NEEDS, RECIPES, STOCKS } from '../sim/tables.ts';
import { Readers } from '../readers/readers.ts';
import type { State } from '../sim/types.ts';

const here = new URL('..', import.meta.url).pathname;
const rules = [...readdirSync(join(here, 'sim/processes')).map(f => join(here, 'sim/processes', f)), join(here, 'sim/value.ts'), join(here, 'sim/util.ts'), join(here, 'sim/step.ts')];
const read = (f: string): string => readFileSync(f, 'utf8');

function run(seed: number, weeks: number, each?: (prev: State, next: State) => void): State {
  let s = found(seed);
  for (let w = 0; w < weeks; w++) { const n = step(s); each?.(s, n); s = n; }
  return s;
}

test('determinism: the same seed gives the same state every week', () => {
  const a: string[] = [], b: string[] = [];
  run(7, 120, (_p, n) => a.push(JSON.stringify(n)));
  run(7, 120, (_p, n) => b.push(JSON.stringify(n)));
  a.forEach((x, i) => assert.equal(x, b[i], `week ${i} differs`));
});

test('two seeds give different realms', () => {
  assert.notEqual(JSON.stringify(found(1).cells), JSON.stringify(found(2).cells));
});

test('the step is pure: the state it is given is never touched', () => {
  const s = run(3, 30), before = JSON.stringify(s);
  step(s);
  assert.equal(JSON.stringify(s), before);
});

test('designated chance: nothing draws outside its channel', () => {
  assert.throws(() => draw(1, 'dice' as never, 0, 0));
  assert.deepEqual([...CHANNELS], ['founding', 'weather', 'thresholds', 'abroad']);
  for (const f of [...rules, join(here, 'sim/found.ts')]) {
    const src = read(f);
    assert.ok(!/Math\.random|Date\.now|new Date/.test(src), `${f} reaches for chance or the clock`);
    for (const m of src.matchAll(/draw\(\s*[\w.]+,\s*'(\w+)'/g)) {
      const allowed = f.endsWith('found.ts') ? ['founding'] : f.endsWith('sky.ts') ? ['weather'] : f.endsWith('grow.ts') ? ['thresholds'] : [];
      assert.ok(allowed.includes(m[1]!), `${f} draws from "${m[1]}"`);
    }
  }
});

test('no event in the rules: the processes never name a situation', () => {
  const words = /\b(famine|riot|feud|price|market|custom|crime|faction|law|theft|thief|war|hoard|harvest|household|parish|village|guild)s?\b/i;
  for (const f of rules) {
    const hit = read(f).match(words);
    assert.ok(!hit, `${f} names "${hit?.[0]}"`);
  }
});

test('no kind in the rules: no process refers to a particular row of any table', () => {
  const names = [...NEEDS, ...KINDS, ...STOCKS, ...RECIPES].map(r => r.id);
  for (const f of rules) {
    const src = read(f);
    for (const n of names) assert.ok(!new RegExp(`\\b${n}\\b`).test(src), `${f} names the row "${n}"`);
  }
});

test('people are conserved, and nothing held is negative or not a number', () => {
  run(11, 260, (p, n) => {
    const alive = (s: State): number => s.people.filter(x => x.alive).length;
    const born = n.log.filter(r => r.k === 'born').length, died = n.log.filter(r => r.k === 'die').length;
    assert.equal(alive(n), alive(p) + born - died, `week ${n.t}`);
    for (const b of n.bodies) for (const q of b.store) assert.ok(Number.isFinite(q) && q >= 0, `store in week ${n.t}`);
    for (const c of n.cells) for (const q of c.stock) assert.ok(Number.isFinite(q) && q >= 0, `land in week ${n.t}`);
    for (const x of n.people) if (x.alive) assert.ok(n.bodies[x.body]!.alive && n.bodies[x.body]!.members.includes(x.id), `person ${x.id} has no hearth in week ${n.t}`);
  });
});

test('dealings move matter and never make or lose it', () => {
  // Trade, gift, loan and taking all happen inside choose, and choose does nothing else to a store.
  const total = (s: State): number => s.bodies.reduce((x, b) => x + b.store.reduce((y, q) => y + q, 0), 0);
  let s = found(13), dealt = 0;
  for (let w = 0; w < 150; w++) {
    s = step(s);
    const c = structuredClone(s);
    c.log = [];
    const before = total(c);
    choose(c);
    dealt += c.log.filter(r => ['trade', 'give', 'promise', 'take'].includes(r.k)).length;
    assert.ok(Math.abs(total(c) - before) < 1e-6 * before, `week ${s.t}`);
  }
  assert.ok(dealt > 0);
});

test('the sky is the same whatever the people do', () => {
  const a = run(5, 60), b = found(5);
  b.people.forEach(p => { p.scruple = 0.2; });
  let s = b;
  for (let w = 0; w < 60; w++) s = step(s);
  assert.deepEqual(a.sky.temp, s.sky.temp);
});

test('readers are apart: they cannot change the state, and no process calls them', () => {
  const R = new Readers();
  run(9, 156, (_p, n) => { const before = JSON.stringify(n); R.read(n); assert.equal(JSON.stringify(n), before, `week ${n.t}`); });
  R.close();
  assert.ok(R.pop.length === 156);
  for (const e of R.events) assert.ok(e.text.length > 0 && e.t1 >= e.t0);
  for (const f of [...rules, join(here, 'sim/found.ts'), join(here, 'sim/tables.ts')]) assert.ok(!/readers/.test(read(f)), `${f} reaches for the readers`);
});

test('a chain of causes can be followed back from a record', () => {
  const R = new Readers();
  run(3, 52 * 14, (_p, n) => R.read(n));
  R.close();
  assert.ok(R.events.some(e => e.chain.length > 0), 'no event carries a chain');
});

test('a vow is never passed on by inheritance or lost to forfeiture', async () => {
  const { bond } = await import('../sim/util.ts');
  const { handOver } = await import('../sim/processes/gather.ts');
  const { bind } = await import('../sim/processes/bind.ts');
  const s = found(3);
  const hs = s.bodies.filter(b => b.alive && !b.parts.length && b.members.length);
  const [X, Y, C] = [hs[0]!, hs[1]!, hs[2]!];
  const land = bond(s, { about: 'land', a: X.id, cell: X.home, basis: 'vow', strength: 2 });
  handOver(s, X, Y, 1);
  assert.equal(land.a, X.id, 'a vow passed by inheritance');
  X.store = X.store.map(() => 0);
  const debt = bond(s, { about: 'act', a: X.id, b: C.id, kind: 0, q: 50, due: s.t, basis: 'word' });
  bond(s, { about: 'bond', a: C.id, b: X.id, on: land.id, secures: debt.id, basis: 'word' });
  s.log = [];
  bind(s);
  assert.equal(land.a, X.id, 'a vow was forfeited');
  assert.equal(land.basis, 'vow');
});

test('force on holy ground is turned back, and logged', async () => {
  const { sheltered } = await import('../sim/util.ts');
  const s = found(3);
  const hs = s.bodies.filter(b => b.alive && !b.parts.length && b.members.length);
  const [A, T] = [hs[0]!, hs[1]!];
  s.cells[T.home]!.sanctity = 1;
  s.log = [];
  assert.ok(sheltered(s, A, T));
  assert.ok(s.log.some(r => r.k === 'sanctuary' && r.a === A.id && r.b === T.id));
  s.cells[T.home]!.sanctity = 0;
  assert.ok(!sheltered(s, A, T));
});

test('flipping a standing law within the year is caprice; on the roll, worse', async () => {
  const { openCourt, setLaw, inscribeLaw } = await import('../sim/court/court.ts');
  const s = found(3);
  const c = openCourt(s, 'cockpit');
  setLaw(s, 'movement', 'customary');
  assert.equal(c.caprice, 0, 'laying a law down the first time is no caprice');
  s.t += 10; setLaw(s, 'movement', 'free');
  assert.equal(c.caprice, 1);
  s.t += 60; setLaw(s, 'movement', 'customary');
  assert.equal(c.caprice, 1, 'changing a law after a year is no caprice');
  const lord = s.bodies.find(b => b.alive && b.rank === 'lord')!;
  inscribeLaw(s, 'movement'); s.t += 200; const sore = c.grief[lord.id] ?? 0; setLaw(s, 'movement', 'free');
  assert.equal(c.caprice, 4, 'undoing a law on the roll costs three');
  assert.ok((c.grief[lord.id] ?? 0) > sore, 'and the lords hold it against the Crown');
  assert.equal(c.legitimacy, 5, 'the Chancery keeps no score of it');
});

test('a stay of debts halts seizures and forfeits until its clerk is recalled', async () => {
  const { bond } = await import('../sim/util.ts');
  const { bind } = await import('../sim/processes/bind.ts');
  const { openCourt, postClerk, hear } = await import('../sim/court/court.ts');
  const s = found(3);
  const c = openCourt(s, 'cockpit');
  assert.ok(postClerk(s, 1, {kind: 'slot', slot: 'stay'}));
  assert.ok(!postClerk(s, 1, {kind: 'slot', slot: 'stay'}), 'an ordinance in force cannot be issued again');
  hear(s, []); s.t++; hear(s, []);
  const hs = s.bodies.filter(b => b.alive && !b.parts.length && b.members.length);
  const [X, C] = [hs[0]!, hs[1]!];
  X.store = X.store.map(() => 0);
  const land = bond(s, { about: 'land', a: X.id, cell: X.home, basis: 'grant', strength: 2 });
  const debt = bond(s, { about: 'act', a: X.id, b: C.id, kind: 0, q: 50, due: s.t, basis: 'word' });
  bond(s, { about: 'bond', a: C.id, b: X.id, on: land.id, secures: debt.id, basis: 'word' });
  for (let w = 0; w < 52; w++) { s.log = []; bind(s); s.t++; assert.equal(land.a, X.id, `ground forfeit in week ${w} of the stay`); }
  assert.ok(postClerk(s, 1, {kind: 'idle'}));
  debt.due = s.t; s.log = []; bind(s);
  assert.equal(land.a, C.id, 'once the stay ends the pledge is forfeit');
});

test('by the lord’s bushel, what a debtor cannot pay stays owing', async () => {
  const { bond, head } = await import('../sim/util.ts');
  const { bind } = await import('../sim/processes/bind.ts');
  const { openCourt, heardEverywhere } = await import('../sim/court/court.ts');
  const s = found(3);
  const c = openCourt(s, 'cockpit');
  c.policy.dials.measure = 'lords'; heardEverywhere(s);
  const hs = s.bodies.filter(b => b.alive && !b.parts.length && b.members.length);
  const [D, C] = [hs[0]!, hs[1]!];
  head(s, D)!.scruple = 0.95;
  D.store = D.store.map(() => 0); D.store[0] = 10;
  const debt = bond(s, { about: 'act', a: D.id, b: C.id, kind: 0, q: 10, due: s.t, basis: 'word' });
  s.log = [];
  bind(s);
  assert.equal(D.store[0], 0, 'the debtor pays all it has');
  assert.ok(Math.abs(debt.q - (11 - 10) / 1.1) < 1e-6, `a shortfall of ${(1 / 1.1).toFixed(3)} should stay owing, not ${debt.q}`);
});

test('removed spiritual statutes leave disputes to ordinary settlement', async () => {
  const { openCourt, lawOf } = await import('../sim/court/court.ts');
  const s = found(3);
  openCourt(s, 'cockpit');
  const p = (side: string) => ({ burdens: [], shapes: [], id: 0, t: 0, by: 0, against: 1, bond: -1, need: -1, rec: -1, shape: '', side, reason: 'none', speaksFor: 1, waited: 0, urgency: 0 }) as never;
  assert.equal(lawOf(s, p('mortmain')), null);
  assert.equal(lawOf(s, p('shrine')), null);
  assert.equal(lawOf(s, p('heresy')), null);
});

test('sanctuary expires from first refuge even when force is attempted again', async () => {
  const { openCourt } = await import('../sim/court/court.ts');
  const { sheltered } = await import('../sim/util.ts');
  const s = found(3), c = openCourt(s, 'cockpit');
  const [actor, target] = s.bodies;
  s.cells[target!.home]!.sanctity = 100;
  c.policy.dials.sanctuaryTerm = 6;
  assert.ok(sheltered(s, actor!, target!));
  s.t += 5;
  assert.ok(sheltered(s, actor!, target!));
  s.t++;
  assert.equal(sheltered(s, actor!, target!), false);
  c.policy.dials.sanctuaryTerm = -1;
  assert.ok(sheltered(s, actor!, target!));
  c.policy.dials.sanctuaryTerm = 0;
  assert.equal(sheltered(s, actor!, target!), false);
});

test('posted clerks keep four weekly accounts and start a fresh record on reassignment', async () => {
  const { openCourt, postClerk, hear } = await import('../sim/court/court.ts');
  const s = found(3), c = openCourt(s, 'cockpit'), clerk = c.clerks![0]!;
  assert.ok(postClerk(s, clerk.id, {kind: 'slot', slot: 'eyre'}));
  hear(s, []);
  assert.equal(clerk.reports?.length, 0);
  for (let i = 0; i < 6; i++) { s.t++; hear(s, []); }
  assert.deepEqual(clerk.reports?.map(r => r.week), [s.t-3, s.t-2, s.t-1, s.t]);
  assert.match(clerk.reports![3]!.text, /circuit/);
  assert.ok(postClerk(s, clerk.id, {kind: 'idle'}));
  assert.equal(clerk.reports?.length, 0);
});

test('the Chancery keeps no store: nothing is levied, and fines wait with the bailiffs for the quarter day', async () => {
  const { openCourt, hear, toCrown } = await import('../sim/court/court.ts');
  const { KINDS } = await import('../sim/tables.ts');
  const s = found(3), c = openCourt(s, 'cockpit'), gk = KINDS.findIndex(k => k.id === 'grain');
  const sum = () => c.store.reduce((a, b) => a + b, 0);
  assert.equal(sum(), 0);
  assert.equal(c.policy.dials.grainShare, 0);
  s.t = 1; hear(s, []);
  const held = () => s.bodies.reduce((a, b) => a + (b.alive ? b.store[gk]! : 0), 0), before = held();
  toCrown(s, gk, 50, 'a fine');
  for (s.t = 2; s.t < 13; s.t++) hear(s, []);
  assert.ok(sum() > 0 && sum() <= 50, 'before the quarter day the fine lies with the bailiffs, spoiling');
  assert.equal(held(), before, 'and no house has had any of it');
  const lying = sum();
  hear(s, []);
  assert.equal(sum(), 0, 'on the quarter day it goes out');
  assert.ok(held() > before && held() - before <= lying + 1e-6);
  assert.equal(c.tallies ?? 0, 0);
});

test('the Crown’s word travels: a place far from the seat lives under the old law for longer', async () => {
  const { openCourt, hear, setLaw, statute, wordFar } = await import('../sim/court/court.ts');
  const { P } = await import('../sim/tables.ts');
  const s = found(3), c = openCourt(s, 'cockpit'), seat = c.seat!;
  const far = s.cells.map((_, i) => i).sort((a, b) => wordFar(s, b) - wordFar(s, a))[0]!, d = wordFar(s, far);
  assert.ok(d >= 3);
  setLaw(s, 'waters', 'stinted'); hear(s, []);
  s.t++;
  assert.equal(statute(s, 'waters', seat), 'stinted', 'the seat knows within the week');
  assert.equal(statute(s, 'waters', far), 'free', 'the far corner does not yet');
  s.t += P.wordPace * d;
  assert.equal(statute(s, 'waters', far), 'stinted', 'and does once the word has had time to travel');
  assert.ok(c.clerks!.length > 0);
  s.t -= P.wordPace * d; c.clerks![0]!.target = { kind: 'cell', cell: far, posture: 'peace' }; c.clerks![0]!.transit = 0;
  assert.equal(statute(s, 'waters', far), 'stinted', 'a clerk posted there carries it');
});

test('a retired wardenship cannot spend a writ or settle grievance', async () => {
  const { openCourt, actOn } = await import('../sim/court/court.ts');
  const s = found(3), c = openCourt(s, 'cockpit');
  const lord = s.bodies.find(b => b.alive && b.rank === 'lord')!;
  c.grief[lord.id] = 3;
  assert.equal(actOn(s, lord.id, 'warden'),false);
  assert.equal(c.grief[lord.id],3);
});

test('scruple gates evasion and active enforcement deters marginal households', async () => {
  const { openCourt, obeys } = await import('../sim/court/court.ts');
  const { head } = await import('../sim/util.ts');
  const s = found(3), c = openCourt(s, 'cockpit');
  const b = s.bodies.find(b => head(s, b))!, h = head(s, b)!;
  c.policy.dials.bailiff = 'regular';
  h.scruple = 0.5;
  assert.ok(obeys(s, b, b.home));
  h.scruple = 0.35;
  assert.equal(obeys(s, b, b.home), false);
  c.policy.dials.bailiff = 'strict';
  assert.ok(obeys(s, b, b.home));
  h.scruple = 0.05;
  assert.equal(obeys(s, b, b.home), false);
});

test('royal charters validate geography, capacity, incumbency and revocation', async () => {
  const {openCourt, sealDesignation, revokeDesignation, inscribeDesignation, clearingBarred} = await import('../sim/court/court.ts');
  const {boardWater,neighbors,connected,designationAt} = await import('../sim/regions.ts');
  const s = found(43), c = openCourt(s,'cockpit'), wet = boardWater(s);
  const dry = s.cells.map((_,i)=>i).filter(i=>!wet.has(i));
  const a = dry.find(i => neighbors(s.side,i).filter(j=>!wet.has(j)).length >= 2)!;
  const [b, outside] = neighbors(s.side,a).filter(j=>!wet.has(j)) as [number,number];
  const seal = (cells: number[]) => sealDesignation(s,'forest',cells);
  assert.equal(connected(s.side,[s.side-1,s.side]),false);
  assert.equal(seal([a]),null);
  assert.equal(seal(dry.slice(0,13)),null);
  assert.equal(seal([a,a]),null);
  assert.equal(seal([a,dry.find(i=>i!==a && !neighbors(s.side,a).includes(i))!]),null);
  const water = [...wet][0]!;
  assert.equal(seal([water,neighbors(s.side,water)[0]!]),null);
  const forest = seal([a,b])!;
  assert.ok(forest);
  assert.equal(seal([a,outside]),null);
  assert.equal(clearingBarred(s,b,b),true);
  assert.equal(clearingBarred(s,outside,outside),false);
  const restored: State = JSON.parse(JSON.stringify(s));
  assert.deepEqual(designationAt(restored,b),forest);
  assert.ok(inscribeDesignation(s,forest.id));
  s.t += 53;
  assert.ok(revokeDesignation(s,forest.id));
  assert.equal(c.caprice,3);
  assert.ok(s.bodies.some(x => x.alive && x.rank === 'lord' && (c.grief[x.id] ?? 0) > 0), 'the lords hold a revoked charter against the Crown');
  assert.equal(designationAt(s,b),null);
});

test('only a royal forest can be chartered', async () => {
  const {openCourt,sealDesignation} = await import('../sim/court/court.ts');
  const s = found(43); openCourt(s,'cockpit');
  for (const kind of ['liberty','march','pale','glebe'] as const) assert.equal(sealDesignation(s,kind,[1,2]),null);
});

test('every selectable statute has an explanation in a current section', async () => {
  const { STATUTES, STATUTE_PARTS } = await import('../sim/court/court.ts');
  assert.deepEqual(Object.keys(STATUTE_PARTS).map(part => STATUTES.filter(r => r.part === part).length), [6,2,2]);
  for (const row of STATUTES) {
    assert.ok(row.effects[row.none]);
    for (const [val] of row.options) assert.ok(row.effects[val], row.key + '/' + val);
  }
});

test('statute counters record enforcement, ignore a weak Crown and roll once per year', async () => {
  const { openCourt, setLaw, hitStatute, rollStatuteYear, workBarred, heardEverywhere } = await import('../sim/court/court.ts');
  const { Rc, Kn } = await import('../sim/tables.ts');
  const { head } = await import('../sim/util.ts');
  const s = found(3), c = openCourt(s,'cockpit'), p = c.policy;
  const b = s.bodies.find(x=>x.alive && !x.rank && head(s,x))!;
  head(s,b)!.scruple = 1;
  const recipe = Rc.find(r=>r.to.length)!;
  s.cells[b.home]!.soil = .05;
  setLaw(s,'rest','rest'); heardEverywhere(s);
  assert.ok(workBarred(s,b,b.home,recipe));
  assert.equal(p.statuteHits.rest,1);
  p.weak = true;
  hitStatute(s,'rest');
  p.weak = false;
  s.t=52;
  rollStatuteYear(s);
  assert.deepEqual(p.statuteHitsPrev,{rest:1});
  assert.deepEqual(p.statuteHits,{});
  hitStatute(s,'waters',2);
  rollStatuteYear(s);
  assert.deepEqual(p.statuteHits,{waters:2});
});

test('nothing replenishes itself: worn soil stays worn, and a stripped stock grows back from its breeding stock', async () => {
  const { grow } = await import('../sim/processes/grow.ts');
  const { P, St } = await import('../sim/tables.ts');
  const herd = St.findIndex(r => r.dung), shoal = St.findIndex(r => r.id === 'shoal');
  const stripped = (bred: boolean): [number, number, number] => {
    const s = found(3);
    for (const c of s.cells) {
      c.brood = c.stock.map((_, k) => (k === shoal && bred ? St[shoal]!.thin * 2 : k === shoal ? 0 : c.stock[k]!));
      c.stock[herd] = 0; c.stock[shoal] = 0;
    }
    const i = s.cells.findIndex(c => c.pot[shoal]! > 0), land = s.cells.findIndex(c => c.soil0 > 0.3);
    s.cells[land]!.soil = s.cells[land]!.soil0 * 0.5;
    const before = s.cells[land]!.soil, broodBefore = s.cells[i]!.brood![shoal]!;
    grow(s);
    return [s.cells[land]!.soil - before, s.cells[i]!.stock[shoal]!, s.cells[i]!.brood![shoal]! - broodBefore];
  };
  const [mend, fishBred, drift] = stripped(true), [, fishBare] = stripped(false);
  assert.ok(mend <= 0, 'worn soil with no herds on it does not mend');
  assert.ok(fishBred > 0 && fishBare === 0, `a shoal whose breeding stock is gone does not come back (${fishBare} against ${fishBred})`);
  assert.ok(drift < 0 && drift > -St[shoal]!.thin * 2 * P.broodRate * 1.01, 'and the breeding stock follows what stands, slowly');
});

test('a stinted forest spares any living stock run thin', async () => {
  const { head } = await import('../sim/util.ts');
  const { openCourt, setLaw, workBarred, heardEverywhere } = await import('../sim/court/court.ts');
  const { Rc, St } = await import('../sim/tables.ts');
  const s = found(3);
  openCourt(s, 'cockpit');
  const shoal = St.findIndex(r => r.id === 'shoal'), netting = Rc.find(r => r.from.some(([st]) => st === shoal))!;
  const cell = s.cells.findIndex(c => c.pot[shoal]! > 0), b = s.bodies.find(x => x.alive && !x.parts.length && x.members.length)!;
  head(s, b)!.scruple = 0.9;
  s.cells[cell]!.stock[shoal] = St[shoal]!.thin / 2;
  assert.ok(!workBarred(s, b, cell, netting), 'with no assize laid down, a thin shoal may be fished');
  setLaw(s,'woods','stinted'); heardEverywhere(s);
  assert.ok(!workBarred(s,b,cell,netting));
  setLaw(s, 'waters', 'stinted'); heardEverywhere(s);
  assert.ok(workBarred(s, b, cell, netting), 'under a stinted forest it may not');
  s.cells[cell]!.stock[shoal] = St[shoal]!.thin * 2;
  assert.ok(!workBarred(s, b, cell, netting), 'a shoal standing well may');
});

test('a peace posting covers both traders only after arrival; grievance slows word outside the seat', async () => {
  const {openCourt,peaceBetween,wordFar,clerkRegion} = await import('../sim/court/court.ts');
  const {P} = await import('../sim/tables.ts');
  const s = found(43), c = openCourt(s,'cockpit'), lord = s.bodies.find(b=>b.rank==='lord')!;
  const cell = lord.home, other = clerkRegion(s.side,cell).find(i=>i!==cell)!;
  c.seat = cell === 0 ? s.cells.length-1 : 0;
  const normal = wordFar(s,cell);
  c.grief[lord.id] = P.aggrieved;
  assert.ok(wordFar(s,cell)>normal);
  const clerk = c.clerks![0]!;
  clerk.target = {kind:'cell',cell,posture:'peace'}; clerk.transit = 1;
  assert.equal(peaceBetween(s,cell,other),false);
  clerk.transit = 0;
  assert.ok(peaceBetween(s,cell,other));
  assert.equal(wordFar(s,cell),0);
  assert.equal(peaceBetween(s,cell,-1),false);
});

test('a free tenant who actually departs leaves its manor and the lord remembers', async () => {
  const {openCourt,setLaw,heardEverywhere} = await import('../sim/court/court.ts');
  const {move} = await import('../sim/processes/move.ts');
  const s = found(43), c = openCourt(s,'cockpit');
  const manor = s.bonds.find(b=>b.way==='manor')!, tenant = s.bodies[manor.a]!;
  setLaw(s,'movement','free'); heardEverywhere(s);
  assert.equal(c.grief[manor.b] ?? 0,0);
  tenant.goto = (tenant.home+1)%s.cells.length;
  move(s,s);
  assert.ok((c.grief[manor.b] ?? 0)>0);
  assert.ok(!s.bonds.includes(manor));
});

test('one credit law carries independent bans and the maturity of new loans', async () => {
  const {openCourt,setLaw,creditValue,creditTerm,heardEverywhere,statute} = await import('../sim/court/court.ts');
  const s = found(43); openCourt(s,'cockpit');
  setLaw(s,'credit',creditValue(['spoken','pledges'],26)); heardEverywhere(s);
  assert.equal(creditTerm(s,0),26);
  assert.equal(statute(s,'credit',0),'pledges+spoken@26');
});

test('older saves migrate the seat and travelling proclamations independently', async () => {
  const {openCourt,migrateBoard} = await import('../sim/court/court.ts');
  const s = found(43), c = openCourt(s,'cockpit'), pol=c.policy;
  for (const word of [pol,...pol.sealed!]) {
    Reflect.deleteProperty(word.laws,'woods');
    word.laws.deferred='banned'; word.lawSetAt.deferred=5;
    word.laws.tithe='capped'; word.lawSetAt.tithe=2;
  }
  pol.dials.debtTerm=26;
  migrateBoard(s);
  assert.equal(pol.laws.credit,'deferred@26');
  assert.equal(pol.sealed![0]!.laws.credit,'deferred@52');
  assert.equal(pol.laws.tithe,'0.05');
  const once=JSON.stringify(pol); migrateBoard(s); assert.equal(JSON.stringify(pol),once);
});

test('the watcher changes nothing, and the flows it reads balance', async () => {
  const { advance } = await import('../sim/step.ts');
  const { Flows, total, HOLDERS } = await import('../readers/flows.ts');
  const a = found(5), b = found(5), F = new Flows(200);
  const grain = (g: Record<string, number>): number => HOLDERS.reduce((x, h) => x + g[h]!, 0);
  F.open(b); F.listen(b); advance(b); F.close(b); advance(a);
  for (let w = 1; w < 120; w++) {
    advance(a);
    F.open(b); F.listen(b); advance(b); F.close(b);
    assert.equal(JSON.stringify(b), JSON.stringify(a), `week ${w}: watching changed the realm`);
  }
  for (let i = 1; i < F.weeks.length; i++) {
    const prev = F.weeks[i - 1]!, w = F.weeks[i]!, f = total([w]).f, g = (k: string): number => f[k] ?? 0;
    const field = prev.standing + g('grew') + g('sown') - g('reaped') - g('frost') - g('blight') - g('field flood');
    assert.ok(Math.abs(field - w.standing) < 1e-6 * Math.max(1, w.standing), `week ${w.t}: the field does not balance`);
    const store = grain(prev.grain) - g('sown') + g('reaped') - g('eaten grain') - g('spoiled grain') - g('brewed') - g('store flood grain') - g('vermin grain');
    assert.ok(Math.abs(store - grain(w.grain)) < 1e-6 * Math.max(1, grain(w.grain)), `week ${w.t}: the grain stores do not balance`);
  }
});
