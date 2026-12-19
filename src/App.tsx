import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Calendar,
  CheckCircle2,
  Clock,
  RotateCcw,
  Send,
  Sparkles,
  Stars,
  X,
  XCircle,
} from 'lucide-react';
import { CATEGORY_CONFIG, RASHIS } from './astro/constants';
import { calculateKundali, evaluatePrashnaPrediction } from './astro/kundali';
import {
  getNextQuestionSlot,
  getRemainingPredictions,
  MAX_PREDICTIONS_PER_LAGNA,
  recordLagnaPrediction,
  type LagnaStreak,
} from './astro/lagnaLimit';
import { formatUtcInTimeZone } from './astro/timezone';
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
import { StockMarketBreakdown } from './components/StockMarketBreakdown';
import { BUILTIN_LOCATIONS } from './data/locations';
import { resolveLocationText } from './services/geocoding';
import {
  clearPrashnaDbStreak,
  loadPrashnaDb,
  savePrashnaDb,
} from './services/prashnaDb';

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

interface AppNotification {
  id: string;
  kind: 'good-time-found' | 'good-time-arrived' | 'credit-restored' | 'info';
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}

interface ArmedGoodTime {
  locationName: string;
  targetUtcMs: number;
  timeLabel: string;
  lagnaName: string;
  directAnswer: string;
  score: number;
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
  const [lagnaStreak, setLagnaStreak] = useState<LagnaStreak | null>(
    () => loadPrashnaDb().streak
  );
  const [isTimeLive, setIsTimeLive] = useState<boolean>(true);
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(
    () => typeof Notification !== 'undefined' && Notification.permission === 'granted'
  );
  const [restoredNotice, setRestoredNotice] = useState<{
    title: string;
    body: string;
  } | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isNotifCenterOpen, setIsNotifCenterOpen] = useState<boolean>(false);
  const [armedGoodTime, setArmedGoodTime] = useState<ArmedGoodTime | null>(null);

  const notifCenterRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const pushNotification = (
    kind: AppNotification['kind'],
    title: string,
    body: string,
    sendDesktop = true
  ) => {
    const item: AppNotification = {
      id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      title,
      body,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      read: false,
    };
    setNotifications((prev) => [item, ...prev].slice(0, 30));
    setRestoredNotice({ title, body });

    if (
      sendDesktop &&
      alertsEnabled &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(`Prashna Kundali AI — ${title}`, { body });
      } catch {
        // Ignore browser notification errors in restricted contexts
      }
    }
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifCenterRef.current && !notifCenterRef.current.contains(e.target as Node)) {
        setIsNotifCenterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Watch armed good-time window while tab is open and notify immediately when it arrives
  useEffect(() => {
    if (!armedGoodTime) return;
    const checkArrival = () => {
      if (Date.now() >= armedGoodTime.targetUtcMs) {
        pushNotification(
          'good-time-arrived',
          `Good Time Started (${armedGoodTime.locationName})!`,
          `${armedGoodTime.directAnswer} — ${armedGoodTime.lagnaName} Lagna window is now active at ${armedGoodTime.locationName} (Score ${armedGoodTime.score >= 0 ? '+' : ''}${armedGoodTime.score}).`
        );
        setArmedGoodTime(null);
      }
    };
    checkArrival();
    const timerId = window.setInterval(checkArrival, 2000);
    return () => window.clearInterval(timerId);
  }, [armedGoodTime, alertsEnabled]);

  const getLiveDateTime = (loc: LocationInfo | null) => {
    const tz =
      loc?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    return formatUtcInTimeZone(new Date(), tz);
  };

  const syncLiveDateTime = (loc: LocationInfo | null) => {
    const live = getLiveDateTime(loc);
    setDate((prev) => (prev === live.date ? prev : live.date));
    setTime((prev) => (prev === live.time24 ? prev : live.time24));
  };

  // Auto-update date & time in real time until the user clicks "Answer This" (or edits manually)
  useEffect(() => {
    if (!isTimeLive) return;
    syncLiveDateTime(location);
    const intervalId = window.setInterval(() => {
      syncLiveDateTime(location);
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [isTimeLive, location]);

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

  // Notify user (in-app toast + optional browser Notification) when Lagna changes and restores 4/4 credits
  useEffect(() => {
    if (!liveInputChart || !lagnaStreak || lagnaStreak.usedCount <= 0) return;
    if (liveInputChart.lagnaRashiIndex === lagnaStreak.lagnaIndex) return;

    const prevLagna = RASHIS[lagnaStreak.lagnaIndex]?.iast ?? 'Previous';
    const nextLagna = liveInputChart.lagnaRashi.iast;
    const title = 'Credits Restored (4/4)!';
    const body = `Lagna changed from ${prevLagna} to ${nextLagna}. Your ${MAX_PREDICTIONS_PER_LAGNA}/${MAX_PREDICTIONS_PER_LAGNA} prediction credits are now restored.`;

    setLagnaStreak(null);
    clearPrashnaDbStreak();
    pushNotification('credit-restored', title, body);
  }, [liveInputChart, lagnaStreak, alertsEnabled]);

  useEffect(() => {
    if (!restoredNotice) return;
    const timer = window.setTimeout(() => setRestoredNotice(null), 9000);
    return () => window.clearTimeout(timer);
  }, [restoredNotice]);

  const handleToggleAlerts = async () => {
    if (typeof Notification === 'undefined') {
      setRestoredNotice({
        title: 'In-App Alerts Active',
        body: 'Desktop notifications are not supported in this browser, but in-app credit restore alerts will appear automatically.',
      });
      return;
    }

    if (Notification.permission === 'granted') {
      const next = !alertsEnabled;
      setAlertsEnabled(next);
      setRestoredNotice({
        title: next ? 'Reset Alerts Enabled' : 'Desktop Alerts Paused',
        body: next
          ? 'You will receive a browser notification as soon as the Lagna changes and restores 4/4 credits.'
          : 'Desktop notifications paused. In-app alerts remain active.',
      });
      return;
    }

    if (Notification.permission === 'denied') {
      setRestoredNotice({
        title: 'Browser Notifications Blocked',
        body: 'Please allow notifications in your browser site settings. In-app credit restore alerts remain active.',
      });
      return;
    }

    const permission = await Notification.requestPermission();
    const granted = permission === 'granted';
    setAlertsEnabled(granted);
    setRestoredNotice({
      title: granted ? 'Reset Alerts Enabled' : 'In-App Alerts Active',
      body: granted
        ? 'You will be notified automatically when the Lagna changes and restores 4/4 credits.'
        : 'Permission not granted for desktop alerts, but in-app credit restore alerts remain active.',
    });
  };

  const handleResetChat = () => {
    setMessages([]);
    setActiveMessageId(null);
    setLagnaStreak(null);
    clearPrashnaDbStreak();
    setQueryInput('');
    setErrors({});
    setIsTimeLive(true);
    syncLiveDateTime(location);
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
      const chartPreview = calculateKundali(resolvedLoc, date, time);
      const currentLagnaIdx = chartPreview.lagnaRashiIndex;
      const nextSlot = getNextQuestionSlot(lagnaStreak, currentLagnaIdx);

      if (nextSlot === null) {
        const next = chartPreview.nextLagna;
        const resetAt = formatNextLagnaTime(next, date);
        const duration = formatDurationMinutes(next.minutesUntil);
        setErrors({
          limit: `0/${MAX_PREDICTIONS_PER_LAGNA} predictions remaining — Maximum ${MAX_PREDICTIONS_PER_LAGNA} predictions reached for continuous ${chartPreview.lagnaRashi.iast} (${chartPreview.lagnaRashi.english}) Lagna. Next Lagna ${next.rashi.iast} (${next.rashi.english}) starts at ${resetAt} (in ${duration}), when you can predict 4 questions again.`,
        });
        return;
      }

      const prediction = evaluatePrashnaPrediction(
        resolvedLoc,
        date,
        time,
        category,
        nextSlot,
        question
      );

      setErrors({});
      setIsTimeLive(false); // Freeze time once "Answer This" predicts Muhurt
      const nextStreak = recordLagnaPrediction(lagnaStreak, currentLagnaIdx);
      setLagnaStreak(nextStreak);

      const nowIso = new Date().toISOString();
      const userId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const botId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const existingDb = loadPrashnaDb();
      savePrashnaDb({
        streak: nextStreak,
        history: [
          ...existingDb.history,
          {
            id: botId,
            questionNumber: nextSlot,
            anchorType: prediction.anchorType,
            lagnaIndex: currentLagnaIdx,
            lagnaName: chartPreview.lagnaRashi.iast,
            category,
            locationName: resolvedLoc.name,
            date,
            time,
            queryText: question,
            isFavourable: prediction.isFavourable,
            createdAt: nowIso,
          },
        ],
      });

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

      // If Stock Market prediction is not favourable, notify next good time & arm watcher
      if (prediction.nextGoodStockTime) {
        const nextGood = prediction.nextGoodStockTime;
        const nextTimeLabel =
          nextGood.date !== date
            ? `${nextGood.displayDate} ${nextGood.time12}`
            : nextGood.time12;
        const scoreLabel = `${nextGood.score >= 0 ? '+' : ''}${nextGood.score}`;

        pushNotification(
          'good-time-found',
          `Next Good Time Found (${resolvedLoc.name})`,
          `Next favourable window (${nextGood.directAnswer}) at ${resolvedLoc.name} starts at ${nextTimeLabel} (${nextGood.lagnaName} Lagna, Score ${scoreLabel}).`,
          false
        );

        setArmedGoodTime({
          locationName: resolvedLoc.name,
          targetUtcMs: Date.parse(nextGood.utcIso),
          timeLabel: nextTimeLabel,
          lagnaName: nextGood.lagnaName,
          directAnswer: nextGood.directAnswer,
          score: nextGood.score,
        });
      }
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
                Lagna-Based Sidereal Prediction Chatbot
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Notification Center Button & Popover */}
            <div ref={notifCenterRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsNotifCenterOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      setNotifications((items) =>
                        items.map((it) => ({ ...it, read: true }))
                      );
                    }
                    return next;
                  });
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                  armedGoodTime || alertsEnabled
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                    : 'border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                }`}
              >
                {armedGoodTime || alertsEnabled ? (
                  <BellRing className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <Bell className="h-3.5 w-3.5 text-amber-300" />
                )}
                <span>Notifications</span>
                {notifications.filter((n) => !n.read).length > 0 && (
                  <span className="rounded-full bg-amber-400 px-1.5 py-0.2 font-mono text-[10px] font-bold text-slate-950">
                    {notifications.filter((n) => !n.read).length}
                  </span>
                )}
              </button>

              {isNotifCenterOpen && (
                <div className="absolute right-0 z-40 mt-2 w-80 sm:w-96 rounded-2xl border border-amber-500/30 bg-slate-900/95 p-3.5 shadow-2xl backdrop-blur-xl">
                  <div className="mb-2.5 flex items-center justify-between border-b border-slate-800 pb-2">
                    <div>
                      <h3 className="font-serif text-base font-semibold text-amber-200">
                        Notification Center
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Good-time alerts &amp; credit restorations
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleAlerts()}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-semibold transition ${
                        alertsEnabled
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                      }`}
                    >
                      {alertsEnabled ? 'Desktop Alerts On' : 'Enable Desktop Alerts'}
                    </button>
                  </div>

                  {armedGoodTime && (
                    <div className="mb-2.5 rounded-xl border border-emerald-500/35 bg-emerald-950/30 p-2.5 text-[11px] text-emerald-200">
                      <div className="font-semibold text-emerald-300">
                        Watching for Next Good Time…
                      </div>
                      <div className="mt-0.5 text-slate-200">
                        {armedGoodTime.locationName} •{' '}
                        <strong className="font-mono">{armedGoodTime.timeLabel}</strong> (
                        {armedGoodTime.lagnaName} Lagna)
                      </div>
                    </div>
                  )}

                  {notifications.length === 0 ? (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-400">
                      No notifications yet. Upcoming good-time windows and Lagna credit resets
                      will appear here.
                    </div>
                  ) : (
                    <>
                      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                        {notifications.map((item) => (
                          <div
                            key={item.id}
                            className={`rounded-xl border p-2.5 text-xs ${
                              item.kind === 'good-time-arrived' || item.kind === 'credit-restored'
                                ? 'border-emerald-500/35 bg-emerald-950/25'
                                : item.kind === 'good-time-found'
                                  ? 'border-amber-500/30 bg-amber-950/20'
                                  : 'border-slate-800 bg-slate-950/70'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-amber-100">{item.title}</span>
                              <span className="font-mono text-[10px] text-slate-400">
                                {item.createdAt}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                              {item.body}
                            </p>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setNotifications([])}
                          className="text-[11px] text-slate-400 hover:text-slate-200"
                        >
                          Clear All
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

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

      {/* Credit Restored / Notification Toast */}
      {restoredNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-4 z-50 max-w-sm rounded-2xl border border-emerald-400/50 bg-slate-900/95 p-3.5 shadow-2xl shadow-emerald-950/50 backdrop-blur-xl"
        >
          <div className="flex items-start gap-2.5">
            <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div className="flex-1">
              <div className="text-xs font-bold text-emerald-300">{restoredNotice.title}</div>
              <p className="mt-0.5 text-xs text-slate-200">{restoredNotice.body}</p>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setRestoredNotice(null)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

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
                    {liveInputChart
                      ? ` till ${formatNextLagnaTime(liveInputChart.nextLagna, date)} • ${liveInputChart.lagnaRashi.iast}`
                      : ''}
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                {/* 1st Mandatory Input: Location */}
                <div>
                  <LocationInput
                    value={location}
                    queryText={locationText}
                    onQueryTextChange={setLocationText}
                    onChange={(loc) => {
                      setLocation(loc);
                      if (loc) {
                        setErrors((prev) => ({ ...prev, location: undefined }));
                        if (isTimeLive) {
                          syncLiveDateTime(loc);
                        }
                      }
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
                          if (isTimeLive) {
                            syncLiveDateTime(preset);
                          }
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
                          setIsTimeLive(true);
                          syncLiveDateTime(location);
                          setErrors((prev) => ({ ...prev, date: undefined, time: undefined }));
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
                        setIsTimeLive(false);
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
                    <div className="mb-1.5 flex items-center justify-between gap-1">
                      <label
                        htmlFor="prashna-time"
                        className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-200/90"
                      >
                        <Clock className="h-3.5 w-3.5 text-amber-400" />
                        3. Time <span className="text-rose-400">*</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold tracking-wider ${
                            isTimeLive
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {isTimeLive ? '● LIVE' : 'FROZEN'}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setIsTimeLive(true);
                          syncLiveDateTime(location);
                          setErrors((prev) => ({ ...prev, date: undefined, time: undefined }));
                        }}
                        className="text-[11px] font-medium text-amber-300/80 hover:text-amber-200"
                      >
                        Now (Live)
                      </button>
                    </div>
                    <input
                      id="prashna-time"
                      type="time"
                      required
                      value={time}
                      onChange={(e) => {
                        setIsTimeLive(false);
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
                  </select>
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
            {messages.length > 0 && (
              <div className="rounded-2xl border border-amber-500/20 bg-slate-900/80 p-4 shadow-xl backdrop-blur-md">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-serif text-lg font-semibold text-amber-200">
                    Prashna Chat Responses
                  </h2>
                  <span className="text-[11px] text-slate-400">
                    {messages.filter((m) => m.role === 'assistant').length} predictions
                  </span>
                </div>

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
                    const smBias = pred.stockMarketAnalysis?.bias;
                    const cardTheme = smBias
                      ? smBias === 'CALL'
                        ? 'border-emerald-500/45 bg-emerald-950/35 hover:border-emerald-400/70'
                        : smBias === 'PUT'
                          ? 'border-rose-500/40 bg-rose-950/25 hover:border-rose-400/65'
                          : 'border-amber-500/40 bg-amber-950/25 hover:border-amber-400/65'
                      : pred.isFavourable
                        ? 'border-emerald-500/45 bg-emerald-950/35 hover:border-emerald-400/70'
                        : 'border-rose-500/40 bg-rose-950/25 hover:border-rose-400/65';

                    const titleColor = smBias
                      ? smBias === 'CALL'
                        ? 'text-emerald-300'
                        : smBias === 'PUT'
                          ? 'text-rose-300'
                          : 'text-amber-300'
                      : pred.isFavourable
                        ? 'text-emerald-300'
                        : 'text-rose-300';

                    const badgeTone = smBias
                      ? smBias === 'CALL'
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : smBias === 'PUT'
                          ? 'bg-rose-500/20 text-rose-200'
                          : 'bg-amber-500/20 text-amber-200'
                      : pred.isFavourable
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : 'bg-rose-500/20 text-rose-200';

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
                          className={`w-full cursor-pointer rounded-2xl rounded-tl-sm border p-3.5 transition ${cardTheme} ${
                            isSelected ? 'ring-2 ring-amber-400/40' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {pred.isFavourable ? (
                                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                              ) : smBias === 'NO-TRADE' ? (
                                <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />
                              ) : (
                                <XCircle className="h-5 w-5 shrink-0 text-rose-400" />
                              )}
                              <div>
                                <div className={`text-sm font-bold ${titleColor}`}>
                                  {pred.verdictTitle}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {pred.category} • {msg.locationName} •{' '}
                                  {formatDisplayDate(msg.date)} {formatDisplayTime(msg.time)}
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
                                Q{pred.questionNumber}/4
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${badgeTone}`}
                              >
                                {smBias ?? (pred.isFavourable ? 'YES' : 'NO')}
                              </span>
                            </div>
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

                          {pred.nextGoodStockTime && (
                            <div className="mt-2 rounded-xl border border-amber-500/30 bg-amber-950/25 px-2.5 py-2 text-[11px] text-amber-100">
                              <strong className="text-amber-300">Next Good Time ({msg.locationName}):</strong>{' '}
                              {pred.nextGoodStockTime.date !== msg.date
                                ? `${pred.nextGoodStockTime.displayDate} ${pred.nextGoodStockTime.time12}`
                                : pred.nextGoodStockTime.time12}{' '}
                              ({pred.nextGoodStockTime.lagnaName} Lagna •{' '}
                              {pred.nextGoodStockTime.directAnswer})
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatEndRef} />
                </div>
              </div>
            )}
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

                {/* Stock Market Daily Call / Put Prashna Verdict + House & Lord Breakdown (only after clicking Answer This) */}
                {activePrediction?.stockMarketAnalysis && (
                  <StockMarketBreakdown
                    analysis={activePrediction.stockMarketAnalysis}
                    lagnaWindowTill={formatNextLagnaTime(
                      activePrediction.kundali.nextLagna,
                      activePrediction.kundali.input.date
                    )}
                    lagnaName={activePrediction.lagnaRashi.iast}
                  />
                )}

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
                <p className="mt-2 max-w-sm text-sm text-slate-400">
                  Enter location, date, and time to generate the live Kundali chart and planetary
                  table.
                </p>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default App;
