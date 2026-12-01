// The ledger: what moves through a realm each season, measured from outside the rules.
// It runs a small Chancery realm as the game does (no rulings, no settings touched) and, for each process in the
// week, weighs every store and every living stock on the land before and after. A store's change is split by who
// holds it: common houses, lords, priests, bailiffs, the Crown. Days of work come from the `make` record.
// This file is a reader: it may name things; the rules may not.
//
//   node harness/ledger.ts [years=6] [seed=1] [json]

import { found } from '../sim/found.ts';
import { sky } from '../sim/processes/sky.ts';
import { grow } from '../sim/processes/grow.ts';
import { make } from '../sim/processes/make.ts';
import { decay } from '../sim/processes/decay.ts';
import { move } from '../sim/processes/move.ts';
import { bind } from '../sim/processes/bind.ts';
import { choose } from '../sim/processes/choose.ts';
import { learn } from '../sim/processes/learn.ts';
import { attend, settle } from '../sim/processes/mind.ts';
import { sacred } from '../sim/processes/sacred.ts';
import { gather } from '../sim/processes/gather.ts';
import { kinOf } from '../sim/util.ts';
import { audience, hear, openCourt, rollStatuteYear } from '../sim/court/court.ts';
import { KINDS, P, RECIPES, STOCKS } from '../sim/tables.ts';
import type { State } from '../sim/types.ts';

const [y1, s1, fmt] = process.argv.slice(2);
const YEARS = Number(y1 ?? 6), SEED = Number(s1 ?? 1);
const HOLDERS = ['commons', 'lords', 'priests', 'bailiffs', 'crown'] as const;
type Holder = (typeof HOLDERS)[number];

/** Every store, by holder and kind, and every living stock on the land, by kind. */
function weigh(s: State): { store: Record<Holder, number[]>; land: number[]; souls: number } {
  const store = Object.fromEntries(HOLDERS.map(h => [h, KINDS.map(() => 0)])) as Record<Holder, number[]>;
  for (const b of s.bodies) {
    if (!b.alive) continue;
    const h: Holder = b.rank === 'lord' ? 'lords' : b.rank === 'priest' ? 'priests' : b.rank === 'bailiff' ? 'bailiffs' : 'commons';
    for (let k = 0; k < KINDS.length; k++) store[h][k]! += b.store[k]!;
  }
  if (s.court) for (let k = 0; k < KINDS.length; k++) store.crown[k]! += s.court.store[k] ?? 0;
  const land = STOCKS.map(() => 0);
  for (const c of s.cells) for (let k = 0; k < STOCKS.length; k++) land[k]! += c.stock[k] ?? 0;
  return { store, land, souls: s.people.filter(p => p.alive).length };
}

type Phase = [string, (s: State, kin: ReturnType<typeof kinOf>) => void];
const PHASES: Phase[] = [
  ['court', s => hear(s, [])],
  ['sky', s => sky(s, s)], ['grow', s => grow(s)], ['make', s => make(s)], ['decay', s => decay(s)], ['move', s => move(s, s)],
  ['bind', s => bind(s)], ['attend', s => attend(s)], ['choose', s => choose(s)], ['learn', s => learn(s)], ['sacred', s => sacred(s)],
  ['settle', s => settle(s)], ['gather', (s, kin) => gather(kin, s)],
];

// season → phase → line → amount. A line is "store:holder:kind" or "land:stock".
type Book = Record<string, Record<string, Record<string, number>>>;
const book: Book = {};
const days: Record<string, Record<string, number>> = {};
const souls: Record<string, number> = {};
const weekly: number[] = [];
// The grain account, by season: each line a flow, reckoned as described beside it.
const grain: Record<string, Record<string, number>> = {};
const GK = KINDS.findIndex(k => k.id === 'grain'), CORN = STOCKS.findIndex(k => k.id === 'corn');
const REAP = RECIPES.findIndex(r => r.id === 'reaping'), BREW = RECIPES.findIndex(r => r.id === 'brewing');
const holderOf = (s: State, id: number): Holder => { const b = s.bodies[id]; return !b ? 'commons' : b.rank === 'lord' ? 'lords' : b.rank === 'priest' ? 'priests' : b.rank === 'bailiff' ? 'bailiffs' : 'commons'; };
const SEASONS = ['winter', 'spring', 'summer', 'autumn'];
const seasonOf = (t: number): string => `Y${Math.floor((t + 4) / 52) + 1} ${SEASONS[Math.floor((((t % 52) + 52 + 4) % 52) / 13)]}`;

