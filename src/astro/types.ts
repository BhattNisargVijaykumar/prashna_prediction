export type PredictionCategory = 'Stock Market' | 'Marriage';

export type QuestionSlot = 1 | 2 | 3 | 4;

export type AnchorType = 'Lagna' | 'Chandra' | 'Surya' | 'Guru';

export type PlanetId =
  | 'Sun'
  | 'Moon'
  | 'Mars'
  | 'Mercury'
  | 'Jupiter'
  | 'Venus'
  | 'Saturn'
  | 'Rahu'
  | 'Ketu';

export interface RashiInfo {
  index: number; // 0..11 (Meṣa=0, Vṛṣabha=1, ..., Mīna=11)
  number: number; // 1..12
  iast: string;
  ascii: string;
  english: string;
  symbol: string;
  lord: PlanetId;
  element: 'Fire' | 'Earth' | 'Air' | 'Water';
}

export interface LocationInfo {
  name: string;
  displayName: string;
  latitude: number;
  longitude: number;
  timezone: string;
  source: 'gps' | 'gazetteer' | 'search' | 'manual';
}

export interface PlanetPosition {
  id: PlanetId;
  name: string;
  sanskritName: string;
  shortCode: string;
  longitude: number; // Sidereal 0..360
  rashiIndex: number; // 0..11
  rashiName: string;
  rashiEnglish: string;
  degreeInRashi: number; // 0..30
  dms: string;
  house: number; // 1..12 whole-sign house from Lagna
  nakshatraName: string;
  nakshatraPada: number; // 1..4
  nakshatraLord: PlanetId;
  isRetrograde: boolean;
  rashiLord: PlanetId;
}

export interface HouseInfo {
  houseNumber: number; // 1..12
  rashi: RashiInfo;
  planets: PlanetPosition[];
}

export interface NextLagnaInfo {
  rashi: RashiInfo;
  utcIso: string;
  date: string; // YYYY-MM-DD in location timezone
  displayDate: string; // DD/MM/YYYY
  time24: string; // HH:mm in location timezone
  time12: string; // h:mm AM/PM
  minutesUntil: number;
}

export interface KundaliChart {
  input: {
    location: LocationInfo;
    date: string; // YYYY-MM-DD
    time: string; // HH:mm
    utcIso: string;
    timezone: string;
    utcOffsetLabel: string;
  };
  julianDay: number;
  ayanamshaDegrees: number;
  ayanamshaDms: string;
  ascendantLongitude: number;
  lagnaRashiIndex: number;
  lagnaRashi: RashiInfo;
  lagnaDegreeInRashi: number;
  lagnaDms: string;
  lagnaNakshatraName: string;
  lagnaNakshatraPada: number;
  lagnaLord: PlanetId;
  lagnaLordPosition: PlanetPosition;
  nextLagna: NextLagnaInfo;
  planets: PlanetPosition[];
  houses: HouseInfo[];
}

export type DirectionalBias = 'CALL' | 'PUT' | 'NO-TRADE';
export type StockQuestionIntent = 'CALL' | 'PUT' | 'BUY' | 'SELL' | 'GENERAL';
export type ConfidenceStrength = 'Weak' | 'Moderate' | 'Strong';
export type RoleStatusTag = 'Favorable' | 'Cautious' | 'Retrograde' | 'Afflicted';

export interface HouseLordBreakdownRow {
  role: string;
  houseLabel: string;
  signAndLord: string;
  currentPlacement: string;
  statusTag: RoleStatusTag;
  meaning: string;
}

export interface StockMarketPrashnaAnalysis {
  bias: DirectionalBias;
  biasLabel: string;
  questionIntent: StockQuestionIntent;
  directAnswer: string;
  score: number; // -100 to +100
  strength: ConfidenceStrength;
  layerScores: {
    placement: number;
    sambandha: number;
    tajikaTiming: number;
    moonCondition: number;
    anchorAlignment: number;
  };
  tajikaSignal: 'Applying (Ithasala)' | 'Separating (Easrapha)' | 'Neutral';
  tajikaNote: string;
  moonNote: string;
  sambandhaNotes: string[];
  breakdownRows: HouseLordBreakdownRow[];
  disclaimer: string;
}

export interface NextGoodStockTimeInfo {
  found: boolean;
  date: string; // YYYY-MM-DD in location timezone
  displayDate: string; // DD/MM/YYYY
  time24: string; // HH:mm
  time12: string; // h:mm AM/PM
  utcIso: string;
  minutesUntil: number;
  lagnaName: string;
  biasLabel: string;
  score: number;
  directAnswer: string;
}

export interface PrashnaPredictionResult {
  category: PredictionCategory;
  questionNumber: QuestionSlot;
  anchorType: AnchorType;
  anchorRashi: RashiInfo;
  anchorLord: PlanetId;
  anchorLordRashi: RashiInfo;
  targetHouseNumber: 5 | 7;
  targetHouseLabel: string;
  targetHouseRashi: RashiInfo;
  lagnaRashi: RashiInfo;
  lagnaLord: PlanetId;
  lagnaLordName: string;
  lagnaLordRashi: RashiInfo;
  isFavourable: boolean;
  verdictTitle: string;
  verdictSummary: string;
  ruleExplanation: string;
  stockMarketAnalysis?: StockMarketPrashnaAnalysis;
  nextGoodStockTime?: NextGoodStockTimeInfo;
  kundali: KundaliChart;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  createdAt: string;
  queryText: string;
  category: PredictionCategory;
  locationName: string;
  date: string;
  time: string;
  prediction?: PrashnaPredictionResult;
}
