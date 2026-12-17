import type {
  Neighborhood,
  ReachabilityMatrix,
  RoadEdge,
  Shelter,
} from '@/engine/types';
import { clamp } from '@/lib/utils';

export function getWeatherTravelMultiplier(snowfallCm: number, windKmh: number): number {
  const snowFactor = clamp(snowfallCm, 0, 60) * 0.025;
  const windFactor = Math.max(0, windKmh - 20) * 0.005;
  return Math.round((1 + snowFactor + windFactor) * 1000) / 1000;
}

export function getMaxSafeTravelMinutes(snowfallCm: number, windKmh: number): number {
  const snowPenalty = clamp(snowfallCm, 0, 60) * 0.25;
  const windPenalty = Math.max(0, windKmh - 25) * 0.05;
  return Math.round(clamp(22 - snowPenalty - windPenalty, 11, 24) * 10) / 10;
}

interface AdjEntry {
  to: string;
  roadId: string;
  weight: number;
}

export function computeReachabilityMatrix(params: {
  neighborhoods: Neighborhood[];
  shelters: Shelter[];
  roads: RoadEdge[];
  closedRoadIds: string[];
  snowfallCm: number;
  windKmh: number;
}): ReachabilityMatrix {
  const closedSet = new Set(params.closedRoadIds);
  const multiplier = getWeatherTravelMultiplier(params.snowfallCm, params.windKmh);
  const maxSafeMinutes = getMaxSafeTravelMinutes(params.snowfallCm, params.windKmh);

  const adjacency = new Map<string, AdjEntry[]>();
  const ensureNode = (id: string) => {
    if (!adjacency.has(id)) adjacency.set(id, []);
  };
  for (const n of params.neighborhoods) ensureNode(n.id);
  for (const s of params.shelters) ensureNode(s.id);

  for (const road of params.roads) {
    if (closedSet.has(road.id)) continue;
    ensureNode(road.from);
    ensureNode(road.to);
    const weight = road.baseMinutes * multiplier;
    adjacency.get(road.from)!.push({ to: road.to, roadId: road.id, weight });
    adjacency.get(road.to)!.push({ to: road.from, roadId: road.id, weight });
  }

  const matrix: ReachabilityMatrix = {};

  for (const neighborhood of params.neighborhoods) {
    const dist = new Map<string, number>();
    const prevNode = new Map<string, string>();
    const prevRoad = new Map<string, string>();
    const visited = new Set<string>();

    for (const nodeId of adjacency.keys()) {
      dist.set(nodeId, Infinity);
    }
    dist.set(neighborhood.id, 0);

    // Classic Dijkstra over small city graph (13 nodes)
    while (visited.size < adjacency.size) {
      let current: string | null = null;
      let bestDist = Infinity;
      for (const [nodeId, d] of dist.entries()) {
        if (!visited.has(nodeId) && d < bestDist) {
          bestDist = d;
          current = nodeId;
        }
      }
      if (current === null || !Number.isFinite(bestDist)) break;
      visited.add(current);

      const neighbors = adjacency.get(current) ?? [];
      for (const edge of neighbors) {
        if (visited.has(edge.to)) continue;
        const candidate = bestDist + edge.weight;
        if (candidate < (dist.get(edge.to) ?? Infinity)) {
          dist.set(edge.to, candidate);
          prevNode.set(edge.to, current);
          prevRoad.set(edge.to, edge.roadId);
        }
      }
    }

    matrix[neighborhood.id] = {};
    for (const shelter of params.shelters) {
      const rawDist = dist.get(shelter.id) ?? Infinity;
      if (!Number.isFinite(rawDist)) {
        matrix[neighborhood.id][shelter.id] = {
          reachable: false,
          travelMinutes: Infinity,
          pathRoadIds: [],
        };
        continue;
      }

      const travelMinutes = Math.round(rawDist * 10) / 10;
      const pathRoadIds: string[] = [];
      let trace: string | undefined = shelter.id;
      while (trace && trace !== neighborhood.id) {
        const rId = prevRoad.get(trace);
        if (rId) pathRoadIds.unshift(rId);
        trace = prevNode.get(trace);
      }

      matrix[neighborhood.id][shelter.id] = {
        reachable: travelMinutes <= maxSafeMinutes,
        travelMinutes,
        pathRoadIds,
      };
    }
  }

  return matrix;
}