let s = found(SEED, 0, P.side, P.souls);
openCourt(s, 'cockpit');
audience(s);
s.log = [];
const t0 = Date.now();
for (let w = 0; w < YEARS * 52; w++) {
  const key = seasonOf(s.t), B = (book[key] ??= {}), D = (days[key] ??= {});
  let kin = kinOf(s);
  let before = weigh(s);
  const G = (grain[key] ??= {}), add = (k: string, v: number): void => { if (v) G[k] = (G[k] ?? 0) + v; };
  const sumG = (w: ReturnType<typeof weigh>): number => HOLDERS.reduce((a, h) => a + w.store[h][GK]!, 0);
  if (!('opening store' in G)) { G['opening store'] = sumG(before); G['opening standing corn'] = before.land[CORN]!; }
  for (const [name, run] of PHASES) {
    run(s, kin);
    if (name === 'court') kin = kinOf(s); // the week proper takes its snapshot after the court has sat, as `advance` does
    const after = weigh(s), L = (B[name] ??= {});
    const dCorn = after.land[CORN]! - before.land[CORN]!, dStore = sumG(after) - sumG(before);
    if (name === 'grow') { add(dCorn >= 0 ? 'corn grew in the field' : 'corn lost in the field (cold, blight, water)', dCorn); add('stores eaten by vermin', dStore); }
    if (name === 'make') {
      let reaped = 0, brewed = 0; const own: Record<string, number> = {};
      for (const r of s.log) if (r.k === 'make' || r.k === 'take') {
        if (r.kind2 === REAP) { reaped += r.q; own[holderOf(s, r.a)] = (own[holderOf(s, r.a)] ?? 0) + r.q; }
        if (r.kind2 === BREW) brewed += (r.q * 2) / 3;
      }
      const sown = dCorn + reaped;
      add('sown (stores to field)', sown); add('reaped (field to stores)', reaped); add('brewed into ale', brewed);
      for (const h of HOLDERS) {
        if (h === 'commons') continue;
        const d = after.store[h][GK]! - before.store[h][GK]!;
        add(`reaped by ${h} themselves`, own[h] ?? 0);
        add(`dues at harvest to ${h} (residual)`, d - (own[h] ?? 0));
      }
    }
    if (name === 'decay') add('eaten and spoiled', dStore);
    if (name === 'move') add('stores carried off (flood, moving)', dStore);
    if (name === 'bind' || name === 'choose' || name === 'gather' || name === 'court') {
      for (const h of HOLDERS) { const d = after.store[h][GK]! - before.store[h][GK]!; if (d > 0) add(`${name}: into ${h}`, d); else add(`${name}: out of ${h}`, d); }
      add(`${name}: net change to all stores`, dStore);
    }
    if (!['grow', 'make', 'decay', 'move', 'bind', 'choose', 'gather', 'court'].includes(name)) add(`${name}: net change to all stores`, dStore);
    for (const h of HOLDERS) for (let k = 0; k < KINDS.length; k++) {
      const d = after.store[h][k]! - before.store[h][k]!;
      if (Math.abs(d) > 1e-9) L[`store:${h}:${KINDS[k]!.id}`] = (L[`store:${h}:${KINDS[k]!.id}`] ?? 0) + d;
    }
    for (let k = 0; k < STOCKS.length; k++) {
      const d = after.land[k]! - before.land[k]!;
      if (Math.abs(d) > 1e-9) L[`land:${STOCKS[k]!.id}`] = (L[`land:${STOCKS[k]!.id}`] ?? 0) + d;
    }
    before = after;
  }
  G['closing store'] = sumG(before); G['closing standing corn'] = before.land[CORN]!;
  for (const r of s.log) if ((r.k === 'trade') && (r.kind === GK || r.kind2 === GK)) add('choose: grain traded (by record)', r.kind === GK ? r.q : r.q2);
  for (const r of s.log) if ((r.k === 'give' || r.k === 'take' || r.k === 'keep') && r.kind === GK) add(`records: grain ${r.k} (by record)`, r.q);
  for (const r of s.log) if (r.k === 'make' && r.kind2 >= 0) D[RECIPES[r.kind2]!.id] = (D[RECIPES[r.kind2]!.id] ?? 0) + r.q2;
  s.log = [];
  s.t++;
  if (s.t % 52 === 0) rollStatuteYear(s);
  souls[key] = before.souls;
  weekly.push(before.souls);
  if (!before.souls) break;
}

if (fmt === 'json') console.log(JSON.stringify({ book, days, souls, weekly, grain }));
else {
  for (const key of Object.keys(book)) {
    console.log(`\n${key} · ${souls[key]} souls`);
    for (const [ph, L] of Object.entries(book[key]!)) {
      const lines = Object.entries(L).filter(([, v]) => Math.abs(v) >= 1).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
      if (lines.length) console.log(`  ${ph.padEnd(7)} ${lines.map(([k, v]) => `${k.replace('store:', '').replace('land:', 'land ')} ${v > 0 ? '+' : ''}${Math.round(v)}`).join(' · ')}`);
    }
    const d = Object.entries(days[key] ?? {}).sort((a, b) => b[1] - a[1]);
    console.log(`  days    ${d.map(([k, v]) => `${k} ${Math.round(v)}`).join(' · ')}`);
  }
  console.log(`\n${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
