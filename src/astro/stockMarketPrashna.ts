import { PLANET_META, RASHIS } from './constants';
import type {
  ConfidenceStrength,
  DirectionalBias,
  HouseLordBreakdownRow,
  KundaliChart,
  PlanetId,
  PlanetPosition,
  RoleStatusTag,
  StockMarketPrashnaAnalysis,
  StockQuestionIntent,
} from './types';

const FAVORABLE_HOUSES = new Set([1, 2, 4, 5, 7, 9, 10, 11]);
const DUSTHANA_HOUSES = new Set([6, 8, 12]);
const MOON_FAVORABLE_HOUSES = new Set([1, 2, 4, 5, 9, 10, 11]);

// Speed order: higher index = faster moving planet
const PLANET_SPEED_ORDER: Record<PlanetId, number> = {
  Saturn: 1,
  Jupiter: 2,
  Mars: 3,
  Sun: 4,
  Venus: 5,
  Mercury: 6,
  Moon: 7,
  Rahu: 0,
  Ketu: 0,
};

export const STOCK_MARKET_DISCLAIMER =
  'Traditional Vedic Prashna analysis for educational & reflective purposes only—not SEBI-registered financial advice. Always use strict stop-loss and position sizing.';

export function detectStockQuestionIntent(queryText: string): StockQuestionIntent {
  const q = queryText.toLowerCase();
  const asksCall = /\b(call|ce)\b/.test(q);
  const asksPut = /\b(put|pe)\b/.test(q);
  const asksBuy = /\b(buy|long|bullish)\b/.test(q);
  const asksSell = /\b(sell|short|bearish)\b/.test(q);

  const bullishAsked = asksCall || asksBuy;
  const bearishAsked = asksPut || asksSell;

  if (bullishAsked && !bearishAsked) {
    return asksCall ? 'CALL' : 'BUY';
  }
  if (bearishAsked && !bullishAsked) {
    return asksPut ? 'PUT' : 'SELL';
  }
  return 'GENERAL';
}

export function buildDirectStockAnswer(
  intent: StockQuestionIntent,
  bias: DirectionalBias
): { directAnswer: string; isActionFavourable: boolean } {
  if (intent === 'CALL') {
    return bias === 'CALL'
      ? { directAnswer: 'YES — You can Call', isActionFavourable: true }
      : { directAnswer: 'NO — Cannot Call', isActionFavourable: false };
  }
  if (intent === 'BUY') {
    return bias === 'CALL'
      ? { directAnswer: 'YES — You can Buy', isActionFavourable: true }
      : { directAnswer: 'NO — Cannot Buy', isActionFavourable: false };
  }
  if (intent === 'PUT') {
    return bias === 'PUT'
      ? { directAnswer: 'YES — You can Put', isActionFavourable: true }
      : { directAnswer: 'NO — Cannot Put', isActionFavourable: false };
  }
  if (intent === 'SELL') {
    return bias === 'PUT'
      ? { directAnswer: 'YES — You can Sell', isActionFavourable: true }
      : { directAnswer: 'NO — Cannot Sell', isActionFavourable: false };
  }

  if (bias === 'CALL') {
    return { directAnswer: 'YES — Bullish (Call) Bias', isActionFavourable: true };
  }
  if (bias === 'PUT') {
    return { directAnswer: 'YES — Bearish (Put) Bias', isActionFavourable: true };
  }
  return { directAnswer: 'NO — Sideways / Caution (No Trade)', isActionFavourable: false };
}

function getHouseLord(kundali: KundaliChart, houseNumber: number): {
  houseRashi: (typeof RASHIS)[number];
  lordId: PlanetId;
  lordPos: PlanetPosition;
} {
  const house = kundali.houses[houseNumber - 1];
  const lordId = house.rashi.lord;
  const lordPos = kundali.planets.find((p) => p.id === lordId)!;
  return { houseRashi: house.rashi, lordId, lordPos };
}

