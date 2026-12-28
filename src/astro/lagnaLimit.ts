import type { QuestionSlot } from './types';

export const MAX_PREDICTIONS_PER_LAGNA = 4;
const WINDOW_MATCH_TOLERANCE_MS = 5 * 60 * 1000;

export interface LagnaStreak {
  lagnaIndex: number;
  usedCount: number;
  date: string;
  time: string;
  windowEndUtcIso: string;
}

export function isSameLagnaWindow(
  streak: LagnaStreak | null,
  currentLagnaIndex: number,
  currentWindowEndUtcIso?: string
): boolean {
  if (!streak || streak.lagnaIndex !== currentLagnaIndex) {
    return false;
  }
  if (!currentWindowEndUtcIso || !streak.windowEndUtcIso) {
    return false;
  }
  const storedEndMs = Date.parse(streak.windowEndUtcIso);
  const currentEndMs = Date.parse(currentWindowEndUtcIso);
  if (Number.isNaN(storedEndMs) || Number.isNaN(currentEndMs)) {
    return false;
  }
  return Math.abs(storedEndMs - currentEndMs) <= WINDOW_MATCH_TOLERANCE_MS;
}

export function getRemainingPredictions(
  streak: LagnaStreak | null,
  currentLagnaIndex: number,
  currentWindowEndUtcIso?: string
): number {
  if (!isSameLagnaWindow(streak, currentLagnaIndex, currentWindowEndUtcIso)) {
    return MAX_PREDICTIONS_PER_LAGNA;
  }
  return Math.max(0, MAX_PREDICTIONS_PER_LAGNA - streak!.usedCount);
}

export function getNextQuestionSlot(
  streak: LagnaStreak | null,
  currentLagnaIndex: number,
  currentWindowEndUtcIso?: string
): QuestionSlot | null {
  if (!isSameLagnaWindow(streak, currentLagnaIndex, currentWindowEndUtcIso)) {
    return 1;
  }
  if (streak!.usedCount >= MAX_PREDICTIONS_PER_LAGNA) {
    return null;
  }
  return (streak!.usedCount + 1) as QuestionSlot;
}

export function canPredictForLagna(
  streak: LagnaStreak | null,
  currentLagnaIndex: number,
  currentWindowEndUtcIso?: string
): boolean {
  return getRemainingPredictions(streak, currentLagnaIndex, currentWindowEndUtcIso) > 0;
}

export function recordLagnaPrediction(
  streak: LagnaStreak | null,
  currentLagnaIndex: number,
  date: string,
  time: string,
  windowEndUtcIso: string
): LagnaStreak {
  if (!isSameLagnaWindow(streak, currentLagnaIndex, windowEndUtcIso)) {
    return {
      lagnaIndex: currentLagnaIndex,
      usedCount: 1,
      date,
      time,
      windowEndUtcIso,
    };
  }
  return {
    lagnaIndex: currentLagnaIndex,
    usedCount: Math.min(MAX_PREDICTIONS_PER_LAGNA, streak!.usedCount + 1),
    date,
    time,
    windowEndUtcIso,
  };
}
