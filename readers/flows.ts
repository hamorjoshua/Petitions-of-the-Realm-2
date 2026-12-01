// The flows: what moved through the realm each week, read through the watcher the rules report to.
// It weighs stores and standing crops at the edges of each process, and counts what the rules tap out
// (dues, boon-work, frost, pests, what is eaten and what spoils). It changes nothing in the state.
// This file is a reader: it may name things; the rules may not.

import { KINDS, RECIPES, STOCKS } from '../sim/tables.ts';
import { tBar } from '../sim/processes/sky.ts';
import { watcher } from '../sim/util.ts';
import { weekOf, type State } from '../sim/types.ts';

export const HOLDERS = ['commons', 'lords', 'priests', 'bailiffs', 'crown'] as const;
export type Holder = (typeof HOLDERS)[number];

const K = (id: string): number => KINDS.findIndex(k => k.id === id);
const S = (id: string): number => STOCKS.findIndex(k => k.id === id);
const R = (id: string): number => RECIPES.findIndex(r => r.id === id);
export const GRAIN = K('grain'), CORN = S('corn'), BLIGHT = S('blight');
const FISH = K('haul'), MEAT = K('meat');
const REAP = R('reaping'), BREW = R('brewing'), NET = R('netting'), CULL = R('culling');
/** What a unit of each kind is worth as food: grain is the measure. */
export const FOOD = KINDS.map(k => k.serves?.food ?? 0);

/** What kind of work each way of making is, as the player sees the week divided. */
export const WORK: Record<string, string> = {
  sowing: 'field', reaping: 'field', netting: 'waters', felling: 'woods', culling: 'herds', digging: 'crafts', panning: 'crafts',
  forging: 'crafts', wrighting: 'crafts', weaving: 'crafts', salting: 'crafts', smoking: 'crafts', brewing: 'crafts', raising: 'crafts', resting: 'rest',
};

export interface FlowWeek {
  t: number;
  souls: number;
  /** Days of work by way of making, done by common houses. */
  days: Record<string, number>;
  /** Days worked by the houses of lords, priests and bailiffs, which includes what their tenants owe. */
  greatDays: Record<string, number>;
  /** Days of boon-work drawn from tenants by their lords. */
  boon: number;
  /** The week's flows, in units of grain (or of food, where named). */
  f: Record<string, number>;
  /** At the week's end: corn standing, grain held by each kind of holder, all food held, in grain's worth. */
  standing: number;
  grain: Record<Holder, number>;
  food: number;
}

const holderOf = (s: State, id: number): Holder => {
  const b = s.bodies[id];
  return !b ? 'commons' : b.rank === 'lord' ? 'lords' : b.rank === 'priest' ? 'priests' : b.rank === 'bailiff' ? 'bailiffs' : 'commons';
};

function weigh(s: State): { grain: Record<Holder, number>; food: number; standing: number } {
  const grain = { commons: 0, lords: 0, priests: 0, bailiffs: 0, crown: 0 } as Record<Holder, number>;
  let food = 0, standing = 0;
  for (const b of s.bodies) {
    if (!b.alive) continue;
    const h: Holder = b.rank === 'lord' ? 'lords' : b.rank === 'priest' ? 'priests' : b.rank === 'bailiff' ? 'bailiffs' : 'commons';
    grain[h] += b.store[GRAIN]!;
    for (let k = 0; k < KINDS.length; k++) food += b.store[k]! * FOOD[k]!;
  }
  if (s.court) { grain.crown += s.court.store[GRAIN] ?? 0; for (let k = 0; k < KINDS.length; k++) food += (s.court.store[k] ?? 0) * FOOD[k]!; }
  for (const c of s.cells) standing += c.stock[CORN]!;
  return { grain, food, standing };
}

export class Flows {
  weeks: FlowWeek[] = [];
  private cur: FlowWeek | null = null;
  private mark = { standing: 0, total: 0 };
  private keep: number;
  private courtFrom: Record<Holder, number> | null = null;

  constructor(keep = 156) { this.keep = keep; }

  /** Begin a week, before the court sits. */
  open(s: State): void {
    const w0 = weigh(s);
    this.cur = { t: s.t, souls: 0, days: {}, greatDays: {}, boon: 0, f: {}, standing: 0, grain: w0.grain, food: 0 };
    this.courtFrom = { ...w0.grain };
  }

  private add(k: string, q: number): void { if (this.cur && q) this.cur.f[k] = (this.cur.f[k] ?? 0) + q; }