function getAspectOffsets(planetId: PlanetId): number[] {
  if (planetId === 'Mars') return [0, 3, 6, 7]; // Conjunction, 4th, 7th, 8th
  if (planetId === 'Jupiter') return [0, 4, 6, 8]; // Conjunction, 5th, 7th, 9th
  if (planetId === 'Saturn') return [0, 2, 6, 9]; // Conjunction, 3rd, 7th, 10th
  return [0, 6]; // Conjunction and 7th aspect
}

function doesPlanetAspectHouse(planet: PlanetPosition, targetHouse: number): boolean {
  const offsets = getAspectOffsets(planet.id);
  return offsets.some((offset) => ((planet.house - 1 + offset) % 12) + 1 === targetHouse);
}

function getSambandhaType(
  p1: PlanetPosition,
  p2: PlanetPosition
): 'Conjunction' | 'Parivartana' | 'Mutual Aspect' | 'Aspect' | null {
  if (p1.id === p2.id) return null;
  if (p1.rashiIndex === p2.rashiIndex) return 'Conjunction';

  // Parivartana (Sign Exchange): p1 is in sign ruled by p2, and p2 is in sign ruled by p1
  if (p1.rashiLord === p2.id && p2.rashiLord === p1.id) {
    return 'Parivartana';
  }

  const p1AspectsP2 = doesPlanetAspectHouse(p1, p2.house);
  const p2AspectsP1 = doesPlanetAspectHouse(p2, p1.house);
  if (p1AspectsP2 && p2AspectsP1) return 'Mutual Aspect';
  if (p1AspectsP2 || p2AspectsP1) return 'Aspect';
  return null;
}

function evaluateLordPlacement(
  lordPos: PlanetPosition,
  weight: number
): { points: number; status: RoleStatusTag; recoveryNote?: string } {
  if (lordPos.isRetrograde && lordPos.id !== 'Rahu' && lordPos.id !== 'Ketu') {
    const basePts = FAVORABLE_HOUSES.has(lordPos.house)
      ? Math.round(weight * 0.5)
      : DUSTHANA_HOUSES.has(lordPos.house)
        ? -Math.round(weight * 0.75)
        : 0;
    return {
      points: basePts,
      status: 'Retrograde',
      recoveryNote: 'Retrograde movement — expect delayed or two-way whipsaw swings',
    };
  }

  if (FAVORABLE_HOUSES.has(lordPos.house)) {
    return { points: weight, status: 'Favorable' };
  }

  if (DUSTHANA_HOUSES.has(lordPos.house)) {
    // Own-sign recovery (e.g., Venus in Tula H6 for Vrishabha Lagna)
    if (lordPos.rashiLord === lordPos.id) {
      return {
        points: -Math.round(weight * 0.4),
        status: 'Cautious',
        recoveryNote: 'Cautious / Resistance, not total failure (own-sign recovery)',
      };
    }
    return { points: -weight, status: 'Afflicted' };
  }

  // House 3 (Upachaya)
  return { points: Math.round(weight * 0.25), status: 'Cautious' };
}

