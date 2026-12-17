import type { AllocationFlow, ReachabilityMatrix } from '@/engine/types';

interface FlowEdge {
  to: number;
  rev: number;
  cap: number;
  cost: number;
  origCap: number;
  neighborhoodId?: string;
  shelterId?: string;
  travelMinutes?: number;
}

export interface MaxFlowShelterCap {
  id: string;
  capacity: number;
}

export interface ShelterAllocationSolution {
  flows: AllocationFlow[];
  accommodatedByNeighborhood: Record<string, number>;
  occupiedByShelter: Record<string, number>;
  totalDemand: number;
  totalAccommodated: number;
  totalUnmet: number;
  coveragePercent: number;
  avgTravelMinutes: number;
}

/**
 * Min-Cost Max-Flow solver (Successive Shortest Augmenting Path via SPFA).
 * Strictly maximizes total residents accommodated first, then minimizes total travel time.
 */
export function solveShelterAllocation(params: {
  demands: Record<string, number>;
  shelters: MaxFlowShelterCap[];
  reachability: ReachabilityMatrix;
}): ShelterAllocationSolution {
  const neighborhoodIds = Object.keys(params.demands);
  const shelters = params.shelters;

  const accommodatedByNeighborhood: Record<string, number> = {};
  for (const nId of neighborhoodIds) {
    accommodatedByNeighborhood[nId] = 0;
  }
  const occupiedByShelter: Record<string, number> = {};
  for (const s of shelters) {
    occupiedByShelter[s.id] = 0;
  }

  const totalDemand = neighborhoodIds.reduce(
    (sum, id) => sum + Math.max(0, Math.round(params.demands[id] ?? 0)),
    0,
  );

  if (totalDemand === 0 || shelters.length === 0) {
    return {
      flows: [],
      accommodatedByNeighborhood,
      occupiedByShelter,
      totalDemand,
      totalAccommodated: 0,
      totalUnmet: totalDemand,
      coveragePercent: totalDemand === 0 ? 100 : 0,
      avgTravelMinutes: 0,
    };
  }

  const N = neighborhoodIds.length;
  const S = shelters.length;
  const SOURCE = 0;
  const SINK = N + S + 1;
  const nodeCount = SINK + 1;

  const graph: FlowEdge[][] = Array.from({ length: nodeCount }, () => []);

  const addEdge = (
    from: number,
    to: number,
    cap: number,
    cost: number,
    meta?: { neighborhoodId: string; shelterId: string; travelMinutes: number },
  ) => {
    const fwd: FlowEdge = {
      to,
      rev: graph[to].length,
      cap,
      cost,
      origCap: cap,
      ...meta,
    };
    const bwd: FlowEdge = {
      to: from,
      rev: graph[from].length,
      cap: 0,
      cost: -cost,
      origCap: 0,
    };
    graph[from].push(fwd);
    graph[to].push(bwd);
  };

  for (let i = 0; i < N; i++) {
    const nId = neighborhoodIds[i];
    const demand = Math.max(0, Math.round(params.demands[nId] ?? 0));
    if (demand > 0) {
      addEdge(SOURCE, 1 + i, demand, 0);
    }
  }

  for (let j = 0; j < S; j++) {
    const cap = Math.max(0, Math.round(shelters[j].capacity));
    if (cap > 0) {
      addEdge(1 + N + j, SINK, cap, 0);
    }
  }

  for (let i = 0; i < N; i++) {
    const nId = neighborhoodIds[i];
    const demand = Math.max(0, Math.round(params.demands[nId] ?? 0));
    if (demand <= 0) continue;

    for (let j = 0; j < S; j++) {
      const s = shelters[j];
      if (s.capacity <= 0) continue;
      const entry = params.reachability[nId]?.[s.id];
      if (entry?.reachable && Number.isFinite(entry.travelMinutes)) {
        const scaledCost = Math.round(entry.travelMinutes * 10);
        addEdge(1 + i, 1 + N + j, demand, scaledCost, {
          neighborhoodId: nId,
          shelterId: s.id,
          travelMinutes: entry.travelMinutes,
        });
      }
    }
  }

  // Successive Shortest Augmenting Path (SPFA)
  let totalAccommodated = 0;
  while (true) {
    const dist = new Array<number>(nodeCount).fill(Infinity);
    const parentNode = new Array<number>(nodeCount).fill(-1);
    const parentEdge = new Array<number>(nodeCount).fill(-1);
    const inQueue = new Array<boolean>(nodeCount).fill(false);

    const queue: number[] = [SOURCE];
    dist[SOURCE] = 0;
    inQueue[SOURCE] = true;

    for (let head = 0; head < queue.length; head++) {
      const u = queue[head];
      inQueue[u] = false;
      const edges = graph[u];
      for (let ei = 0; ei < edges.length; ei++) {
        const e = edges[ei];
        if (e.cap > 0 && dist[u] + e.cost < dist[e.to]) {
          dist[e.to] = dist[u] + e.cost;
          parentNode[e.to] = u;
          parentEdge[e.to] = ei;
          if (!inQueue[e.to]) {
            queue.push(e.to);
            inQueue[e.to] = true;
          }
        }
      }
    }

    if (!Number.isFinite(dist[SINK])) break;

    let push = Infinity;
    for (let v = SINK; v !== SOURCE; v = parentNode[v]) {
      const u = parentNode[v];
      const e = graph[u][parentEdge[v]];
      if (e.cap < push) push = e.cap;
    }

    for (let v = SINK; v !== SOURCE; v = parentNode[v]) {
      const u = parentNode[v];
      const ei = parentEdge[v];
      const e = graph[u][ei];
      e.cap -= push;
      graph[v][e.rev].cap += push;
    }

    totalAccommodated += push;
  }

  const flows: AllocationFlow[] = [];
  let weightedTravelSum = 0;

  for (let i = 0; i < N; i++) {
    for (const edge of graph[1 + i]) {
      if (edge.neighborhoodId && edge.shelterId && edge.origCap > edge.cap) {
        const sent = edge.origCap - edge.cap;
        const travelMinutes = edge.travelMinutes ?? 0;
        flows.push({
          neighborhoodId: edge.neighborhoodId,
          shelterId: edge.shelterId,
          residents: sent,
          travelMinutes,
        });
        accommodatedByNeighborhood[edge.neighborhoodId] += sent;
        occupiedByShelter[edge.shelterId] += sent;
        weightedTravelSum += sent * travelMinutes;
      }
    }
  }

  const totalUnmet = Math.max(0, totalDemand - totalAccommodated);
  const coveragePercent =
    totalDemand === 0
      ? 100
      : Math.round((totalAccommodated / totalDemand) * 1000) / 10;
  const avgTravelMinutes =
    totalAccommodated === 0
      ? 0
      : Math.round((weightedTravelSum / totalAccommodated) * 10) / 10;

  return {
    flows,
    accommodatedByNeighborhood,
    occupiedByShelter,
    totalDemand,
    totalAccommodated,
    totalUnmet,
    coveragePercent,
    avgTravelMinutes,
  };
}
