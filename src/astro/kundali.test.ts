import { describe, expect, it } from 'vitest';
import {
  calculateKundali,
  evaluatePrashnaPrediction,
} from './kundali';
import {
  canPredictForLagna,
  getNextQuestionSlot,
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

  it('computes 5-layer Stock Market Call/Put analysis with House & Lord breakdown and disclaimer', () => {
    const result = evaluatePrashnaPrediction(NARODA, '2026-12-15', '20:13', 'Stock Market', 1);
    expect(result.targetHouseNumber).toBe(5);
    expect(result.lagnaLordRashi.iast).toBe('Kumbha');
    expect(result.targetHouseRashi.iast).toBe('Vṛścika');
    expect(result.stockMarketAnalysis).toBeDefined();

    const sm = result.stockMarketAnalysis!;
    expect(sm.score).toBeGreaterThanOrEqual(-100);
    expect(sm.score).toBeLessThanOrEqual(100);
    expect(['CALL', 'PUT', 'NO-TRADE']).toContain(sm.bias);
    expect(['Weak', 'Moderate', 'Strong']).toContain(sm.strength);
    expect(sm.breakdownRows).toHaveLength(6);
    expect(sm.breakdownRows.map((r) => r.role)).toEqual([
      'H1 Trader',
      'H5 Speculation',
      'H11 Profit',
      'H2 Capital',
      'H8 Volatility',
      'Moon Sentiment',
    ]);
    expect(sm.disclaimer).toContain('not SEBI-registered financial advice');
  });

  it('evaluates Q1 negative for Karka Lagna when 5th lord Mars is in 2nd (not in 4,7,8 vision)', () => {
    // Naroda 2026-12-15 20:13 -> Lagna=Karka, 5th=Vrishchika (Lord=Mars), Mars is in Simha (2nd from Karka)
    // Mars vision is 4,7,8 -> 4=Tula(Ve), 7=Makara(Ra), 8=Kumbha(Mo) -> Mars not in 4,7,8 => NO
    const callQ = evaluatePrashnaPrediction(
      NARODA,
      '2026-12-15',
      '20:13',
      'Stock Market',
      1,
      'Can I call in option trading?'
    );
    expect(callQ.lagnaRashi.iast).toBe('Karka');
    expect(callQ.targetHouseRashi.iast).toBe('Vṛścika');
    expect(callQ.isFavourable).toBe(false);
    expect(callQ.verdictTitle).toBe('NO — Cannot Call');

    const putQ = evaluatePrashnaPrediction(
      NARODA,
      '2026-12-15',
      '20:13',
      'Stock Market',
      2,
      'Can I put in option trading?'
    );
    expect(putQ.stockMarketAnalysis!.questionIntent).toBe('PUT');
    expect(putQ.verdictTitle).toMatch(/^(YES — You can Put|NO — Cannot Put)$/);

    const buyQ = evaluatePrashnaPrediction(
      NARODA,
      '2026-12-15',
      '20:13',
      'Stock Market',
      3,
      'Can I buy any stock?'
    );
    expect(buyQ.stockMarketAnalysis!.questionIntent).toBe('BUY');
    expect(buyQ.verdictTitle).toMatch(/^(YES — You can Buy|NO — Cannot Buy)$/);

    const sellQ = evaluatePrashnaPrediction(
      NARODA,
      '2026-12-15',
      '20:13',
      'Stock Market',
      4,
      'Can I sell any stock?'
    );
    expect(sellQ.stockMarketAnalysis!.questionIntent).toBe('SELL');
    expect(sellQ.verdictTitle).toMatch(/^(YES — You can Sell|NO — Cannot Sell)$/);
  });

  it('evaluates Q1 positive when 5th lord sits in its vision position (Kanya Lagna, Saturn in 7th)', () => {
    // At 02:00 IST on 2026-12-15 in Naroda, Lagna is Kanya, 5th is Makara (Lord=Saturn in Meena, 7th from Kanya)
    // Saturn visions are [3, 7, 10] -> 7 matches => YES!
    const result = evaluatePrashnaPrediction(
      NARODA,
      '2026-12-15',
      '02:00',
      'Stock Market',
      1,
      'Can I call in option trading?'
    );
    expect(result.lagnaRashi.iast).toBe('Kanyā');
    expect(result.targetHouseRashi.iast).toBe('Makara');
    expect(result.isFavourable).toBe(true);
    expect(result.verdictTitle).toBe('YES — You can Call');
  });

  it('increments all 12 house sign numbers strictly counter-clockwise for every Lagna', () => {
    // Step every 2 hours across 24 hours to cover all 12 Lagnas
    const seenLagnas = new Set<number>();
    for (let h = 0; h < 24; h += 2) {
      const hh = String(h).padStart(2, '0');
      const chart = calculateKundali(NARODA, '2026-12-19', `${hh}:00`);
      seenLagnas.add(chart.lagnaRashi.number);
      for (let idx = 0; idx < 12; idx++) {
        const expectedSignNumber = ((chart.lagnaRashi.number - 1 + idx) % 12) + 1;
        expect(chart.houses[idx].houseNumber).toBe(idx + 1);
        expect(chart.houses[idx].rashi.number).toBe(expectedSignNumber);
      }
    }
    expect(seenLagnas.size).toBeGreaterThanOrEqual(10);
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
  it('allows up to 4 predictions on the same Lagna window, blocks the 5th (0/4), and resets for a new Lagna or a new day with the same Lagna', () => {
    let streak: LagnaStreak | null = null;
    const vrishabhaIndex = 1;
    const mithunaIndex = 2;
    const yesterdayWindowEnd = '2026-12-27T11:35:00.000Z';
    const todayWindowEnd = '2026-12-28T11:31:00.000Z';
    const mithunaWindowEnd = '2026-12-28T13:45:00.000Z';

    expect(getRemainingPredictions(streak, vrishabhaIndex, yesterdayWindowEnd)).toBe(
      MAX_PREDICTIONS_PER_LAGNA
    );
    expect(canPredictForLagna(streak, vrishabhaIndex, yesterdayWindowEnd)).toBe(true);

    // Predictions 1..4 for yesterday's Vrishabha Lagna window
    for (let i = 1; i <= 4; i++) {
      expect(canPredictForLagna(streak, vrishabhaIndex, yesterdayWindowEnd)).toBe(true);
      streak = recordLagnaPrediction(
        streak,
        vrishabhaIndex,
        '2026-12-27',
        '16:30',
        yesterdayWindowEnd
      );
      expect(getRemainingPredictions(streak, vrishabhaIndex, yesterdayWindowEnd)).toBe(4 - i);
    }

    // Limit exhausted for yesterday's Vrishabha window (0/4 remaining)
    expect(getRemainingPredictions(streak, vrishabhaIndex, yesterdayWindowEnd)).toBe(0);
    expect(canPredictForLagna(streak, vrishabhaIndex, yesterdayWindowEnd)).toBe(false);

    // Today's Vrishabha Lagna is a different date/window -> must allow 4/4 predictions again!
    expect(getRemainingPredictions(streak, vrishabhaIndex, todayWindowEnd)).toBe(4);
    expect(canPredictForLagna(streak, vrishabhaIndex, todayWindowEnd)).toBe(true);
    expect(getNextQuestionSlot(streak, vrishabhaIndex, todayWindowEnd)).toBe(1);

    // When Lagna changes to Mithuna, quota also resets to 4/4
    expect(getRemainingPredictions(streak, mithunaIndex, mithunaWindowEnd)).toBe(4);
    streak = recordLagnaPrediction(
      streak,
      mithunaIndex,
      '2026-12-28',
      '17:15',
      mithunaWindowEnd
    );
    expect(getRemainingPredictions(streak, mithunaIndex, mithunaWindowEnd)).toBe(3);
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

  it('uses Lagna (Q1), Chandra (Q2), Surya (Q3), and Guru (Q4) anchors sequentially and resets on Lagna change', () => {
    const q1 = evaluatePrashnaPrediction(NARODA, '2026-12-15', '20:13', 'Stock Market', 1);
    const q2 = evaluatePrashnaPrediction(NARODA, '2026-12-15', '20:13', 'Stock Market', 2);
    const q3 = evaluatePrashnaPrediction(NARODA, '2026-12-15', '20:13', 'Stock Market', 3);
    const q4 = evaluatePrashnaPrediction(NARODA, '2026-12-15', '20:13', 'Stock Market', 4);

    expect(q1.anchorType).toBe('Lagna');
    expect(q1.anchorRashi.iast).toBe('Karka');
    expect(q1.targetHouseRashi.iast).toBe('Vṛścika'); // 5th from Karka

    // Moon is in Kumbha -> 5th from Kumbha is Mithuna (lord Mercury, placed in Vrishchika)
    expect(q2.anchorType).toBe('Chandra');
    expect(q2.anchorRashi.iast).toBe('Kumbha');
    expect(q2.anchorLord).toBe('Saturn');
    expect(q2.targetHouseRashi.iast).toBe('Mithuna');

    // Sun is in Vrishchika -> 5th from Vrishchika is Meena (lord Mars in Simha)
    expect(q3.anchorType).toBe('Surya');
    expect(q3.anchorRashi.iast).toBe('Vṛścika');
    expect(q3.anchorLord).toBe('Mars');
    expect(q3.targetHouseRashi.iast).toBe('Mīna');

    // Jupiter is in Simha -> 5th from Simha is Dhanu (lord Sun in Vrishchika)
    expect(q4.anchorType).toBe('Guru');
    expect(q4.anchorRashi.iast).toBe('Siṃha');
    expect(q4.anchorLord).toBe('Sun');
    expect(q4.targetHouseRashi.iast).toBe('Dhanu');

    // Verify slot progression 1 -> 2 -> 3 -> 4 -> null -> reset to 1
    let streak: LagnaStreak | null = null;
    const winA = '2026-12-15T16:50:00.000Z';
    const winB = '2026-12-15T19:00:00.000Z';
    expect(getNextQuestionSlot(streak, 3, winA)).toBe(1);
    streak = recordLagnaPrediction(streak, 3, '2026-12-15', '20:13', winA);
    expect(getNextQuestionSlot(streak, 3, winA)).toBe(2);
    streak = recordLagnaPrediction(streak, 3, '2026-12-15', '20:15', winA);
    expect(getNextQuestionSlot(streak, 3, winA)).toBe(3);
    streak = recordLagnaPrediction(streak, 3, '2026-12-15', '20:17', winA);
    expect(getNextQuestionSlot(streak, 3, winA)).toBe(4);
    streak = recordLagnaPrediction(streak, 3, '2026-12-15', '20:20', winA);
    expect(getNextQuestionSlot(streak, 3, winA)).toBeNull();
    // Different Lagna (4) resets back to Question 1
    expect(getNextQuestionSlot(streak, 4, winB)).toBe(1);
  });
});