export function evaluateStockMarketPrashna(
  kundali: KundaliChart,
  anchorAlignedWith5th: boolean,
  queryText = ''
): StockMarketPrashnaAnalysis {
  const h1 = getHouseLord(kundali, 1);
  const h2 = getHouseLord(kundali, 2);
  const h5 = getHouseLord(kundali, 5);
  const h8 = getHouseLord(kundali, 8);
  const h11 = getHouseLord(kundali, 11);
  const h12 = getHouseLord(kundali, 12);
  const h6 = getHouseLord(kundali, 6);

  const moon = kundali.planets.find((p) => p.id === 'Moon')!;
  const jupiter = kundali.planets.find((p) => p.id === 'Jupiter')!;
  const saturn = kundali.planets.find((p) => p.id === 'Saturn')!;
  const rahu = kundali.planets.find((p) => p.id === 'Rahu')!;
  const ketu = kundali.planets.find((p) => p.id === 'Ketu')!;

  // Layer A: House Placement of Key Lords (H1, H5, H11, H2)
  const p1Eval = evaluateLordPlacement(h1.lordPos, 12);
  const p5Eval = evaluateLordPlacement(h5.lordPos, 14);
  const p11Eval = evaluateLordPlacement(h11.lordPos, 14);
  const p2Eval = evaluateLordPlacement(h2.lordPos, 10);
  const placementScore = p1Eval.points + p5Eval.points + p11Eval.points + p2Eval.points;

  // Layer B: Sambandha between H1, H5, H11, H2 and Dusthana links
  let sambandhaScore = 0;
  const sambandhaNotes: string[] = [];

  const h5ToH11 = getSambandhaType(h5.lordPos, h11.lordPos);
  if (h5ToH11) {
    sambandhaScore += 16;
    sambandhaNotes.push(`H5–H11 ${h5ToH11} (${h5.lordPos.sanskritName} ↔ ${h11.lordPos.sanskritName})`);
  }

  const h5ToH2 = getSambandhaType(h5.lordPos, h2.lordPos);
  if (h5ToH2) {
    sambandhaScore += 12;
    sambandhaNotes.push(`H5–H2 ${h5ToH2} (${h5.lordPos.sanskritName} ↔ ${h2.lordPos.sanskritName})`);
  }

  const h1ToH5 = getSambandhaType(h1.lordPos, h5.lordPos);
  const h1ToH11 = getSambandhaType(h1.lordPos, h11.lordPos);
  if (h1ToH5 || h1ToH11) {
    sambandhaScore += 10;
    sambandhaNotes.push(
      h1ToH5
        ? `H1–H5 ${h1ToH5} (Trader aligned with Speculation)`
        : `H1–H11 ${h1ToH11} (Trader aligned with Gains)`
    );
  }

  const hasJupiterSupport =
    doesPlanetAspectHouse(jupiter, h5.lordPos.house) ||
    doesPlanetAspectHouse(jupiter, h11.lordPos.house);
  if (hasJupiterSupport) {
    sambandhaScore += 6;
    sambandhaNotes.push('Jupiter benefic aspect supports H5/H11 profit houses');
  }

  const dusthanaLords = [h6.lordPos, h8.lordPos, h12.lordPos];
  const h5DusthanaHit = dusthanaLords.some(
    (dl) =>
      dl.id !== h5.lordId &&
      dl.id !== h11.lordId &&
      (getSambandhaType(h5.lordPos, dl) === 'Conjunction' ||
        getSambandhaType(h5.lordPos, dl) === 'Mutual Aspect')
  );
  if (h5DusthanaHit && !hasJupiterSupport) {
    sambandhaScore -= 12;
    sambandhaNotes.push('H5/H11 linked with Dusthana (H6/H8/H12) without Jupiter protection');
  }

  // Layer C: Retrograde & Tajika Degree Direction (Ithasala vs Easrapha)
  let tajikaScore = 0;
  const keyLords = [h1.lordPos, h5.lordPos, h11.lordPos, h2.lordPos];
  const uniqueRetro = new Set(
    keyLords
      .filter((p) => p.isRetrograde && p.id !== 'Rahu' && p.id !== 'Ketu')
      .map((p) => p.id)
  );
  if (uniqueRetro.size > 0) {
    tajikaScore -= Math.min(15, uniqueRetro.size * 6);
  }

  let tajikaSignal: StockMarketPrashnaAnalysis['tajikaSignal'] = 'Neutral';
  let tajikaNote = 'Key lords have neutral degree separation.';

  // Compare primary active pairs for Ithasala (applying) vs Easrapha (separating)
  const candidatePairs: Array<[PlanetPosition, PlanetPosition]> = [
    [h5.lordPos, h11.lordPos],
    [h1.lordPos, h5.lordPos],
    [h5.lordPos, h2.lordPos],
    [moon, h5.lordPos],
  ];
  for (const [pA, pB] of candidatePairs) {
    if (pA.id === pB.id) continue;
    const rel = getSambandhaType(pA, pB);
    if (!rel) continue;

    const faster = PLANET_SPEED_ORDER[pA.id] >= PLANET_SPEED_ORDER[pB.id] ? pA : pB;
    const slower = faster.id === pA.id ? pB : pA;

    if (faster.degreeInRashi < slower.degreeInRashi) {
      tajikaSignal = 'Applying (Ithasala)';
      tajikaScore += 10;
      tajikaNote = `Applying (${faster.sanskritName} ${faster.degreeInRashi.toFixed(1)}° → ${slower.sanskritName} ${slower.degreeInRashi.toFixed(1)}°): Momentum building / Opportunity ahead.`;
    } else {
      tajikaSignal = 'Separating (Easrapha)';
      tajikaScore -= 8;
      tajikaNote = `Separating (${faster.sanskritName} ${faster.degreeInRashi.toFixed(1)}° passed ${slower.sanskritName} ${slower.degreeInRashi.toFixed(1)}°): Move already priced in / Late entry.`;
    }
    break;
  }

  // Layer D: Moon Condition (Market Sentiment & Execution)
  let moonScore = 0;
  const moonAfflictedBySaturn = doesPlanetAspectHouse(saturn, moon.house);
  const moonAfflictedByNodes =
    moon.house === rahu.house ||
    moon.house === ketu.house ||
    doesPlanetAspectHouse(rahu, moon.house);

  let moonStatus: RoleStatusTag = 'Cautious';
  let moonNote = '';

  if (MOON_FAVORABLE_HOUSES.has(moon.house)) {
    moonScore += 10;
    moonStatus = 'Favorable';
    moonNote = `Moon in favorable H${moon.house} supports steady market sentiment.`;
  } else if (DUSTHANA_HOUSES.has(moon.house)) {
    moonScore -= 14;
    moonStatus = 'Afflicted';
    moonNote = `Moon in challenging H${moon.house} warns of weak sentiment or sudden dips.`;
  } else {
    moonScore += 3;
    moonStatus = 'Cautious';
    moonNote = `Moon in H${moon.house} suggests balanced / range-bound sentiment.`;
  }

  if (moonAfflictedBySaturn || moonAfflictedByNodes) {
    moonScore -= 12;
    moonStatus = 'Afflicted';
    moonNote = `Moon under ${moonAfflictedBySaturn ? 'Saturn' : 'Rahu/Ketu'} pressure — panic / high volatility warning.`;
  }

  // Layer E: Question Slot Anchor Alignment (Q1 Lagna / Q2 Chandra / Q3 Surya / Q4 Guru -> 5th)
  const anchorAlignmentScore = anchorAlignedWith5th ? 10 : 0;

  // Net Score clamped [-100, +100]
  const rawScore =
    placementScore + sambandhaScore + tajikaScore + moonScore + anchorAlignmentScore;
  const score = Math.max(-100, Math.min(100, Math.round(rawScore)));

  let bias: DirectionalBias = 'NO-TRADE';
  let biasLabel = 'NO-TRADE (Sideways / Caution)';
  if (score >= 30) {
    bias = 'CALL';
    biasLabel = 'CALL (Bullish)';
  } else if (score <= -30) {
    bias = 'PUT';
    biasLabel = 'PUT (Bearish)';
  }

  const absScore = Math.abs(score);
  const strength: ConfidenceStrength =
    absScore >= 60 ? 'Strong' : absScore >= 30 ? 'Moderate' : 'Weak';

  const questionIntent = detectStockQuestionIntent(queryText);
  const { directAnswer } = buildDirectStockAnswer(questionIntent, bias);

  // H8 Volatility Evaluation
  const h8Status: RoleStatusTag = h8.lordPos.isRetrograde
    ? 'Retrograde'
    : DUSTHANA_HOUSES.has(h8.lordPos.house)
      ? 'Afflicted'
      : 'Cautious';

  const breakdownRows: HouseLordBreakdownRow[] = [
    {
      role: 'H1 Trader',
      houseLabel: 'H1 (Lagna)',
      signAndLord: `${h1.houseRashi.iast} • ${PLANET_META[h1.lordId].sanskrit}`,
      currentPlacement: `In H${h1.lordPos.house} - ${h1.lordPos.rashiName}`,
      statusTag: p1Eval.status,
      meaning:
        p1Eval.recoveryNote ||
        (p1Eval.status === 'Favorable'
          ? 'Trader mindset & control are steady for execution.'
          : 'Decision resistance; avoid over-leveraging.'),
    },
    {
      role: 'H5 Speculation',
      houseLabel: 'H5 (Options)',
      signAndLord: `${h5.houseRashi.iast} • ${PLANET_META[h5.lordId].sanskrit}`,
      currentPlacement: `In H${h5.lordPos.house} - ${h5.lordPos.rashiName}`,
      statusTag: p5Eval.status,
      meaning:
        p5Eval.recoveryNote ||
        (p5Eval.status === 'Favorable'
          ? 'Intraday timing & option momentum are supportive.'
          : 'Weak speculation timing; risk of false breakouts.'),
    },
    {
      role: 'H11 Profit',
      houseLabel: 'H11 (Gains)',
      signAndLord: `${h11.houseRashi.iast} • ${PLANET_META[h11.lordId].sanskrit}`,
      currentPlacement: `In H${h11.lordPos.house} - ${h11.lordPos.rashiName}`,
      statusTag: p11Eval.status,
      meaning:
        p11Eval.recoveryNote ||
        (p11Eval.status === 'Favorable'
          ? 'Target achievement & ROI potential are positive.'
          : 'Gains may get capped; book profits early.'),
    },
    {
      role: 'H2 Capital',
      houseLabel: 'H2 (Wealth)',
      signAndLord: `${h2.houseRashi.iast} • ${PLANET_META[h2.lordId].sanskrit}`,
      currentPlacement: `In H${h2.lordPos.house} - ${h2.lordPos.rashiName}`,
      statusTag: p2Eval.status,
      meaning:
        p2Eval.recoveryNote ||
        (p2Eval.status === 'Favorable'
          ? 'Capital preservation and margin safety are well supported.'
          : 'Guard capital tightly; keep strict stop-loss.'),
    },
    {
      role: 'H8 Volatility',
      houseLabel: 'H8 (Swings)',
      signAndLord: `${h8.houseRashi.iast} • ${PLANET_META[h8.lordId].sanskrit}`,
      currentPlacement: `In H${h8.lordPos.house} - ${h8.lordPos.rashiName}`,
      statusTag: h8Status,
      meaning:
        h8Status === 'Afflicted'
          ? 'Sharp reversals & derivative spikes likely.'
          : 'Manageable volatility; watch key support/resistance.',
    },
    {
      role: 'Moon Sentiment',
      houseLabel: 'Chandra',
      signAndLord: `${RASHIS[moon.rashiIndex].iast} • Candra`,
      currentPlacement: `In H${moon.house} - ${moon.rashiName}`,
      statusTag: moonStatus,
      meaning: moonNote,
    },
  ];

  return {
    bias,
    biasLabel,
    questionIntent,
    directAnswer,
    score,
    strength,
    layerScores: {
      placement: placementScore,
      sambandha: sambandhaScore,
      tajikaTiming: tajikaScore,
      moonCondition: moonScore,
      anchorAlignment: anchorAlignmentScore,
    },
    tajikaSignal,
    tajikaNote,
    moonNote,
    sambandhaNotes,
    breakdownRows,
    disclaimer: STOCK_MARKET_DISCLAIMER,
  };
}
