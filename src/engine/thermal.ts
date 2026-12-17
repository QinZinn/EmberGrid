import { clamp } from '@/lib/utils';

export const DEFAULT_INITIAL_INDOOR_TEMP_C = 20;

/**
 * Standard North American wind chill formula (Environment Canada / NWS).
 * Applies when temperature <= 10°C and wind speed >= 4.8 km/h.
 */
export function calculateWindChillC(tempC: number, windKmh: number): number {
  if (tempC > 10 || windKmh < 4.8) {
    return Math.round(tempC * 10) / 10;
  }
  const vPow = Math.pow(windKmh, 0.16);
  const wc = 13.12 + 0.6215 * tempC - 11.37 * vPow + 0.3965 * tempC * vPow;
  return Math.round(wc * 10) / 10;
}

export function getOutdoorTempAtHour(
  outdoorTempC: number,
  hour: number,
  hourlyTempCurve?: number[],
): number {
  if (!hourlyTempCurve || hourlyTempCurve.length === 0) {
    return outdoorTempC;
  }
  const idx = clamp(Math.round(hour), 0, hourlyTempCurve.length - 1);
  return hourlyTempCurve[idx];
}

/**
 * Educational approximation of unpowered indoor thermal cooling using Newton's law of cooling:
 * T(t) = T_outside + (T_initial - T_outside) * e^(-k_eff * t)
 * When an hourly outdoor temperature curve is provided, integrates hour-by-hour.
 */
export function calculateIndoorTemperature(params: {
  initialTempC?: number;
  outdoorTempC: number;
  hourlyTempCurve?: number[];
  heatLossK: number;
  windKmh: number;
  outageHours: number;
  outagePercent: number;
}): number {
  const initialTemp = params.initialTempC ?? DEFAULT_INITIAL_INDOOR_TEMP_C;
  if (params.outagePercent <= 0 || params.outageHours <= 0) {
    return Math.round(initialTemp * 10) / 10;
  }

  const windFactor = 1 + Math.max(0, params.windKmh) / 200;
  const kEff = Math.max(0.005, params.heatLossK * windFactor);

  if (params.hourlyTempCurve && params.hourlyTempCurve.length > 0) {
    let current = initialTemp;
    const wholeHours = Math.floor(params.outageHours);
    const fractional = params.outageHours - wholeHours;
    for (let h = 1; h <= wholeHours; h++) {
      const tOut = getOutdoorTempAtHour(params.outdoorTempC, h, params.hourlyTempCurve);
      current = tOut + (current - tOut) * Math.exp(-kEff * 1);
    }
    if (fractional > 0) {
      const tOut = getOutdoorTempAtHour(params.outdoorTempC, wholeHours + 1, params.hourlyTempCurve);
      current = tOut + (current - tOut) * Math.exp(-kEff * fractional);
    }
    return Math.round(current * 10) / 10;
  }

  const temp =
    params.outdoorTempC + (initialTemp - params.outdoorTempC) * Math.exp(-kEff * params.outageHours);
  return Math.round(temp * 10) / 10;
}
