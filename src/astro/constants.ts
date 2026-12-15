import type { PlanetId, PredictionCategory, RashiInfo } from './types';

export const RASHIS: readonly RashiInfo[] = [
  { index: 0, number: 1, iast: 'Meṣa', ascii: 'Mesha', english: 'Aries', symbol: '♈', lord: 'Mars', element: 'Fire' },
  { index: 1, number: 2, iast: 'Vṛṣabha', ascii: 'Vrishabha', english: 'Taurus', symbol: '♉', lord: 'Venus', element: 'Earth' },
  { index: 2, number: 3, iast: 'Mithuna', ascii: 'Mithuna', english: 'Gemini', symbol: '♊', lord: 'Mercury', element: 'Air' },
  { index: 3, number: 4, iast: 'Karka', ascii: 'Karka', english: 'Cancer', symbol: '♋', lord: 'Moon', element: 'Water' },
  { index: 4, number: 5, iast: 'Siṃha', ascii: 'Simha', english: 'Leo', symbol: '♌', lord: 'Sun', element: 'Fire' },
  { index: 5, number: 6, iast: 'Kanyā', ascii: 'Kanya', english: 'Virgo', symbol: '♍', lord: 'Mercury', element: 'Earth' },
  { index: 6, number: 7, iast: 'Tulā', ascii: 'Tula', english: 'Libra', symbol: '♎', lord: 'Venus', element: 'Air' },
  { index: 7, number: 8, iast: 'Vṛścika', ascii: 'Vrishchika', english: 'Scorpio', symbol: '♏', lord: 'Mars', element: 'Water' },
  { index: 8, number: 9, iast: 'Dhanu', ascii: 'Dhanu', english: 'Sagittarius', symbol: '♐', lord: 'Jupiter', element: 'Fire' },
  { index: 9, number: 10, iast: 'Makara', ascii: 'Makara', english: 'Capricorn', symbol: '♑', lord: 'Saturn', element: 'Earth' },
  { index: 10, number: 11, iast: 'Kumbha', ascii: 'Kumbha', english: 'Aquarius', symbol: '♒', lord: 'Saturn', element: 'Air' },
  { index: 11, number: 12, iast: 'Mīna', ascii: 'Meena', english: 'Pisces', symbol: '♓', lord: 'Jupiter', element: 'Water' },
] as const;

export const PLANET_META: Record<
  PlanetId,
  { name: string; sanskrit: string; shortCode: string; symbol: string }
> = {
  Sun: { name: 'Sun', sanskrit: 'Sūrya', shortCode: 'Su', symbol: '☉' },
  Moon: { name: 'Moon', sanskrit: 'Candra', shortCode: 'Mo', symbol: '☽' },
  Mars: { name: 'Mars', sanskrit: 'Maṅgala', shortCode: 'Ma', symbol: '♂' },
  Mercury: { name: 'Mercury', sanskrit: 'Budha', shortCode: 'Me', symbol: '☿' },
  Jupiter: { name: 'Jupiter', sanskrit: 'Guru', shortCode: 'Ju', symbol: '♃' },
  Venus: { name: 'Venus', sanskrit: 'Śukra', shortCode: 'Ve', symbol: '♀' },
  Saturn: { name: 'Saturn', sanskrit: 'Śani', shortCode: 'Sa', symbol: '♄' },
  Rahu: { name: 'Rahu', sanskrit: 'Rāhu', shortCode: 'Ra', symbol: '☊' },
  Ketu: { name: 'Ketu', sanskrit: 'Ketu', shortCode: 'Ke', symbol: '☋' },
};

export const NAKSHATRAS: readonly { name: string; lord: PlanetId }[] = [
  { name: 'Aśvinī', lord: 'Ketu' },
  { name: 'Bharaṇī', lord: 'Venus' },
  { name: 'Kṛttikā', lord: 'Sun' },
  { name: 'Rohiṇī', lord: 'Moon' },
  { name: 'Mṛgaśira', lord: 'Mars' },
  { name: 'Ārdrā', lord: 'Rahu' },
  { name: 'Punarvasu', lord: 'Jupiter' },
  { name: 'Puṣya', lord: 'Saturn' },
  { name: 'Āśleṣā', lord: 'Mercury' },
  { name: 'Maghā', lord: 'Ketu' },
  { name: 'Pūrva Phālgunī', lord: 'Venus' },
  { name: 'Uttara Phālgunī', lord: 'Sun' },
  { name: 'Hasta', lord: 'Moon' },
  { name: 'Citrā', lord: 'Mars' },
  { name: 'Svātī', lord: 'Rahu' },
  { name: 'Viśākhā', lord: 'Jupiter' },
  { name: 'Anurādhā', lord: 'Saturn' },
  { name: 'Jyeṣṭhā', lord: 'Mercury' },
  { name: 'Mūla', lord: 'Ketu' },
  { name: 'Pūrvāṣāḍhā', lord: 'Venus' },
  { name: 'Uttarāṣāḍhā', lord: 'Sun' },
  { name: 'Śravaṇa', lord: 'Moon' },
  { name: 'Dhaniṣṭhā', lord: 'Mars' },
  { name: 'Śatabhiṣā', lord: 'Rahu' },
  { name: 'Pūrva Bhādrapada', lord: 'Jupiter' },
  { name: 'Uttara Bhādrapada', lord: 'Saturn' },
  { name: 'Revatī', lord: 'Mercury' },
] as const;

export const CATEGORY_CONFIG: Record<
  PredictionCategory,
  {
    targetHouse: 5 | 7;
    houseLabel: string;
    shortDescription: string;
    sampleQuestions: string[];
  }
> = {
  'Stock Market': {
    targetHouse: 5,
    houseLabel: 'Stock Market Prashna',
    shortDescription:
      'Lagna-based Prashna Kundali Muhurt analysis for Stock Market decisions.',
    sampleQuestions: [
      'Is today favourable for buying equity positions or positional trades?',
      'Will my short-term stock market investment give positive returns?',
      'Is this Prashna moment auspicious to enter a new trade?',
    ],
  },
  Marriage: {
    targetHouse: 7,
    houseLabel: 'Marriage Prashna',
    shortDescription:
      'Lagna-based Prashna Kundali Muhurt analysis for Marriage & partnerships.',
    sampleQuestions: [
      'Is this marriage proposal favourable for long-term harmony?',
      'Will marriage talks move forward positively at this time?',
      'Is the current Prashna auspicious for finalizing a match?',
    ],
  },
};
