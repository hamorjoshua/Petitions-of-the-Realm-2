import { rollStatuteYear } from './court/court.ts';
// The week. The same processes in the same order, every week. The step is a pure function:
// the state it is given is never touched, and the same seed always gives the same realm.

import { sky } from './processes/sky.ts';
import { grow } from './processes/grow.ts';
import { make } from './processes/make.ts';
import { decay } from './processes/decay.ts';
import { move } from './processes/move.ts';
import { bind } from './processes/bind.ts';
import { choose } from './processes/choose.ts';
import { gather } from './processes/gather.ts';
import { learn } from './processes/learn.ts';
import { attend, settle } from './processes/mind.ts';
import { sacred } from './processes/sacred.ts';
import { kinOf, watcher } from './util.ts';
import type { State } from './types.ts';

/** One week, lived in place. The state given is changed and returned. */
export function advance(s: State, keepLog = false): State {
  const kinBefore = kinOf(s);
  // With a court, the week's record already holds the hearings.
  if (!keepLog) s.log = [];
  const w = watcher.after, after = (p: string): void => { if (w) w(p, s); };
  after('begin');
  sky(s, s); after('sky');          // the forcing
  grow(s); after('grow');
  make(s); after('make');
  decay(s); after('decay');
  move(s, s); after('move');
  bind(s); after('bind');
  attend(s); after('attend');       // each hearth takes up the mind of the one who speaks for it
  choose(s); after('choose');
  learn(s); after('learn');         // beliefs are made, told and forgotten
  sacred(s); after('sacred');       // holiness, stain, shrines and creeds
  settle(s); after('settle');       // what was learned is kept by people
  gather(kinBefore, s); after('gather');  // bodies form and dissolve
  s.t++;
  if (s.t % 52 === 0) rollStatuteYear(s);
  return s;
}

/** One week as a pure function: the state it is given is never touched. */
export function step(prev: State): State {
  const { log: _log, ...rest } = prev;
  const s = structuredClone(rest) as State;
  return advance(s);
}