  /** Listen to the rules for the week to come. Call after the court has sat. */
  listen(s: State): void {
    if (!this.cur) this.open(s);
    const W = this.cur!, from = this.courtFrom ?? weigh(s).grain;
    // What the court moved between holders: relief, purveyance, seizures in dearth.
    const now = weigh(s).grain;
    for (const h of HOLDERS) { const d = now[h] - from[h]; if (d > 0) this.add(`court to ${h}`, d); else this.add(`court from ${h}`, -d); }
    watcher.tap = (what, a, b, kind, q) => {
      if (what === 'boon') { W.boon += q; return; }
      if (what === 'frost') { if (kind === CORN) this.add('frost', q); return; }
      if (what === 'prey') { if (kind === CORN) this.add('blight', q); return; }
      if (what === 'flood') { if (a < 0 && kind === CORN) this.add('field flood', q); else if (a >= 0) { this.add('store flood', q * FOOD[kind]!); if (kind === GRAIN) this.add('store flood grain', q); } return; }
      if (what === 'pest') { this.add('vermin', q * FOOD[kind]!); if (kind === GRAIN) this.add('vermin grain', q); return; }
      if (what === 'use') { if (kind === GRAIN) this.add('eaten grain', q); else if (FOOD[kind]) this.add('eaten other', q * FOOD[kind]!); return; }
      if (what === 'spoil') { if (kind === GRAIN) this.add('spoiled grain', q); else if (FOOD[kind]) this.add('spoiled other', q * FOOD[kind]!); return; }
      if (kind !== GRAIN) return;
      if (what === 'tithe') this.add('tithe', q);
      else if (what === 'crown') this.add('crown', q);
      else if (what === 'manor' || what === 'lease') this.add('rent', q);
      else if (what === 'right') this.add('right', q);
      else if (what === 'skim') this.add('crown', q);
      else if (what === 'hid') this.add('hidden', q);
    };
    watcher.after = (process, st) => {
      if (process === 'begin' || process === 'sky') { this.mark.standing = weigh(st).standing; return; }
      if (process === 'grow') {
        const now = weigh(st).standing;
        // Growth is what the field gained, with what frost and pests took added back.
        this.add('grew', now - this.mark.standing + (W.f['frost'] ?? 0) + (W.f['blight'] ?? 0));
        this.mark.standing = now;
        return;
      }
      if (process === 'make') {
        let reaped = 0;
        for (const r of st.log) {
          if ((r.k !== 'make' && r.k !== 'take') || r.kind2 < 0) continue;
          const id = RECIPES[r.kind2]!.id, great = holderOf(st, r.a) !== 'commons';
          const D = great ? W.greatDays : W.days;
          if (r.k === 'make') D[id] = (D[id] ?? 0) + r.q2;
          if (r.kind2 === REAP) { reaped += r.q; if (r.k === 'take') this.add('reaped from another’s ground', r.q); if (great) this.add(`reaped by ${holderOf(st, r.a)}`, r.q); }
          if (r.kind2 === BREW) this.add('brewed', (r.q * 2) / 3);
          if (r.kind2 === NET) this.add('fish', r.q * FOOD[FISH]!);
          if (r.kind2 === CULL) this.add('meat', r.q * FOOD[MEAT]!);
        }
        const now = weigh(st).standing;
        this.add('reaped', reaped);
        this.add('sown', now - this.mark.standing + reaped);
        this.mark.standing = now;
        return;
      }
      if (process === 'move') { this.mark.standing = weigh(st).standing; return; }
      if (process === 'gather') {
        for (const r of st.log) {
          if (r.k === 'keep' && r.kind === GRAIN && r.q > 0) this.add('repaid', r.q);
          else if (r.k === 'trade' && (r.kind === GRAIN || r.kind2 === GRAIN)) this.add('traded', r.kind === GRAIN ? r.q : r.q2);
          else if (r.k === 'give' && r.kind === GRAIN) this.add('given', r.q);
          else if (r.k === 'take' && r.kind === GRAIN && r.q > 0 && r.kind2 !== REAP) this.add('taken', r.q);
          else if (r.k === 'born') this.add('born', 1);
          else if (r.k === 'die') this.add(r.need >= 0 ? 'died of want' : r.cause >= 0 ? 'died of blows' : r.q < 2 ? 'died in infancy' : 'died of age', 1);
        }
      }
    };
  }

  /** Close the week, after the realm has lived it. */
  close(s: State): void {
    watcher.tap = null; watcher.after = null;
    const W = this.cur;
    if (!W) return;
    const w = weigh(s);
    W.souls = s.people.filter(p => p.alive).length;
    W.standing = w.standing; W.grain = w.grain; W.food = w.food;
    this.weeks.push(W);
    if (this.weeks.length > this.keep) this.weeks.splice(0, this.weeks.length - this.keep);
    this.cur = null;
  }

  /** The weeks from `from` up to but not including `to`. */
  span(from: number, to: number): FlowWeek[] { return this.weeks.filter(w => w.t >= from && w.t < to); }
}

/** Sum the flows and days of several weeks. */
export function total(weeks: FlowWeek[]): { f: Record<string, number>; days: Record<string, number>; greatDays: Record<string, number>; boon: number } {
  const f: Record<string, number> = {}, days: Record<string, number> = {}, greatDays: Record<string, number> = {};
  let boon = 0;
  for (const w of weeks) {
    for (const [k, v] of Object.entries(w.f)) f[k] = (f[k] ?? 0) + v;
    for (const [k, v] of Object.entries(w.days)) days[k] = (days[k] ?? 0) + v;
    for (const [k, v] of Object.entries(w.greatDays)) greatDays[k] = (greatDays[k] ?? 0) + v;
    boon += w.boon;
  }
  return { f, days, greatDays, boon };
}

/** The almanac: in which weeks of the year corn can grow, and in which the frost usually kills it, from the seasonal
 *  mean alone. It is what anyone who has lived a few years knows, and it does not look at the weather to come. */
export function almanac(s: State): { grows: boolean[]; frost: boolean[] } {
  const corn = STOCKS[CORN]!, high = s.cells.reduce((a, c) => a + c.high, 0) / s.cells.length;
  const grows: boolean[] = [], frost: boolean[] = [];
  for (let w = 0; w < 52; w++) { const t = tBar(high, w); grows.push(t >= corn.lo); frost.push(t < corn.kill); }
  return { grows, frost };
}
export const weekOfYear = (t: number): number => weekOf(t);
