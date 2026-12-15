import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Heart,
  RotateCcw,
  Send,
  Sparkles,
  Stars,
  XCircle,
} from 'lucide-react';
import { CATEGORY_CONFIG } from './astro/constants';
import { calculateKundali, evaluatePrashnaPrediction } from './astro/kundali';
import {
  canPredictForLagna,
  getRemainingPredictions,
  MAX_PREDICTIONS_PER_LAGNA,
  recordLagnaPrediction,
  type LagnaStreak,
} from './astro/lagnaLimit';
import type {
  ChatMessage,
  LocationInfo,
  NextLagnaInfo,
  PrashnaPredictionResult,
  PredictionCategory,
} from './astro/types';
import { KundaliCharts } from './components/KundaliCharts';
import { LocationInput } from './components/LocationInput';
import { PlanetaryTable } from './components/PlanetaryTable';
import { BUILTIN_LOCATIONS } from './data/locations';
import { resolveLocationText } from './services/geocoding';

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentTimeString(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${min}`;
}

function formatDisplayDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function formatDisplayTime(hhmm: string): string {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!match) return hhmm;
  const h24 = Number(match[1]);
  const mins = match[2];
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins} ${period}`;
}

function formatDurationMinutes(totalMinutes: number): string {
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

function formatNextLagnaTime(next: NextLagnaInfo, currentDate: string): string {
  return next.date !== currentDate ? `${next.displayDate} ${next.time12}` : next.time12;
}

interface ValidationErrors {
  location?: string;
  date?: string;
  time?: string;
  category?: string;
  query?: string;
  limit?: string;
}

export function App() {
  const [location, setLocation] = useState<LocationInfo | null>(null);
  const [locationText, setLocationText] = useState('');
  const [date, setDate] = useState<string>(getTodayDateString);
  const [time, setTime] = useState<string>(getCurrentTimeString);
  const [category, setCategory] = useState<PredictionCategory | ''>('');
  const [queryInput, setQueryInput] = useState('');
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [chartStyle, setChartStyle] = useState<'north' | 'south'>('north');
  const [lagnaStreak, setLagnaStreak] = useState<LagnaStreak | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const activePrediction: PrashnaPredictionResult | null = useMemo(() => {
    if (activeMessageId) {
      const found = messages.find((m) => m.id === activeMessageId && m.prediction);
      if (found?.prediction) return found.prediction;
    }
    const lastAssistant = [...messages].reverse().find((m) => m.prediction);
    return lastAssistant?.prediction ?? null;
  }, [activeMessageId, messages]);

  // Always evaluate the current input coordinates/date/time so we know the active Lagna & quota live
  const liveInputChart = useMemo(() => {
    if (!location || !date || !time) return null;
    try {
      return calculateKundali(location, date, time);
    } catch {
      return null;
    }
  }, [location, date, time]);

  // Live preview prediction when inputs are ready before the first query is submitted
  const previewPrediction: PrashnaPredictionResult | null = useMemo(() => {
    if (activePrediction || !location || !date || !time) return null;
    try {
      const previewCategory: PredictionCategory = category || 'Stock Market';
      return evaluatePrashnaPrediction(location, date, time, previewCategory);
    } catch {
      return null;
    }
  }, [activePrediction, location, date, time, category]);

  const displayedPrediction = activePrediction ?? previewPrediction;

  const remainingPredictions = liveInputChart
    ? getRemainingPredictions(lagnaStreak, liveInputChart.lagnaRashiIndex)
    : MAX_PREDICTIONS_PER_LAGNA;
  const isLimitExhausted = Boolean(liveInputChart && remainingPredictions === 0);
  const didLagnaChangeFromStreak = Boolean(
    liveInputChart && lagnaStreak && lagnaStreak.lagnaIndex !== liveInputChart.lagnaRashiIndex
  );

  useEffect(() => {
    if (!isLimitExhausted) {
      setErrors((prev) => (prev.limit ? { ...prev, limit: undefined } : prev));
    }
  }, [isLimitExhausted]);

  const handleLoadNarodaExample = () => {
    const naroda = BUILTIN_LOCATIONS[0]; // Naroda, Ahmedabad
    setLocation(naroda);
    setLocationText(naroda.name);
    setDate('2026-12-15');
    setTime('20:13');
    setCategory('Stock Market');
    setQueryInput('Is this Prashna time favourable for entering a Stock Market trade?');
    setErrors({});
  };

  const handleResetChat = () => {
    setMessages([]);
    setActiveMessageId(null);
    setLagnaStreak(null);
    setQueryInput('');
    setErrors({});
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSubmitting) return;

    const nextErrors: ValidationErrors = {};
    let resolvedLoc = location;

    setIsSubmitting(true);
    try {
      if (!resolvedLoc && locationText.trim()) {
        resolvedLoc = await resolveLocationText(locationText.trim());
        if (resolvedLoc) {
          setLocation(resolvedLoc);
          setLocationText(resolvedLoc.name);
        }
      }

      if (!resolvedLoc) {
        nextErrors.location =
          'Location is mandatory. Use GPS or select a city (e.g. Naroda, Ahmedabad).';
      }
      if (!date.trim()) {
        nextErrors.date = 'Date is mandatory.';
      }
      if (!time.trim()) {
        nextErrors.time = 'Time is mandatory.';
      }
      if (!category) {
        nextErrors.category = 'Please choose Topic.';
      }
      if (!queryInput.trim()) {
        nextErrors.query = 'Please enter your question description.';
      }

      if (Object.keys(nextErrors).length > 0 || !resolvedLoc || !category) {
        setErrors(nextErrors);
        return;
      }

      const question = queryInput.trim();
      const prediction = evaluatePrashnaPrediction(resolvedLoc, date, time, category);
      const currentLagnaIdx = prediction.kundali.lagnaRashiIndex;

      if (!canPredictForLagna(lagnaStreak, currentLagnaIdx)) {
        const next = prediction.kundali.nextLagna;
        const resetAt = formatNextLagnaTime(next, date);
        const duration = formatDurationMinutes(next.minutesUntil);
        setErrors({
          limit: `0/${MAX_PREDICTIONS_PER_LAGNA} predictions remaining — Maximum ${MAX_PREDICTIONS_PER_LAGNA} predictions reached for continuous ${prediction.kundali.lagnaRashi.iast} (${prediction.kundali.lagnaRashi.english}) Lagna. Next Lagna ${next.rashi.iast} (${next.rashi.english}) starts at ${resetAt} (in ${duration}), when you can predict 4 questions again.`,
        });
        return;
      }

      setErrors({});
      setLagnaStreak((prev) => recordLagnaPrediction(prev, currentLagnaIdx));

      const nowIso = new Date().toISOString();
      const userId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const botId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const userMsg: ChatMessage = {
        id: userId,
        role: 'user',
        createdAt: nowIso,
        queryText: question,
        category,
        locationName: resolvedLoc.name,
        date,
        time,
      };

      const botMsg: ChatMessage = {
        id: botId,
        role: 'assistant',
        createdAt: nowIso,
        queryText: question,
        category,
        locationName: resolvedLoc.name,
        date,
        time,
        prediction,
      };

      setMessages((prev) => [...prev, userMsg, botMsg]);
      setActiveMessageId(botId);
      setQueryInput('');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="celestial-bg min-h-screen text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-amber-500/15 bg-slate-950/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300 shadow-lg shadow-amber-500/10">
              <Stars className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-serif text-xl font-bold tracking-wide text-amber-100 sm:text-2xl">
                Prashna Kundali AI
              </h1>
              <p className="text-xs text-slate-400">
                Lagna-Based Sidereal Prediction Chatbot • Stock Market &amp; Marriage
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadNarodaExample}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-500/20"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              Load Naroda Example (15/12/2026 8:13 PM)
            </button>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleResetChat}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear Chat
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Responsive Layout */}
      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:py-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* LEFT COLUMN: Mandatory Inputs + Chatbot Thread + Query Description Box */}
          <section className="flex flex-col gap-4 lg:col-span-5">
            {/* Mandatory Inputs Form Card */}
            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-2xl border border-amber-500/25 bg-slate-900/85 p-4 shadow-2xl backdrop-blur-md sm:p-5"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <h2 className="font-serif text-lg font-semibold text-amber-200">
                    Prashna Details
                  </h2>
                  <p className="text-xs text-slate-400">
                    All 3 chart inputs + prediction type are mandatory
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    data-testid="lagna-quota-badge"
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                      isLimitExhausted
                        ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                        : didLagnaChangeFromStreak
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                          : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                    }`}
                  >
                    {remainingPredictions}/{MAX_PREDICTIONS_PER_LAGNA} predictions
                    {liveInputChart ? ` • ${liveInputChart.lagnaRashi.iast}` : ''}
                  </span>
                </div>
              </div>

              {liveInputChart && (
                <div
                  className={`mb-4 flex flex-wrap items-center justify-between gap-1.5 rounded-xl border px-3 py-2 text-[11px] ${
                    isLimitExhausted
                      ? 'border-rose-500/40 bg-rose-950/35 text-rose-200'
                      : 'border-amber-500/20 bg-slate-950/65 text-slate-300'
                  }`}
                >
                  <span>
                    <strong className={isLimitExhausted ? 'text-rose-300' : 'text-amber-200'}>
                      {remainingPredictions}/{MAX_PREDICTIONS_PER_LAGNA} predictions
                    </strong>{' '}
                    left in {liveInputChart.lagnaRashi.iast} Lagna
                  </span>
                  <span className="text-slate-400">
                    Next Lagna:{' '}
                    <strong className="text-amber-200">
                      {liveInputChart.nextLagna.rashi.iast}
                    </strong>{' '}
                    starts at{' '}
                    <strong className="font-mono text-emerald-300">
                      {formatNextLagnaTime(liveInputChart.nextLagna, date)}
                    </strong>{' '}
                    (in {formatDurationMinutes(liveInputChart.nextLagna.minutesUntil)}) → resets to
                    4/4
                  </span>
                </div>
              )}

              <div className="space-y-4">
                {/* 1st Mandatory Input: Location */}
                <div>
                  <LocationInput
                    value={location}
                    queryText={locationText}
                    onQueryTextChange={setLocationText}
                    onChange={(loc) => {
                      setLocation(loc);
                      if (loc) setErrors((prev) => ({ ...prev, location: undefined }));
                    }}
                    error={errors.location}
                  />
                  {/* Quick Location Chips */}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {BUILTIN_LOCATIONS.slice(0, 4).map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          setLocation(preset);
                          setLocationText(preset.name);
                          setErrors((prev) => ({ ...prev, location: undefined }));
                        }}
                        className={`rounded-lg border px-2 py-0.5 text-[11px] transition ${
                          location?.name === preset.name
                            ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                            : 'border-slate-700/80 bg-slate-950/70 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                        }`}
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2nd & 3rd Mandatory Inputs: Date & Time */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor="prashna-date"
                        className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-200/90"
                      >
                        <Calendar className="h-3.5 w-3.5 text-amber-400" />
                        2. Date <span className="text-rose-400">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setDate(getTodayDateString());
                          setErrors((prev) => ({ ...prev, date: undefined }));
                        }}
                        className="text-[11px] font-medium text-amber-300/80 hover:text-amber-200"
                      >
                        Today
                      </button>
                    </div>
                    <input
                      id="prashna-date"
                      type="date"
                      required
                      value={date}
                      onChange={(e) => {
                        setDate(e.target.value);
                        setErrors((prev) => ({ ...prev, date: undefined }));
                      }}
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 px-3 py-2 text-sm text-slate-100 focus:border-amber-400/70 focus:outline-none focus:ring-2 focus:ring-amber-400/20"
                    />
                    {date && (
                      <p className="mt-1 font-mono text-[11px] text-slate-400">
                        Selected: {formatDisplayDate(date)}
                      </p>
                    )}
                    {errors.date && <p className="mt-1 text-xs text-rose-400">{errors.date}</p>}
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor="prashna-time"
                        className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-200/90"
                      >
                        <Clock className="h-3.5 w-3.5 text-amber-400" />
                        3. Time <span className="text-rose-400">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setTime(getCurrentTimeString());
                          setErrors((prev) => ({ ...prev, time: undefined }));
                        }}
                        className="text-[11px] font-medium text-amber-300/80 hover:text-amber-200"
                      >
                        Now
                      </button>
                    </div>
                    <input
                      id="prashna-time"
                      type="time"
                      required
                      value={time}
                      onChange={(e) => {
                        setTime(e.target.value);
                        setErrors((prev) => ({ ...prev, time: undefined }));
                      }}
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 px-3 py-2 text-sm text-slate-100 focus:border-amber-400/70 focus:outline-none focus:ring-2 focus:ring-amber-400/20"
                    />
                    {time && (
                      <p className="mt-1 font-mono text-[11px] text-slate-400">
                        Selected: {formatDisplayTime(time)}
                      </p>
                    )}
                    {errors.time && <p className="mt-1 text-xs text-rose-400">{errors.time}</p>}
                  </div>
                </div>

                {/* Prediction Type Dropdown */}
                <div>
                  <label
                    htmlFor="prashna-category"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-200/90"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                    4. Prediction Topic <span className="text-rose-400">*</span>
                  </label>
                  <select
                    id="prashna-category"
                    value={category}
                    onChange={(e) => {
                      const val = e.target.value as PredictionCategory | '';
                      setCategory(val);
                      setErrors((prev) => ({ ...prev, category: undefined }));
                    }}
                    className={`w-full rounded-xl border bg-slate-950/90 px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 ${
                      errors.category
                        ? 'border-rose-500/70 focus:ring-rose-500/30'
                        : 'border-slate-700/80 focus:border-amber-400/70 focus:ring-amber-400/20'
                    }`}
                  >
                    <option value="">-- Select Prediction Option --</option>
                    <option value="Stock Market">Stock Market</option>
                    <option value="Marriage">Marriage</option>
                  </select>
                  {category && (
                    <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-[11px] text-slate-300">
                      {category === 'Stock Market' ? (
                        <Briefcase className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      ) : (
                        <Heart className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                      )}
                      <span>{CATEGORY_CONFIG[category].shortDescription}</span>
                    </div>
                  )}
                  {errors.category && (
                    <p className="mt-1 text-xs text-rose-400">{errors.category}</p>
                  )}
                </div>

                {/* Description / Query Input + "Answer This" Submit Button */}
                <div className="space-y-2 rounded-xl border border-amber-500/25 bg-slate-950/65 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label
                      htmlFor="prashna-query"
                      className="block text-xs font-semibold uppercase tracking-wider text-amber-200"
                    >
                      5. Your Question / Description <span className="text-rose-400">*</span>
                    </label>
                    {liveInputChart && (
                      <span
                        className={`text-[11px] font-medium ${
                          isLimitExhausted
                            ? 'text-rose-400'
                            : didLagnaChangeFromStreak
                              ? 'text-emerald-300'
                              : 'text-slate-400'
                        }`}
                      >
                        {didLagnaChangeFromStreak
                          ? `Lagna changed to ${liveInputChart.lagnaRashi.iast} — Reset to 4/4`
                          : `${remainingPredictions}/${MAX_PREDICTIONS_PER_LAGNA} left for ${liveInputChart.lagnaRashi.iast} Lagna`}
                      </span>
                    )}
                  </div>
                  <textarea
                    id="prashna-query"
                    rows={3}
                    value={queryInput}
                    onChange={(e) => {
                      setQueryInput(e.target.value);
                      setErrors((prev) => ({ ...prev, query: undefined }));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSubmit();
                      }
                    }}
                    placeholder={
                      category
                        ? `Write your ${category} question here...`
                        : 'Write your Prashna / Muhurt question here...'
                    }
                    className={`w-full resize-none rounded-xl border bg-slate-900/90 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
                      errors.query
                        ? 'border-rose-500/70 focus:ring-rose-500/30'
                        : 'border-slate-700/80 focus:border-amber-400/70 focus:ring-amber-400/20'
                    }`}
                  />

                  {/* Sample Question Chips when a category is chosen */}
                  {category && (
                    <div className="flex flex-wrap gap-1.5">
                      {CATEGORY_CONFIG[category].sampleQuestions.map((sample) => (
                        <button
                          key={sample}
                          type="button"
                          onClick={() => {
                            setQueryInput(sample);
                            setErrors((prev) => ({ ...prev, query: undefined }));
                          }}
                          className="rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1 text-left text-[11px] text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200"
                        >
                          {sample}
                        </button>
                      ))}
                    </div>
                  )}

                  {errors.query && <p className="text-xs text-rose-400">{errors.query}</p>}

                  {(errors.location || errors.date || errors.time || errors.category || errors.query) && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-rose-500/45 bg-rose-950/40 p-2.5 text-xs text-rose-200"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                      <span>
                        Please fill all required fields (Location, Date, Time, Prediction Topic,
                        and Question Description) before predicting Muhurt.
                      </span>
                    </div>
                  )}

                  {(isLimitExhausted || errors.limit) && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-rose-500/50 bg-rose-950/50 p-3 text-xs text-rose-200"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                      <div>
                        <div className="font-bold text-rose-300">
                          0/{MAX_PREDICTIONS_PER_LAGNA} Predictions Remaining — Limit Exhausted
                        </div>
                        <p className="mt-0.5 text-rose-200/90">
                          {errors.limit ||
                            (liveInputChart
                              ? `Maximum ${MAX_PREDICTIONS_PER_LAGNA} predictions reached while ${liveInputChart.lagnaRashi.iast} Lagna continues. Next Lagna ${liveInputChart.nextLagna.rashi.iast} (${liveInputChart.nextLagna.rashi.english}) starts at ${formatNextLagnaTime(liveInputChart.nextLagna, date)} (in ${formatDurationMinutes(liveInputChart.nextLagna.minutesUntil)}), when quota resets to 4/4.`
                              : `Maximum ${MAX_PREDICTIONS_PER_LAGNA} predictions reached for this Lagna.`)}
                        </p>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg transition disabled:opacity-60 ${
                      isLimitExhausted
                        ? 'border border-rose-500/40 bg-rose-950/60 text-rose-200 hover:bg-rose-900/60'
                        : 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500'
                    }`}
                  >
                    <Send className="h-4 w-4" />
                    {isSubmitting ? 'Predicting Muhurt…' : 'Answer This'}
                  </button>
                </div>
              </div>
            </form>

            {/* Chatbot Conversation Thread */}
            <div className="rounded-2xl border border-amber-500/20 bg-slate-900/80 p-4 shadow-xl backdrop-blur-md">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-serif text-lg font-semibold text-amber-200">
                  Prashna Chat Responses
                </h2>
                <span className="text-[11px] text-slate-400">
                  {messages.filter((m) => m.role === 'assistant').length} predictions
                </span>
              </div>

              {messages.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs leading-relaxed text-slate-300">
                  <p className="font-semibold text-amber-200">How Prashna Prediction Works:</p>
                  <ol className="mt-2 list-inside list-decimal space-y-1 text-slate-400">
                    <li>
                      Enter <strong className="text-slate-200">Location</strong> (GPS or manual),{' '}
                      <strong className="text-slate-200">Date</strong>, and{' '}
                      <strong className="text-slate-200">Time</strong>.
                    </li>
                    <li>
                      <strong className="text-slate-200">Choose Topic</strong> from the dropdown.
                    </li>
                    <li>
                      Type your question to cast the Prashna Kundali and get answer with verdict
                      alongside the full Kundali chart &amp; planetary table.
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
                  {messages.map((msg) => {
                    if (msg.role === 'user') {
                      return (
                        <div key={msg.id} className="flex justify-end">
                          <div className="max-w-[90%] rounded-2xl rounded-tr-sm border border-amber-500/30 bg-amber-500/15 px-3.5 py-2.5 text-sm text-amber-50">
                            <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[10px] font-medium text-amber-300/90">
                              <span>{msg.category}</span>
                              <span>•</span>
                              <span>{msg.locationName}</span>
                              <span>•</span>
                              <span>
                                {formatDisplayDate(msg.date)} {formatDisplayTime(msg.time)}
                              </span>
                            </div>
                            <p>{msg.queryText}</p>
                          </div>
                        </div>
                      );
                    }

                    const pred = msg.prediction!;
                    const isSelected = activePrediction === pred;

                    return (
                      <div key={msg.id} className="flex justify-start">
                        <div
                          onClick={() => setActiveMessageId(msg.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              setActiveMessageId(msg.id);
                            }
                          }}
                          className={`w-full cursor-pointer rounded-2xl rounded-tl-sm border p-3.5 transition ${
                            pred.isFavourable
                              ? 'border-emerald-500/45 bg-emerald-950/35 hover:border-emerald-400/70'
                              : 'border-rose-500/40 bg-rose-950/25 hover:border-rose-400/65'
                          } ${isSelected ? 'ring-2 ring-amber-400/40' : ''}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {pred.isFavourable ? (
                                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                              ) : (
                                <XCircle className="h-5 w-5 shrink-0 text-rose-400" />
                              )}
                              <div>
                                <div
                                  className={`text-sm font-bold ${
                                    pred.isFavourable ? 'text-emerald-300' : 'text-rose-300'
                                  }`}
                                >
                                  {pred.verdictTitle}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {pred.category} • {msg.locationName} •{' '}
                                  {formatDisplayDate(msg.date)} {formatDisplayTime(msg.time)}
                                </div>
                              </div>
                            </div>

                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                pred.isFavourable
                                  ? 'bg-emerald-500/20 text-emerald-200'
                                  : 'bg-rose-500/20 text-rose-200'
                              }`}
                            >
                              {pred.isFavourable ? 'YES' : 'NO'}
                            </span>
                          </div>

                          <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-xl border border-slate-800/90 bg-slate-950/60 p-2 text-xs">
                            <div>
                              <span className="block text-[10px] text-slate-400">
                                Lagna (Ascendant)
                              </span>
                              <span className="font-semibold text-amber-200">
                                {pred.lagnaRashi.iast} ({pred.lagnaRashi.english})
                              </span>
                            </div>
                            <div>
                              <span className="block text-[10px] text-slate-400">
                                Lagna Lord ({pred.kundali.lagnaLordPosition.sanskritName})
                              </span>
                              <span className="font-semibold text-amber-200">
                                {pred.lagnaLordRashi.iast} ({pred.lagnaLordRashi.english})
                              </span>
                            </div>
                          </div>

                          <p className="mt-2 text-xs leading-relaxed text-slate-300">
                            {pred.verdictSummary}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatEndRef} />
                </div>
              )}
            </div>
          </section>

          {/* RIGHT COLUMN: Always-Visible Kundali Chart, House Check & Full Planetary Table */}
          <section className="space-y-4 lg:col-span-7">
            {displayedPrediction ? (
              <>
                {/* Top Summary Banner */}
                <div
                  className={`rounded-2xl border p-4 shadow-xl backdrop-blur-md ${
                    activePrediction
                      ? displayedPrediction.isFavourable
                        ? 'border-emerald-500/45 bg-gradient-to-br from-emerald-950/50 to-slate-900/90'
                        : 'border-rose-500/40 bg-gradient-to-br from-rose-950/40 to-slate-900/90'
                      : 'border-amber-500/25 bg-slate-900/80'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300/90">
                        {activePrediction ? 'Active Prashna Verdict' : 'Live Kundali Preview'}
                      </span>
                      <h2 className="mt-0.5 font-serif text-2xl font-bold text-white">
                        {activePrediction
                          ? displayedPrediction.verdictTitle
                          : `${displayedPrediction.kundali.lagnaRashi.iast} Lagna (${displayedPrediction.kundali.lagnaRashi.english})`}
                      </h2>
                      <p className="mt-1 text-xs text-slate-300">
                        {displayedPrediction.kundali.input.location.displayName} •{' '}
                        {formatDisplayDate(displayedPrediction.kundali.input.date)}{' '}
                        {formatDisplayTime(displayedPrediction.kundali.input.time)} (
                        {displayedPrediction.kundali.input.utcOffsetLabel})
                      </p>
                    </div>

                    <div className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-950/75 px-3 py-2 text-xs">
                      <div>
                        <div className="text-[10px] uppercase text-slate-400">Lagna (Asc)</div>
                        <div className="font-semibold text-amber-200">
                          {displayedPrediction.lagnaRashi.symbol}{' '}
                          {displayedPrediction.lagnaRashi.iast}
                        </div>
                      </div>
                      <div className="h-7 w-px bg-slate-800" />
                      <div>
                        <div className="text-[10px] uppercase text-slate-400">Lagna Lord</div>
                        <div className="font-semibold text-amber-200">
                          {displayedPrediction.kundali.lagnaLordPosition.sanskritName} in{' '}
                          {displayedPrediction.lagnaLordRashi.iast}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* North / South Indian Kundali SVG Chart */}
                <KundaliCharts
                  kundali={displayedPrediction.kundali}
                  isFavourable={displayedPrediction.isFavourable}
                  chartStyle={chartStyle}
                  onChangeChartStyle={setChartStyle}
                />

                {/* Full Planetary Positions Table */}
                <PlanetaryTable kundali={displayedPrediction.kundali} />
              </>
            ) : (
              <div className="flex min-h-[460px] flex-col items-center justify-center rounded-2xl border border-dashed border-amber-500/25 bg-slate-900/50 p-8 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/10 text-amber-300">
                  <Stars className="h-8 w-8" />
                </div>
                <h2 className="font-serif text-2xl font-semibold text-amber-100">
                  Prashna Kundali &amp; Planetary Table
                </h2>
                <p className="mt-2 max-w-md text-sm text-slate-400">
                  Choose your location (GPS or manual city like{' '}
                  <span className="text-amber-200">Naroda, Ahmedabad</span>), date, and time on the
                  left to generate the live sidereal Kundali chart, Lagna Lord check, and complete
                  planetary table.
                </p>
                <button
                  type="button"
                  onClick={handleLoadNarodaExample}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
                >
                  <Sparkles className="h-4 w-4" />
                  Try Example: Naroda, Ahmedabad (15/12/2026 8:13 PM)
                </button>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default App;
