import type { ScenarioConfig } from '@/engine/types';

export const DEFAULT_SCENARIO_ID = 'last-generator';

const MIDNIGHT_FREEZE_CURVE: number[] = Array.from({ length: 25 }, (_, hour) => {
  if (hour <= 12) {
    return Math.round((-8 - (20 * hour) / 12) * 10) / 10;
  }
  return -28;
});

export const SCENARIOS: ScenarioConfig[] = [
  {
    id: 'last-generator',
    name: 'The Last Generator',
    tagline: 'One generator left. Two tempting facilities. One hidden road bottleneck.',
    difficulty: 'Standard',
    description:
      'It is 8:00 PM in Syracuse at −18°C. A blizzard has knocked out power across the city and closed three north-south crossings. With only one backup generator remaining, will the largest facility actually save the most people?',
    challengePrompt:
      'Deploy your single backup generator to maximize shelter coverage while I-81 North Viaduct, Salina St Bridge, and Lodi St Corridor remain snowed under.',
    initialHour: 12,
    weather: {
      mode: 'scenario',
      temperatureC: -18,
      windKmh: 45,
      snowfallCm: 24,
      alerts: [
        {
          id: 'sim-blizzard-1',
          event: 'Blizzard Warning (Simulated)',
          severity: 'Extreme',
          headline: 'Heavy lake-effect snow (24 cm) and 45 km/h gusts closing north-south elevated crossings.',
        },
      ],
      locationName: 'Syracuse, NY',
    },
    availableGenerators: 1,
    outageMultiplier: 1.0,
    neighborhoodOutages: {
      'north-ridge': 82,
      'lakefront-north': 76,
      eastwood: 48,
      'central-core': 66,
      westside: 34,
      'university-hill': 54,
      'south-valley': 56,
      'brighton-south': 48,
    },
    closedRoadIds: ['i81-north', 'salina-bridge', 'lodi-corridor'],
  },
  {
    id: 'great-blackout',
    name: 'The Great Blackout',
    tagline: 'Citywide grid collapse pushes every warming center toward saturation.',
    difficulty: 'Hard',
    description:
      'Substation icing knocks out 75–90% of power across all eight Syracuse districts simultaneously. Two mobile generators are available to stabilize the city over a 24-hour outage.',
    challengePrompt:
      'Select the optimal pair of standby facilities to minimize citywide unmet shelter demand as indoor temperatures plunge.',
    initialHour: 12,
    weather: {
      mode: 'scenario',
      temperatureC: -15,
      windKmh: 35,
      snowfallCm: 18,
      alerts: [
        {
          id: 'sim-blackout-1',
          event: 'Winter Storm Emergency (Simulated)',
          severity: 'Severe',
          headline: 'Widespread transmission icing causing prolonged multi-district power outages.',
        },
      ],
      locationName: 'Syracuse, NY',
    },
    availableGenerators: 2,
    outageMultiplier: 1.0,
    neighborhoodOutages: {
      'north-ridge': 88,
      'lakefront-north': 85,
      eastwood: 78,
      'central-core': 82,
      westside: 84,
      'university-hill': 76,
      'south-valley': 86,
      'brighton-south': 80,
    },
    closedRoadIds: ['salina-bridge'],
  },
  {
    id: 'frozen-roads',
    name: 'Frozen Roads',
    tagline: '36 cm lake-effect whiteout severs five major corridors.',
    difficulty: 'Hard',
    description:
      'Extreme drifting snow closes five key corridors across Syracuse, cutting safe travel distance and threatening to isolate outer neighborhoods from active warming centers.',
    challengePrompt:
      'Position your single backup generator where isolated residents can still reach shelter safely in whiteout conditions.',
    initialHour: 12,
    weather: {
      mode: 'scenario',
      temperatureC: -14,
      windKmh: 55,
      snowfallCm: 36,
      alerts: [
        {
          id: 'sim-frozen-1',
          event: 'Lake-Effect Snow Warning (Simulated)',
          severity: 'Extreme',
          headline: 'Whiteout conditions and 36 cm accumulation causing multiple arterial road closures.',
        },
      ],
      locationName: 'Syracuse, NY',
    },
    availableGenerators: 1,
    outageMultiplier: 1.0,
    neighborhoodOutages: {
      'north-ridge': 78,
      'lakefront-north': 72,
      eastwood: 80,
      'central-core': 60,
      westside: 76,
      'university-hill': 48,
      'south-valley': 54,
      'brighton-south': 50,
    },
    closedRoadIds: ['i81-north', 'salina-bridge', 'lodi-corridor', 'burnet-ave', 'onondaga-ave'],
  },
  {
    id: 'midnight-freeze',
    name: 'Midnight Freeze',
    tagline: 'Arctic front plunges temperatures from −8°C to −28°C overnight.',
    difficulty: 'Hard',
    description:
      'Conditions appear manageable at Hour 0, but an arctic front drops outdoor temperatures 20 degrees in 12 hours—rapidly accelerating indoor cooling in poorly insulated neighborhoods.',
    challengePrompt:
      'Scrub forward to see when poorly insulated districts cross critical cold thresholds and deploy 1 generator ahead of the surge.',
    initialHour: 12,
    weather: {
      mode: 'scenario',
      temperatureC: -28,
      windKmh: 40,
      snowfallCm: 20,
      hourlyTempCurve: MIDNIGHT_FREEZE_CURVE,
      alerts: [
        {
          id: 'sim-freeze-1',
          event: 'Extreme Cold Warning (Simulated)',
          severity: 'Extreme',
          headline: 'Rapid arctic air mass dropping temperatures to −28°C by midnight.',
        },
      ],
      locationName: 'Syracuse, NY',
    },
    availableGenerators: 1,
    outageMultiplier: 1.0,
    neighborhoodOutages: {
      'north-ridge': 76,
      'lakefront-north': 74,
      eastwood: 58,
      'central-core': 62,
      westside: 70,
      'university-hill': 45,
      'south-valley': 56,
      'brighton-south': 54,
    },
    closedRoadIds: ['i81-north', 'lodi-corridor'],
  },
  {
    id: 'shelter-overload',
    name: 'Shelter Overload',
    tagline: 'Southside Rec Center fails at Hour 6, triggering sudden southern shortages.',
    difficulty: 'Hard',
    description:
      'A boiler pipe burst forces Southside Rec Center (60 seats) offline permanently at Hour 6. Residents across the south side suddenly lose their primary warming center.',
    challengePrompt:
      'Respond to the Hour 6 facility loss by choosing which standby building receives the city’s backup generator.',
    initialHour: 12,
    weather: {
      mode: 'scenario',
      temperatureC: -16,
      windKmh: 35,
      snowfallCm: 20,
      alerts: [
        {
          id: 'sim-overload-1',
          event: 'Facility Contingency Alert (Simulated)',
          severity: 'Severe',
          headline: 'Southside Rec Center scheduled offline at +6H due to non-recoverable heating failure.',
        },
      ],
      locationName: 'Syracuse, NY',
    },
    availableGenerators: 1,
    outageMultiplier: 1.0,
    neighborhoodOutages: {
      'north-ridge': 62,
      'lakefront-north': 54,
      eastwood: 45,
      'central-core': 64,
      westside: 68,
      'university-hill': 66,
      'south-valley': 82,
      'brighton-south': 78,
    },
    closedRoadIds: ['lodi-corridor'],
    offlineShelterOverrides: {
      'south-center': { offlineAtHour: 6 },
    },
  },
  {
    id: 'perfect-storm',
    name: 'The Perfect Storm',
    tagline: '−24°C blizzard, 40 cm snow, four closed arteries, and widespread blackouts.',
    difficulty: 'Extreme',
    description:
      'Simultaneous infrastructure failures across power, heating, and transportation test Syracuse under worst-case winter conditions with two backup generators available.',
    challengePrompt:
      'Allocate two backup generators across three standby facilities to keep unmet demand and neighborhood isolation as low as possible.',
    initialHour: 12,
    weather: {
      mode: 'scenario',
      temperatureC: -24,
      windKmh: 65,
      snowfallCm: 40,
      alerts: [
        {
          id: 'sim-storm-1',
          event: 'Extreme Blizzard & Grid Emergency (Simulated)',
          severity: 'Extreme',
          headline: 'Dangerous −24°C temperatures, 65 km/h gusts, and 40 cm snowfall.',
        },
      ],
      locationName: 'Syracuse, NY',
    },
    availableGenerators: 2,
    outageMultiplier: 1.0,
    neighborhoodOutages: {
      'north-ridge': 92,
      'lakefront-north': 88,
      eastwood: 82,
      'central-core': 84,
      westside: 86,
      'university-hill': 78,
      'south-valley': 88,
      'brighton-south': 82,
    },
    closedRoadIds: ['i81-north', 'salina-bridge', 'lodi-corridor', 'burnet-ave'],
  },
];

export function getScenarioById(id: string): ScenarioConfig {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}
