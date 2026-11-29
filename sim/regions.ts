import type { Designation, State } from './types.ts';

export function neighbors(side: number, i: number): number[] {
  const out: number[] = [];
  if (i % side > 0) out.push(i - 1);
  if (i % side < side - 1) out.push(i + 1);
  if (i >= side) out.push(i - side);
  if (i + side < side * side) out.push(i + side);
  return out;
}

export function connected(side: number, cells: number[]): boolean {
  if (!cells.length) return true;
  const remaining = new Set(cells), queue = [cells[0]!];
  remaining.delete(queue[0]!);
  for (const i of queue) for (const j of neighbors(side, i)) if (remaining.delete(j)) queue.push(j);
  return remaining.size === 0;
}

// Charter creation and dissolution replace the array, invalidating the spatial index.
const indices = new WeakMap<Designation[], Map<number, Designation>>();
export function designationAt(s: State, cell: number): Designation | null {
  const list = s.court?.policy.designations;
  if (!list?.length) return null;
  let index = indices.get(list);
  if (!index) {
    index = new Map();
    for (const d of list) for (const i of d.cells) index.set(i, d);
    indices.set(list, index);
  }
  return index.get(cell) ?? null;
}

export function acrossPale(s: State, a: number, b: number): boolean {
  const from = designationAt(s, a), to = designationAt(s, b);
  return from !== to && (from?.kind === 'pale' || to?.kind === 'pale');
}

/** The same coastline for charter validation and the engraved board. Settled and chartered land stays dry. */
export function boardWater(s: State): Set<number> {
  const n = s.side, kept = new Set(s.bodies.filter(b => b.alive && (b.rank || (!b.parts.length && b.members.length))).map(b => b.home));
  kept.add(s.court?.seat ?? s.bodies.find(b => b.alive && b.rank === 'bailiff')?.home ?? Math.floor(s.cells.length / 2));
  for (const k of s.court?.clerks ?? []) if (k.target.kind === 'cell') kept.add(k.target.cell);
  const sorted = s.cells.map(c => c.high).sort((a,b) => a-b), shore = sorted[Math.floor((sorted.length-1)*.12)]!;
  const wet = new Set<number>(), basins: number[] = [];
  for (let ring = 0; ring <= 2; ring++) for (const [i,c] of s.cells.entries()) {
    if (kept.has(i) || c.works || c.shrine || designationAt(s,i)) continue;
    const x = i % n, y = Math.floor(i/n), depth = Math.min(x,y,n-1-x,n-1-y);
    if (Math.min(depth,2) !== ring) continue;
    if (!depth || (depth === 1 && c.high <= shore && neighbors(n,i).some(j => wet.has(j)))) wet.add(i);
    if (depth >= 2 && [-n-1,-n,1-n,-1,1,n-1,n,n+1].every(offset => s.cells[i+offset]!.high >= c.high)) basins.push(i);
  }
  for (const i of basins.sort((a,b) => s.cells[a]!.high-s.cells[b]!.high || a-b).slice(0,3)) wet.add(i);
  return wet;
}
