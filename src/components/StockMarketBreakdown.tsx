import React from 'react';
import { Activity, AlertTriangle, Clock, ShieldAlert, TrendingDown, TrendingUp } from 'lucide-react';
import type { RoleStatusTag, StockMarketPrashnaAnalysis } from '../astro/types';

interface StockMarketBreakdownProps {
  analysis: StockMarketPrashnaAnalysis;
  lagnaWindowTill: string;
  lagnaName: string;
}

function getStatusBadgeClass(status: RoleStatusTag): string {
  switch (status) {
    case 'Favorable':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
    case 'Cautious':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-300';
    case 'Retrograde':
      return 'border-sky-500/40 bg-sky-500/15 text-sky-300';
    case 'Afflicted':
      return 'border-rose-500/40 bg-rose-500/15 text-rose-300';
  }
}

export const StockMarketBreakdown: React.FC<StockMarketBreakdownProps> = ({
  analysis,
  lagnaWindowTill,
  lagnaName,
}) => {
  const { bias, biasLabel, score, strength, layerScores, tajikaNote, sambandhaNotes, breakdownRows, disclaimer } =
    analysis;

  const isCall = bias === 'CALL';
  const isPut = bias === 'PUT';

  const cardBorder = isCall
    ? 'border-emerald-500/45 from-emerald-950/45 to-slate-900/90'
    : isPut
      ? 'border-rose-500/45 from-rose-950/40 to-slate-900/90'
      : 'border-amber-500/40 from-amber-950/30 to-slate-900/90';

  const badgeClass = isCall
    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
    : isPut
      ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
      : 'border-amber-400/50 bg-amber-500/20 text-amber-200';

  // Map score [-100, +100] to [0%, 100%] bar position
  const barPercent = Math.max(0, Math.min(100, ((score + 100) / 200) * 100));

  return (
    <div className="space-y-4">
      {/* Compact Daily Call / Put Prashna Verdict Card */}
      <div
        className={`rounded-2xl border bg-gradient-to-br p-4 shadow-xl backdrop-blur-md ${cardBorder}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300/90">
              Daily Call / Put Prashna Verdict
            </div>
            <div className="mt-1 text-base font-bold text-white">{analysis.directAnswer}</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-sm font-bold ${badgeClass}`}
              >
                {isCall ? (
                  <TrendingUp className="h-4 w-4" />
                ) : isPut ? (
                  <TrendingDown className="h-4 w-4" />
                ) : (
                  <Activity className="h-4 w-4" />
                )}
                {biasLabel}
              </span>
              <span className="rounded-lg border border-slate-700 bg-slate-950/75 px-2.5 py-1 font-mono text-xs font-semibold text-slate-200">
                Score: {score >= 0 ? `+${score}` : score} / 100
              </span>
            </div>
          </div>

          <div className="flex flex-col items-start gap-1 sm:items-end">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-950/75 px-2.5 py-1 text-xs">
              <span className="text-slate-400">Strength:</span>
              <span
                className={`font-bold ${
                  strength === 'Strong'
                    ? 'text-emerald-300'
                    : strength === 'Moderate'
                      ? 'text-amber-300'
                      : 'text-slate-300'
                }`}
              >
                {strength}
              </span>
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] text-slate-300">
              <Clock className="h-3 w-3 text-amber-400" />
              <span>
                {lagnaName} Lagna till <strong className="font-mono">{lagnaWindowTill}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Strength / Bias Meter */}
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-[10px] font-medium text-slate-400">
            <span>PUT (-100)</span>
            <span>NO-TRADE (0)</span>
            <span>CALL (+100)</span>
          </div>
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-950/90 ring-1 ring-slate-800">
            <div
              className="absolute inset-y-0 left-0 bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-500 opacity-35"
              style={{ width: '100%' }}
            />
            <div
              className={`absolute top-0 h-full w-2.5 -translate-x-1/2 rounded-full shadow ${
                isCall ? 'bg-emerald-300' : isPut ? 'bg-rose-300' : 'bg-amber-300'
              }`}
              style={{ left: `${barPercent}%` }}
            />
          </div>
        </div>

        {/* 5-Layer Breakdown Pills */}
        <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
          <span className="rounded-md border border-slate-700/80 bg-slate-950/70 px-2 py-0.5 text-slate-300">
            Placement: <strong className="font-mono text-amber-200">{layerScores.placement}</strong>
          </span>
          <span className="rounded-md border border-slate-700/80 bg-slate-950/70 px-2 py-0.5 text-slate-300">
            Sambandha: <strong className="font-mono text-amber-200">{layerScores.sambandha}</strong>
          </span>
          <span className="rounded-md border border-slate-700/80 bg-slate-950/70 px-2 py-0.5 text-slate-300">
            Tajika/Retro:{' '}
            <strong className="font-mono text-amber-200">{layerScores.tajikaTiming}</strong>
          </span>
          <span className="rounded-md border border-slate-700/80 bg-slate-950/70 px-2 py-0.5 text-slate-300">
            Moon: <strong className="font-mono text-amber-200">{layerScores.moonCondition}</strong>
          </span>
          <span className="rounded-md border border-slate-700/80 bg-slate-950/70 px-2 py-0.5 text-slate-300">
            Anchor: <strong className="font-mono text-amber-200">{layerScores.anchorAlignment}</strong>
          </span>
        </div>

        {/* Tajika & Sambandha notes */}
        <div className="mt-2.5 space-y-1 text-xs text-slate-300">
          <p>{tajikaNote}</p>
          {sambandhaNotes.length > 0 && (
            <p className="text-[11px] text-slate-400">
              <strong className="text-slate-300">Sambandha:</strong> {sambandhaNotes.join(' • ')}
            </p>
          )}
        </div>

        {/* Risk Disclaimer */}
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/25 bg-slate-950/70 p-2.5 text-[11px] text-amber-100/85">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>{disclaimer}</span>
        </div>
      </div>

      {/* House & Lord Breakdown Table */}
      <div className="rounded-2xl border border-amber-500/20 bg-slate-900/80 p-4 shadow-xl backdrop-blur-md">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif text-lg font-semibold tracking-wide text-amber-200">
            House &amp; Lord Breakdown
          </h3>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
            <AlertTriangle className="h-3 w-3 text-amber-400" />
            Stock Market Prashna Factors
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[580px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3 font-medium">Role</th>
                <th className="py-2 pr-3 font-medium">Sign &amp; Lord</th>
                <th className="py-2 pr-3 font-medium">Current Placement</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 font-medium">Meaning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {breakdownRows.map((row) => (
                <tr key={row.role} className="text-slate-200 hover:bg-slate-800/30">
                  <td className="py-2.5 pr-3 font-semibold text-amber-100">{row.role}</td>
                  <td className="py-2.5 pr-3 text-slate-300">{row.signAndLord}</td>
                  <td className="py-2.5 pr-3 font-mono text-slate-300">{row.currentPlacement}</td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getStatusBadgeClass(
                        row.statusTag
                      )}`}
                    >
                      {row.statusTag}
                    </span>
                  </td>
                  <td className="py-2.5 text-slate-300">{row.meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
