export const MAX_PREDICTIONS_PER_LAGNA = 4;

export interface LagnaStreak {
  lagnaIndex: number;
  usedCount: number;
}

export function getRemainingPredictions(
  streak: LagnaStreak | null,
  currentLagnaIndex: number
): number {
  if (!streak || streak.lagnaIndex !== currentLagnaIndex) {
    return MAX_PREDICTIONS_PER_LAGNA;
  }
  return Math.max(0, MAX_PREDICTIONS_PER_LAGNA - streak.usedCount);
}

export function canPredictForLagna(
  streak: LagnaStreak | null,
  currentLagnaIndex: number
): boolean {
  return getRemainingPredictions(streak, currentLagnaIndex) > 0;
}

export function recordLagnaPrediction(
  streak: LagnaStreak | null,
  currentLagnaIndex: number
): LagnaStreak {
  if (!streak || streak.lagnaIndex !== currentLagnaIndex) {
    return { lagnaIndex: currentLagnaIndex, usedCount: 1 };
  }
  return {
    lagnaIndex: currentLagnaIndex,
    usedCount: Math.min(MAX_PREDICTIONS_PER_LAGNA, streak.usedCount + 1),
  };
}
