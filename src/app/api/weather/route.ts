import { NextResponse } from 'next/server';
import type { LiveWeatherPayload, WeatherAlert } from '@/engine/types';

export const revalidate = 300;

interface OpenMeteoResponse {
  current?: {
    temperature_2m?: number;
    wind_speed_10m?: number;
    snowfall?: number;
  };
  hourly?: {
    temperature_2m?: number[];
    snowfall?: number[];
  };
}

interface NwsAlertsResponse {
  features?: Array<{
    id?: string;
    properties?: {
      event?: string;
      severity?: string;
      headline?: string;
      expires?: string;
    };
  }>;
}

function normalizeSeverity(raw?: string): WeatherAlert['severity'] {
  if (raw === 'Extreme' || raw === 'Severe' || raw === 'Moderate' || raw === 'Minor') {
    return raw;
  }
  return 'Unknown';
}

export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get('lat') ?? '43.0481');
  const lon = Number(searchParams.get('lon') ?? '-76.1474');
  const locationName = searchParams.get('name') ?? 'Syracuse, NY';

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    const invalid: LiveWeatherPayload = {
      ok: false,
      locationName,
      alerts: [],
      error: 'Invalid coordinates provided.',
    };
    return NextResponse.json(invalid, { status: 200 });
  }

  try {
    const meteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,wind_speed_10m,snowfall&hourly=temperature_2m,snowfall&forecast_hours=25&timezone=auto`;
    const nwsUrl = `https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`;

    const [meteoRes, nwsRes] = await Promise.allSettled([
      fetch(meteoUrl, { signal: AbortSignal.timeout(8000), next: { revalidate: 300 } }),
      fetch(nwsUrl, {
        signal: AbortSignal.timeout(8000),
        headers: {
          'User-Agent': 'EmberGrid-Hackstead/1.0 (https://github.com/QinZinn/EmberGrid)',
          Accept: 'application/geo+json',
        },
        next: { revalidate: 300 },
      }),
    ]);

    if (meteoRes.status !== 'fulfilled' || !meteoRes.value.ok) {
      throw new Error('Open-Meteo weather service is currently unreachable.');
    }

    const meteoJson = (await meteoRes.value.json()) as OpenMeteoResponse;
    const currentTemp = meteoJson.current?.temperature_2m;
    const currentWind = meteoJson.current?.wind_speed_10m;
    const currentSnow = meteoJson.current?.snowfall ?? 0;

    if (typeof currentTemp !== 'number' || typeof currentWind !== 'number') {
      throw new Error('Incomplete Open-Meteo weather payload.');
    }

    const rawHourlyTemps = (meteoJson.hourly?.temperature_2m ?? []).slice(0, 25);
    const hourlyTempCurve = Array.from({ length: 25 }, (_, i) => {
      if (i === 0) return Math.round(currentTemp * 10) / 10;
      const val = rawHourlyTemps[i];
      const safeTemp = typeof val === 'number' && Number.isFinite(val) ? val : currentTemp;
      return Math.round(safeTemp * 10) / 10;
    });

    // Sum next 24h projected snowfall (cm) alongside current snowfall rate
    const upcomingSnowCm = (meteoJson.hourly?.snowfall ?? [])
      .slice(0, 24)
      .reduce((sum, val) => sum + (typeof val === 'number' && Number.isFinite(val) ? val : 0), 0);
    const snowfallCm = Math.round(Math.max(currentSnow, upcomingSnowCm) * 10) / 10;

    let alerts: WeatherAlert[] = [];
    if (nwsRes.status === 'fulfilled' && nwsRes.value.ok) {
      const nwsJson = (await nwsRes.value.json()) as NwsAlertsResponse;
      alerts = (nwsJson.features ?? []).slice(0, 4).map((f, idx) => ({
        id: f.id ?? `nws-${idx}`,
        event: f.properties?.event ?? 'Weather Advisory',
        severity: normalizeSeverity(f.properties?.severity),
        headline: f.properties?.headline ?? 'Active National Weather Service alert for Syracuse, NY.',
        expires: f.properties?.expires,
      }));
    }

    const payload: LiveWeatherPayload = {
      ok: true,
      locationName,
      temperatureC: Math.round(currentTemp * 10) / 10,
      windKmh: Math.round(currentWind * 10) / 10,
      snowfallCm,
      hourlyTempCurve,
      alerts,
      fetchedAt: new Date().toISOString(),
    };

    return NextResponse.json(payload, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to fetch live weather.';
    const fallback: LiveWeatherPayload = {
      ok: false,
      locationName,
      alerts: [],
      error: message,
    };
    return NextResponse.json(fallback, { status: 200 });
  }
}
