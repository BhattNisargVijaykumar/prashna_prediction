import type { LocationInfo } from '../astro/types';

export interface GazetteerEntry extends LocationInfo {
  keywords: string[];
}

export const BUILTIN_LOCATIONS: readonly GazetteerEntry[] = [
  {
    name: 'Naroda, Ahmedabad',
    displayName: 'Naroda, Ahmedabad, Gujarat, India',
    latitude: 23.0686,
    longitude: 72.6536,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['naroda', 'ahmedabad', 'naroda ahmedabad', 'gujarat', 'amdavad'],
  },
  {
    name: 'Ahmedabad',
    displayName: 'Ahmedabad, Gujarat, India',
    latitude: 23.0225,
    longitude: 72.5714,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['ahmedabad', 'amdavad', 'gujarat'],
  },
  {
    name: 'Gandhinagar',
    displayName: 'Gandhinagar, Gujarat, India',
    latitude: 23.2156,
    longitude: 72.6369,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['gandhinagar', 'gujarat'],
  },
  {
    name: 'Surat',
    displayName: 'Surat, Gujarat, India',
    latitude: 21.1702,
    longitude: 72.8311,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['surat', 'gujarat'],
  },
  {
    name: 'Vadodara',
    displayName: 'Vadodara, Gujarat, India',
    latitude: 22.3072,
    longitude: 73.1812,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['vadodara', 'baroda', 'gujarat'],
  },
  {
    name: 'Rajkot',
    displayName: 'Rajkot, Gujarat, India',
    latitude: 22.3039,
    longitude: 70.8022,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['rajkot', 'gujarat'],
  },
  {
    name: 'Mumbai',
    displayName: 'Mumbai, Maharashtra, India',
    latitude: 19.076,
    longitude: 72.8777,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['mumbai', 'bombay', 'bse', 'nse', 'maharashtra'],
  },
  {
    name: 'New Delhi',
    displayName: 'New Delhi, Delhi, India',
    latitude: 28.6139,
    longitude: 77.209,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['delhi', 'new delhi', 'ncr'],
  },
  {
    name: 'Bengaluru',
    displayName: 'Bengaluru, Karnataka, India',
    latitude: 12.9716,
    longitude: 77.5946,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['bengaluru', 'bangalore', 'karnataka'],
  },
  {
    name: 'Pune',
    displayName: 'Pune, Maharashtra, India',
    latitude: 18.5204,
    longitude: 73.8567,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['pune', 'maharashtra'],
  },
  {
    name: 'Hyderabad',
    displayName: 'Hyderabad, Telangana, India',
    latitude: 17.385,
    longitude: 78.4867,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['hyderabad', 'telangana'],
  },
  {
    name: 'Chennai',
    displayName: 'Chennai, Tamil Nadu, India',
    latitude: 13.0827,
    longitude: 80.2707,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['chennai', 'madras', 'tamil nadu'],
  },
  {
    name: 'Kolkata',
    displayName: 'Kolkata, West Bengal, India',
    latitude: 22.5726,
    longitude: 88.3639,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['kolkata', 'calcutta', 'west bengal'],
  },
  {
    name: 'Jaipur',
    displayName: 'Jaipur, Rajasthan, India',
    latitude: 26.9124,
    longitude: 75.7873,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['jaipur', 'rajasthan'],
  },
  {
    name: 'Varanasi',
    displayName: 'Varanasi, Uttar Pradesh, India',
    latitude: 25.3176,
    longitude: 82.9739,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['varanasi', 'kashi', 'banaras'],
  },
  {
    name: 'Ujjain',
    displayName: 'Ujjain, Madhya Pradesh, India',
    latitude: 23.1765,
    longitude: 75.7885,
    timezone: 'Asia/Kolkata',
    source: 'gazetteer',
    keywords: ['ujjain', 'madhya pradesh'],
  },
  {
    name: 'New York',
    displayName: 'New York, NY, United States',
    latitude: 40.7128,
    longitude: -74.006,
    timezone: 'America/New_York',
    source: 'gazetteer',
    keywords: ['new york', 'nyc', 'wall street', 'nyse', 'usa'],
  },
  {
    name: 'London',
    displayName: 'London, United Kingdom',
    latitude: 51.5072,
    longitude: -0.1276,
    timezone: 'Europe/London',
    source: 'gazetteer',
    keywords: ['london', 'uk', 'england'],
  },
  {
    name: 'Dubai',
    displayName: 'Dubai, United Arab Emirates',
    latitude: 25.2048,
    longitude: 55.2708,
    timezone: 'Asia/Dubai',
    source: 'gazetteer',
    keywords: ['dubai', 'uae'],
  },
  {
    name: 'Singapore',
    displayName: 'Singapore',
    latitude: 1.3521,
    longitude: 103.8198,
    timezone: 'Asia/Singapore',
    source: 'gazetteer',
    keywords: ['singapore'],
  },
];

export function searchBuiltinLocations(query: string): LocationInfo[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return BUILTIN_LOCATIONS.slice(0, 6);
  }
  const tokens = normalized.split(/[\s,]+/).filter(Boolean);
  return BUILTIN_LOCATIONS.filter((loc) => {
    const haystack = `${loc.name} ${loc.displayName} ${loc.keywords.join(' ')}`.toLowerCase();
    return tokens.every((tok) => haystack.includes(tok));
  });
}
