import * as Astronomy from 'astronomy-engine';
import { CATEGORY_CONFIG, NAKSHATRAS, PLANET_META, RASHIS } from './constants';
import {
  buildDirectStockAnswer,
  detectStockQuestionIntent,
  evaluateStockMarketPrashna,
} from './stockMarketPrashna';
import { formatUtcInTimeZone, zonedDateTimeToUtc } from './timezone';
import type {
  AnchorType,
  HouseInfo,
  KundaliChart,
  LocationInfo,
  NextGoodStockTimeInfo,
  NextLagnaInfo,
  PlanetId,
  PlanetPosition,
  PrashnaPredictionResult,
  PredictionCategory,
  QuestionSlot,
} from './types';

export function normalizeDegrees(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

export function formatDms(deg: number): string {
  const norm = Math.abs(deg);
  let d = Math.floor(norm);
  const remMin = (norm - d) * 60;
  let m = Math.floor(remMin);
  let s = Math.round((remMin - m) * 60);
  if (s === 60) {
    s = 0;
    m += 1;
  }
  if (m === 60) {
    m = 0;
    d += 1;
  }
  return `${String(d).padStart(2, '0')}° ${String(m).padStart(2, '0')}' ${String(s).padStart(2, '0')}"`;
}

/**
 * True Chitrapaksha (Lahiri) Ayanamsha in degrees for a given AstroTime.
 * Includes nutation in longitude (dpsi) so sidereal longitudes measured from
 * True Equinox of Date (ECT) stay anchored to Spica (Chitra = 180° sidereal).
 */
export function calculateLahiriAyanamsha(time: Astronomy.AstroTime): number {
  const T = time.tt / 36525.0; // Julian centuries since J2000.0 TT
  const meanAyanamsha =
    23.85709233 + (5028.796195 * T + 1.1054348 * T * T) / 3600.0;
  const tilt = Astronomy.e_tilt(time);
  return meanAyanamsha + tilt.dpsi / 3600.0;
}

/**
 * Calculates Mean Rahu (Lunar Ascending Node) tropical longitude of date in degrees.
 * Uses Meeus' high-precision polynomial (Chapter 47).
 */
function calculateMeanRahuTropical(time: Astronomy.AstroTime): number {
  const T = time.tt / 36525.0;
  const omega =
    125.0445479 -
    1934.1362891 * T +
    0.0020754 * T * T +
    (T * T * T) / 467441.0 -
    (T * T * T * T) / 60616000.0;
  return normalizeDegrees(omega);
}

function getPlanetTropicalLongitude(planet: PlanetId, time: Astronomy.AstroTime): number {
  if (planet === 'Sun') {
    return normalizeDegrees(Astronomy.SunPosition(time).elon);
  }
  if (planet === 'Moon') {
    return normalizeDegrees(Astronomy.EclipticGeoMoon(time).lon);
  }
  if (planet === 'Rahu') {
    return calculateMeanRahuTropical(time);
  }
  if (planet === 'Ketu') {
    return normalizeDegrees(calculateMeanRahuTropical(time) + 180.0);
  }

  const bodyMap: Record<'Mars' | 'Mercury' | 'Jupiter' | 'Venus' | 'Saturn', Astronomy.Body> = {
    Mercury: Astronomy.Body.Mercury,
    Venus: Astronomy.Body.Venus,
    Mars: Astronomy.Body.Mars,
    Jupiter: Astronomy.Body.Jupiter,
    Saturn: Astronomy.Body.Saturn,
  };

  // GeoVector returns EQJ (J2000 mean equator); rotate into ECT (true ecliptic of date)
  // so every planet matches SunPosition, EclipticGeoMoon, and GAST's reference frame.
  const eqj = Astronomy.GeoVector(bodyMap[planet], time, true);
  const rot = Astronomy.Rotation_EQJ_ECT(time);
  const ect = Astronomy.RotateVector(rot, eqj);
  return normalizeDegrees((Math.atan2(ect.y, ect.x) * 180.0) / Math.PI);
}

function isPlanetRetrograde(planet: PlanetId, utcDate: Date): boolean {
  if (planet === 'Sun' || planet === 'Moon') return false;
  if (planet === 'Rahu' || planet === 'Ketu') return true; // Mean nodes move retrograde

  const dtMs = 60 * 60 * 1000; // +/- 1 hour
  const tBefore = Astronomy.MakeTime(new Date(utcDate.getTime() - dtMs));
  const tAfter = Astronomy.MakeTime(new Date(utcDate.getTime() + dtMs));

  const lonBefore = normalizeDegrees(
    getPlanetTropicalLongitude(planet, tBefore) - calculateLahiriAyanamsha(tBefore)
  );
  const lonAfter = normalizeDegrees(
    getPlanetTropicalLongitude(planet, tAfter) - calculateLahiriAyanamsha(tAfter)
  );

  // Shortest signed angular difference
  let delta = lonAfter - lonBefore;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return delta < 0;
}

function getNakshatraInfo(siderealLon: number): { name: string; pada: number; lord: PlanetId } {
  const span = 360.0 / 27.0; // 13.333333... deg
  const norm = normalizeDegrees(siderealLon);
  const index = Math.min(26, Math.floor(norm / span));
  const offsetInNak = norm - index * span;
  const pada = Math.min(4, Math.floor(offsetInNak / (span / 4.0)) + 1);
  return {
    name: NAKSHATRAS[index].name,
    pada,
    lord: NAKSHATRAS[index].lord,
  };
}

/**
 * Calculates the Sidereal Lagna (Ascendant) longitude in degrees [0, 360).
 */
export function calculateSiderealAscendant(
  time: Astronomy.AstroTime,
  latitudeDeg: number,
  longitudeDeg: number,
  ayanamshaDeg: number
): number {
  const gastHours = Astronomy.SiderealTime(time);
  const ramcDeg = normalizeDegrees(gastHours * 15.0 + longitudeDeg);
  const tilt = Astronomy.e_tilt(time);

  // Clamp extreme polar latitudes to avoid tan(90°) singularity
  const safeLat = Math.max(-66.4, Math.min(66.4, latitudeDeg));
  const ramcRad = (ramcDeg * Math.PI) / 180.0;
  const epsRad = (tilt.tobl * Math.PI) / 180.0;
  const latRad = (safeLat * Math.PI) / 180.0;

  const y = Math.cos(ramcRad);
  const x = -(
    Math.sin(ramcRad) * Math.cos(epsRad) +
    Math.tan(latRad) * Math.sin(epsRad)
  );
  const ascTropical = normalizeDegrees((Math.atan2(y, x) * 180.0) / Math.PI);
  return normalizeDegrees(ascTropical - ayanamshaDeg);
}

const PLANET_ORDER: readonly PlanetId[] = [
  'Sun',
  'Moon',
  'Mars',
  'Mercury',
  'Jupiter',
  'Venus',
  'Saturn',
  'Rahu',
  'Ketu',
];

export function findNextLagnaTransition(
  utcDate: Date,
  latitude: number,
  longitude: number,
  timeZone: string,
  currentLagnaIndex: number
): NextLagnaInfo {
  const getLagnaIndexAt = (ms: number): number => {
    const t = Astronomy.MakeTime(new Date(ms));
    const ayan = calculateLahiriAyanamsha(t);
    const asc = calculateSiderealAscendant(t, latitude, longitude, ayan);
    return Math.floor(asc / 30.0) % 12;
  };

  const startMs = utcDate.getTime();
  const stepMs = 5 * 60 * 1000;
  let prevMs = startMs;
  let nextMs = startMs + stepMs;

  // Search up to 8 hours forward for the next Rashi transition
  for (let i = 0; i < 96; i++) {
    if (getLagnaIndexAt(nextMs) !== currentLagnaIndex) {
      break;
    }
    prevMs = nextMs;
    nextMs += stepMs;
  }

  let lo = prevMs;
  let hi = nextMs;
  for (let i = 0; i < 18; i++) {
    const mid = Math.floor((lo + hi) / 2);
    if (getLagnaIndexAt(mid) === currentLagnaIndex) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  // Round up to the first whole minute where the new Lagna is active
  let resetMs = Math.ceil(hi / 60000) * 60000;
  if (getLagnaIndexAt(resetMs) === currentLagnaIndex) {
    resetMs += 60000;
  }

  const nextRashiIndex = getLagnaIndexAt(resetMs);
  const resetDate = new Date(resetMs);
  const formatted = formatUtcInTimeZone(resetDate, timeZone);
  const minutesUntil = Math.max(1, Math.round((resetMs - startMs) / 60000));

  return {
    rashi: RASHIS[nextRashiIndex],
    utcIso: resetDate.toISOString(),
    date: formatted.date,
    displayDate: formatted.displayDate,
    time24: formatted.time24,
    time12: formatted.time12,
    minutesUntil,
  };
}

/**
 * Scans forward over the next 24 hours (15-min coarse steps + 1-min refinement)
 * to find the next favourable Stock Market window matching the user's question intent.
 */
export function findNextFavourableStockTime(
  location: LocationInfo,
  date: string,
  timeStr: string,
  queryText: string,
  questionNumber: QuestionSlot = 1
): NextGoodStockTimeInfo | undefined {
  const zoned = zonedDateTimeToUtc(date, timeStr, location.timezone);
  const startMs = zoned.utcDate.getTime();
  const intent = detectStockQuestionIntent(queryText);

  const evaluateAtMs = (ms: number) => {
    const dt = new Date(ms);
    const fmt = formatUtcInTimeZone(dt, location.timezone);
    const chart = calculateKundali(location, fmt.date, fmt.time24);
    const { anchorRashiIndex } = getAnchorForQuestion(chart, questionNumber);
    const anchorLord = RASHIS[anchorRashiIndex].lord;
    const anchorLordPos = chart.planets.find((p) => p.id === anchorLord)!;
    const targetRashiIndex = (anchorRashiIndex + 4) % 12;
    const anchorAligned = anchorLordPos.rashiIndex === targetRashiIndex;

    const analysis = evaluateStockMarketPrashna(chart, anchorAligned, queryText);
    const { isActionFavourable } = buildDirectStockAnswer(intent, analysis.bias);
    return { fmt, chart, analysis, isActionFavourable, dt };
  };

  // Coarse 15-minute scan across 24 hours (96 steps)
  const stepMs = 15 * 60 * 1000;
  let hitStepMs: number | null = null;
  for (let i = 1; i <= 96; i++) {
    const candidateMs = startMs + i * stepMs;
    const res = evaluateAtMs(candidateMs);
    if (res.isActionFavourable) {
      hitStepMs = candidateMs;
      break;
    }
  }

  if (hitStepMs === null) {
    return undefined;
  }

  // Refine back up to 14 minutes in 1-minute steps to find the earliest good minute
  let bestMs = hitStepMs;
  const searchStart = Math.max(startMs + 60_000, hitStepMs - stepMs + 60_000);
  for (let m = searchStart; m <= hitStepMs; m += 60_000) {
    const res = evaluateAtMs(m);
    if (res.isActionFavourable) {
      bestMs = m;
      break;
    }
  }

  const finalRes = evaluateAtMs(bestMs);
  const minutesUntil = Math.max(1, Math.round((bestMs - startMs) / 60000));

  return {
    found: true,
    date: finalRes.fmt.date,
    displayDate: finalRes.fmt.displayDate,
    time24: finalRes.fmt.time24,
    time12: finalRes.fmt.time12,
    utcIso: finalRes.dt.toISOString(),
    minutesUntil,
    lagnaName: finalRes.chart.lagnaRashi.iast,
    biasLabel: finalRes.analysis.biasLabel,
    score: finalRes.analysis.score,
    directAnswer: finalRes.analysis.directAnswer,
  };
}

export function calculateKundali(
  location: LocationInfo,
  date: string,
  timeStr: string
): KundaliChart {
  const zoned = zonedDateTimeToUtc(date, timeStr, location.timezone);
  const astroTime = Astronomy.MakeTime(zoned.utcDate);
  const julianDay = astroTime.ut + 2451545.0;
  const ayanamsha = calculateLahiriAyanamsha(astroTime);

  const ascSidereal = calculateSiderealAscendant(
    astroTime,
    location.latitude,
    location.longitude,
    ayanamsha
  );
  const lagnaRashiIndex = Math.floor(ascSidereal / 30.0) % 12;
  const lagnaRashi = RASHIS[lagnaRashiIndex];
  const lagnaDegreeInRashi = ascSidereal % 30.0;
  const lagnaNakshatra = getNakshatraInfo(ascSidereal);
  const lagnaLord = lagnaRashi.lord;

  const planets: PlanetPosition[] = PLANET_ORDER.map((planetId) => {
    const trop = getPlanetTropicalLongitude(planetId, astroTime);
    const sid = normalizeDegrees(trop - ayanamsha);
    const rashiIndex = Math.floor(sid / 30.0) % 12;
    const rashi = RASHIS[rashiIndex];
    const house = ((rashiIndex - lagnaRashiIndex + 12) % 12) + 1;
    const nak = getNakshatraInfo(sid);
    const meta = PLANET_META[planetId];

    return {
      id: planetId,
      name: meta.name,
      sanskritName: meta.sanskrit,
      shortCode: meta.shortCode,
      longitude: sid,
      rashiIndex,
      rashiName: rashi.iast,
      rashiEnglish: rashi.english,
      degreeInRashi: sid % 30.0,
      dms: formatDms(sid % 30.0),
      house,
      nakshatraName: nak.name,
      nakshatraPada: nak.pada,
      nakshatraLord: nak.lord,
      isRetrograde: isPlanetRetrograde(planetId, zoned.utcDate),
      rashiLord: rashi.lord,
    };
  });

  const houses: HouseInfo[] = Array.from({ length: 12 }, (_, idx) => {
    const houseNumber = idx + 1;
    const rashiIndex = (lagnaRashiIndex + idx) % 12;
    return {
      houseNumber,
      rashi: RASHIS[rashiIndex],
      planets: planets.filter((p) => p.house === houseNumber),
    };
  });

  const lagnaLordPosition = planets.find((p) => p.id === lagnaLord)!;
  const nextLagna = findNextLagnaTransition(
    zoned.utcDate,
    location.latitude,
    location.longitude,
    zoned.timezone,
    lagnaRashiIndex
  );

  return {
    input: {
      location,
      date,
      time: timeStr,
      utcIso: zoned.utcDate.toISOString(),
      timezone: zoned.timezone,
      utcOffsetLabel: zoned.offsetLabel,
    },
    julianDay,
    ayanamshaDegrees: ayanamsha,
    ayanamshaDms: formatDms(ayanamsha),
    ascendantLongitude: ascSidereal,
    lagnaRashiIndex,
    lagnaRashi,
    lagnaDegreeInRashi,
    lagnaDms: formatDms(lagnaDegreeInRashi),
    lagnaNakshatraName: lagnaNakshatra.name,
    lagnaNakshatraPada: lagnaNakshatra.pada,
    lagnaLord,
    lagnaLordPosition,
    nextLagna,
    planets,
    houses,
  };
}

function getAnchorForQuestion(
  kundali: KundaliChart,
  questionNumber: QuestionSlot
): { anchorType: AnchorType; anchorRashiIndex: number } {
  if (questionNumber === 1) {
    return { anchorType: 'Lagna', anchorRashiIndex: kundali.lagnaRashiIndex };
  }
  const planetMap: Record<2 | 3 | 4, { anchorType: AnchorType; planetId: PlanetId }> = {
    2: { anchorType: 'Chandra', planetId: 'Moon' },
    3: { anchorType: 'Surya', planetId: 'Sun' },
    4: { anchorType: 'Guru', planetId: 'Jupiter' },
  };
  const { anchorType, planetId } = planetMap[questionNumber];
  const pos = kundali.planets.find((p) => p.id === planetId)!;
  return { anchorType, anchorRashiIndex: pos.rashiIndex };
}

/**
 * Evaluates a Prashna prediction for Stock Market (5th from anchor) or Marriage (7th from anchor).
 * Question 1 anchors from Lagna, Question 2 from Chandra (Moon),
 * Question 3 from Surya (Sun), and Question 4 from Guru (Jupiter).
 * Positive ("YES — Prediction is Favourable") when the anchor Rashi's lord sits
 * in the target Rashi counted from the anchor.
 */
export function evaluatePrashnaPrediction(
  location: LocationInfo,
  date: string,
  timeStr: string,
  category: PredictionCategory,
  questionNumber: QuestionSlot = 1,
  queryText = ''
): PrashnaPredictionResult {
  const kundali = calculateKundali(location, date, timeStr);
  const config = CATEGORY_CONFIG[category];
  const targetHouseNumber = config.targetHouse;

  const { anchorType, anchorRashiIndex } = getAnchorForQuestion(kundali, questionNumber);
  const anchorRashi = RASHIS[anchorRashiIndex];
  const anchorLord = anchorRashi.lord;
  const anchorLordPos = kundali.planets.find((p) => p.id === anchorLord)!;
  const anchorLordRashi = RASHIS[anchorLordPos.rashiIndex];

  const targetRashiIndex = (anchorRashiIndex + targetHouseNumber - 1) % 12;
  const targetHouseRashi = RASHIS[targetRashiIndex];

  const lagnaLordPos = kundali.lagnaLordPosition;
  const lagnaLordRashi = RASHIS[lagnaLordPos.rashiIndex];
  const lagnaLordMeta = PLANET_META[kundali.lagnaLord];

  const anchorAligned = anchorLordRashi.index === targetHouseRashi.index;

  if (category === 'Stock Market') {
    const stockMarketAnalysis = evaluateStockMarketPrashna(
      kundali,
      anchorAligned,
      queryText
    );
    const { isActionFavourable } = buildDirectStockAnswer(
      stockMarketAnalysis.questionIntent,
      stockMarketAnalysis.bias
    );
    const verdictTitle = stockMarketAnalysis.directAnswer;
    const nextGoodStockTime = !isActionFavourable
      ? findNextFavourableStockTime(
          location,
          date,
          timeStr,
          queryText,
          questionNumber
        )
      : undefined;

    const verdictSummary = `${stockMarketAnalysis.directAnswer} (${stockMarketAnalysis.biasLabel}, Score ${
      stockMarketAnalysis.score >= 0 ? '+' : ''
    }${stockMarketAnalysis.score}/100, Strength: ${stockMarketAnalysis.strength}). ${stockMarketAnalysis.tajikaNote} ${stockMarketAnalysis.moonNote}`;

    const ruleExplanation = `Stock Market Prediction #${questionNumber} (${kundali.lagnaRashi.iast} Lagna): ${stockMarketAnalysis.directAnswer} — ${stockMarketAnalysis.biasLabel}.`;

    return {
      category,
      questionNumber,
      anchorType,
      anchorRashi,
      anchorLord,
      anchorLordRashi,
      targetHouseNumber,
      targetHouseLabel: config.houseLabel,
      targetHouseRashi,
      lagnaRashi: kundali.lagnaRashi,
      lagnaLord: kundali.lagnaLord,
      lagnaLordName: `${lagnaLordMeta.sanskrit} (${lagnaLordMeta.name})`,
      lagnaLordRashi,
      isFavourable: isActionFavourable,
      verdictTitle,
      verdictSummary,
      ruleExplanation,
      stockMarketAnalysis,
      nextGoodStockTime,
      kundali,
    };
  }

  const isFavourable = anchorAligned;

  const verdictTitle = isFavourable
    ? 'YES — Prediction is Favourable'
    : 'NO — Prediction is Not Favourable';

  const verdictSummary = isFavourable
    ? `Favourable Muhurt for ${category} (Prediction #${questionNumber}): Based on the current Prashna Kundali (${kundali.lagnaRashi.iast} Lagna), the planetary alignment is positive.`
    : `Not Favourable for ${category} (Prediction #${questionNumber}): Based on the current Prashna Kundali (${kundali.lagnaRashi.iast} Lagna), the planetary alignment is not favourable at this time.`;

  const ruleExplanation = `Prashna Kundali prediction #${questionNumber} evaluated for ${category} (${kundali.lagnaRashi.iast} Lagna). Verdict: ${
    isFavourable ? 'Favourable (YES)' : 'Not Favourable (NO)'
  }.`;

  return {
    category,
    questionNumber,
    anchorType,
    anchorRashi,
    anchorLord,
    anchorLordRashi,
    targetHouseNumber,
    targetHouseLabel: config.houseLabel,
    targetHouseRashi,
    lagnaRashi: kundali.lagnaRashi,
    lagnaLord: kundali.lagnaLord,
    lagnaLordName: `${lagnaLordMeta.sanskrit} (${lagnaLordMeta.name})`,
    lagnaLordRashi,
    isFavourable,
    verdictTitle,
    verdictSummary,
    ruleExplanation,
    kundali,
  };
}
