import { describe, expect, it } from 'vitest';
import { calculateKundali, evaluatePrashnaPrediction } from './kundali';
import {
  canPredictForLagna,
  getRemainingPredictions,
  MAX_PREDICTIONS_PER_LAGNA,
  recordLagnaPrediction,
  type LagnaStreak,
} from './lagnaLimit';
import { zonedDateTimeToUtc } from './timezone';
import type { LocationInfo } from './types';
import { searchBuiltinLocations } from '../data/locations';

const NARODA: LocationInfo = {
  name: 'Naroda, Ahmedabad',
  displayName: 'Naroda, Ahmedabad, Gujarat, India',
  latitude: 23.0686,
  longitude: 72.6536,
  timezone: 'Asia/Kolkata',
  source: 'gazetteer',
};

describe('Timezone conversion', () => {
  it('converts IST wall-clock time accurately to UTC regardless of host timezone', () => {
    const res = zonedDateTimeToUtc('2026-12-15', '20:13', 'Asia/Kolkata');
    expect(res.utcDate.toISOString()).toBe('2026-12-15T14:43:00.000Z');
    expect(res.offsetLabel).toBe('UTC+05:30');
  });

  it('handles DST shifts in America/New_York', () => {
    const winter = zonedDateTimeToUtc('2026-12-15', '10:00', 'America/New_York');
    const summer = zonedDateTimeToUtc('2026-07-15', '10:00', 'America/New_York');
    expect(winter.offsetLabel).toBe('UTC-05:00');
    expect(summer.offsetLabel).toBe('UTC-04:00');
  });
});

describe('Kundali & Prashna prediction engine', () => {
  it('computes accurate Kundali for Naroda, Ahmedabad on 2026-12-15 20:13 IST', () => {
    const chart = calculateKundali(NARODA, '2026-12-15', '20:13');

    // Lagna is Karka (Cancer), Lagna Lord is Moon (in Kumbha / House 8)
    expect(chart.lagnaRashi.iast).toBe('Karka');
    expect(chart.lagnaLord).toBe('Moon');
    expect(chart.lagnaLordPosition.rashiName).toBe('Kumbha');
    expect(chart.lagnaLordPosition.house).toBe(8);
    expect(chart.houses[4].rashi.iast).toBe('Vṛścika'); // 5th house
    expect(chart.houses[6].rashi.iast).toBe('Makara'); // 7th house
    expect(chart.planets).toHaveLength(9);
  });

  it('returns NO (Not Favourable) for Stock Market at Naroda 2026-12-15 20:13 because Lagna Lord is in Kumbha and 5th house is Vrishchika', () => {
    const result = evaluatePrashnaPrediction(NARODA, '2026-12-15', '20:13', 'Stock Market');
    expect(result.targetHouseNumber).toBe(5);
    expect(result.lagnaLordRashi.iast).toBe('Kumbha');
    expect(result.targetHouseRashi.iast).toBe('Vṛścika');
    expect(result.isFavourable).toBe(false);
    expect(result.verdictTitle).toContain('NO');
  });

  it('returns YES (Favourable) for Stock Market when Lagna Lord sits in the 5th house (Mesha Lagna, Mars in Simha)', () => {
    // At 14:30 IST on 2026-12-15 in Naroda, Lagna is Mesha (Lord = Mars), Mars is in Simha (House 5)
    const result = evaluatePrashnaPrediction(NARODA, '2026-12-15', '14:30', 'Stock Market');
    expect(result.lagnaRashi.iast).toBe('Meṣa');
    expect(result.lagnaLord).toBe('Mars');
    expect(result.lagnaLordRashi.iast).toBe('Siṃha');
    expect(result.targetHouseRashi.iast).toBe('Siṃha');
    expect(result.isFavourable).toBe(true);
    expect(result.verdictTitle).toContain('YES');
  });

  it('returns YES (Favourable) for Marriage when Lagna Lord sits in the 7th house (Karka Lagna, Moon in Makara)', () => {
    // On 2026-12-13 at 20:25 IST in Naroda, Lagna is Karka (Lord = Moon), Moon is in Makara (House 7)
    const result = evaluatePrashnaPrediction(NARODA, '2026-12-13', '20:25', 'Marriage');
    expect(result.targetHouseNumber).toBe(7);
    expect(result.lagnaRashi.iast).toBe('Karka');
    expect(result.lagnaLord).toBe('Moon');
    expect(result.lagnaLordRashi.iast).toBe('Makara');
    expect(result.targetHouseRashi.iast).toBe('Makara');
    expect(result.isFavourable).toBe(true);
    expect(result.verdictTitle).toContain('YES');
  });

  it('finds Naroda, Ahmedabad in built-in gazetteer', () => {
    const hits = searchBuiltinLocations('naroda, ahmedabad');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].name).toBe('Naroda, Ahmedabad');
    expect(hits[0].timezone).toBe('Asia/Kolkata');
  });
});

describe('Per-Lagna 4-prediction limit and reset', () => {
  it('allows up to 4 predictions on the same Lagna, blocks the 5th (0/4), and resets when Lagna changes', () => {
    let streak: LagnaStreak | null = null;
    const karkaIndex = 3;
    const simhaIndex = 4;

    expect(getRemainingPredictions(streak, karkaIndex)).toBe(MAX_PREDICTIONS_PER_LAGNA);
    expect(canPredictForLagna(streak, karkaIndex)).toBe(true);

    // Predictions 1..4 for Karka
    for (let i = 1; i <= 4; i++) {
      expect(canPredictForLagna(streak, karkaIndex)).toBe(true);
      streak = recordLagnaPrediction(streak, karkaIndex);
      expect(getRemainingPredictions(streak, karkaIndex)).toBe(4 - i);
    }

    // Limit exhausted for Karka (0/4 remaining)
    expect(getRemainingPredictions(streak, karkaIndex)).toBe(0);
    expect(canPredictForLagna(streak, karkaIndex)).toBe(false);

    // When Lagna changes to Simha, quota resets to 4/4
    expect(getRemainingPredictions(streak, simhaIndex)).toBe(4);
    expect(canPredictForLagna(streak, simhaIndex)).toBe(true);

    // Predicting in Simha starts a new streak at 3/4 remaining
    streak = recordLagnaPrediction(streak, simhaIndex);
    expect(getRemainingPredictions(streak, simhaIndex)).toBe(3);
    // Switching back after Simha predicted also gives Karka 4/4 again
    expect(getRemainingPredictions(streak, karkaIndex)).toBe(4);
  });

  it('computes the exact next Lagna start time when the 4/4 prediction quota resets', () => {
    // On 2026-12-15 20:13 IST in Naroda, Lagna is Karka (0.95°). Next Lagna is Simha.
    const chart = calculateKundali(NARODA, '2026-12-15', '20:13');
    expect(chart.lagnaRashi.iast).toBe('Karka');
    expect(chart.nextLagna.rashi.iast).toBe('Siṃha');
    expect(chart.nextLagna.minutesUntil).toBeGreaterThan(60);
    expect(chart.nextLagna.minutesUntil).toBeLessThan(180);

    // At the reported next Lagna reset time, Kundali must already be in the next Lagna
    const chartAtReset = calculateKundali(
      NARODA,
      chart.nextLagna.date,
      chart.nextLagna.time24
    );
    expect(chartAtReset.lagnaRashiIndex).toBe(chart.nextLagna.rashi.index);
  });
});
