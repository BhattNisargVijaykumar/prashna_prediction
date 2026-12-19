import type { LagnaStreak } from '../astro/lagnaLimit';
import type { AnchorType, PredictionCategory, QuestionSlot } from '../astro/types';

const STORAGE_KEY = 'prashna_kundali_local_db_v1';

export interface StoredPredictionRecord {
  id: string;
  questionNumber: QuestionSlot;
  anchorType: AnchorType;
  lagnaIndex: number;
  lagnaName: string;
  category: PredictionCategory;
  locationName: string;
  date: string;
  time: string;
  queryText: string;
  isFavourable: boolean;
  createdAt: string;
}

export interface PrashnaLocalDbState {
  streak: LagnaStreak | null;
  history: StoredPredictionRecord[];
}

const DEFAULT_DB_STATE: PrashnaLocalDbState = {
  streak: null,
  history: [],
};

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return null;
}

export function loadPrashnaDb(): PrashnaLocalDbState {
  const storage = getStorage();
  if (!storage) return { ...DEFAULT_DB_STATE };

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DB_STATE };
    const parsed = JSON.parse(raw) as Partial<PrashnaLocalDbState>;
    return {
      streak: parsed.streak ?? null,
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch {
    return { ...DEFAULT_DB_STATE };
  }
}

export function savePrashnaDb(state: PrashnaLocalDbState): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota exceeded or restricted storage errors
  }
}

export function clearPrashnaDbStreak(): PrashnaLocalDbState {
  const current = loadPrashnaDb();
  const next: PrashnaLocalDbState = {
    streak: null,
    history: current.history,
  };
  savePrashnaDb(next);
  return next;
}
