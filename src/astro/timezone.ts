/**
 * Converts a local wall-clock date & time in a specific IANA timezone
 * into an exact UTC Date and formatted offset label (e.g. "UTC+05:30").
 */
export interface ZonedDateTimeResult {
  utcDate: Date;
  offsetMinutes: number;
  offsetLabel: string;
  timezone: string;
}

function getWallClockAsUtcMs(utcMs: number, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(new Date(utcMs));
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }

  const hour = map.hour === 24 ? 0 : map.hour;
  return Date.UTC(map.year, map.month - 1, map.day, hour, map.minute, map.second);
}

export function formatUtcOffset(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(Math.round(offsetMinutes));
  const hrs = String(Math.floor(abs / 60)).padStart(2, '0');
  const mins = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${hrs}:${mins}`;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function estimateTimezoneFromLongitude(longitude: number): string {
  // For India (roughly 68°E..97.5°E), prefer Asia/Kolkata (+05:30)
  if (longitude >= 68 && longitude <= 97.5) {
    return 'Asia/Kolkata';
  }
  const offsetHours = Math.round(longitude / 15);
  if (offsetHours === 0) return 'UTC';
  // Etc/GMT signs are inverted relative to standard UTC offsets
  const etcSign = offsetHours > 0 ? '-' : '+';
  return `Etc/GMT${etcSign}${Math.abs(offsetHours)}`;
}

export function zonedDateTimeToUtc(
  dateStr: string,
  timeStr: string,
  timeZone: string
): ZonedDateTimeResult {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  const timeMatch = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr.trim());
  if (!dateMatch || !timeMatch) {
    throw new Error('Invalid date or time format. Expected YYYY-MM-DD and HH:mm.');
  }

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const second = timeMatch[3] ? Number(timeMatch[3]) : 0;

  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const wallTargetMs = Date.UTC(year, month - 1, day, hour, minute, second);

  // Two-pass convergence handles DST transitions accurately
  const offset1Ms = getWallClockAsUtcMs(wallTargetMs, safeTz) - wallTargetMs;
  const guessUtcMs = wallTargetMs - offset1Ms;
  const offset2Ms = getWallClockAsUtcMs(guessUtcMs, safeTz) - guessUtcMs;
  const finalUtcMs = wallTargetMs - offset2Ms;

  const offsetMinutes = Math.round(offset2Ms / 60000);
  return {
    utcDate: new Date(finalUtcMs),
    offsetMinutes,
    offsetLabel: formatUtcOffset(offsetMinutes),
    timezone: safeTz,
  };
}

export interface FormattedZonedDateTime {
  date: string; // YYYY-MM-DD
  displayDate: string; // DD/MM/YYYY
  time24: string; // HH:mm
  time12: string; // h:mm AM/PM
}

export function formatUtcInTimeZone(
  utcDate: Date,
  timeZone: string
): FormattedZonedDateTime {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(utcDate);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }
  const h24 = map.hour === '24' ? '00' : map.hour;
  const hNum = Number(h24);
  const period = hNum >= 12 ? 'PM' : 'AM';
  const h12 = hNum % 12 === 0 ? 12 : hNum % 12;

  return {
    date: `${map.year}-${map.month}-${map.day}`,
    displayDate: `${map.day}/${map.month}/${map.year}`,
    time24: `${h24}:${map.minute}`,
    time12: `${h12}:${map.minute} ${period}`,
  };
}
