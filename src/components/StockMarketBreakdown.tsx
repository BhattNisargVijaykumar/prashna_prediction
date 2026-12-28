import React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { RoleStatusTag, StockMarketPrashnaAnalysis } from '../astro/types';

interface StockMarketBreakdownProps {
  analysis: StockMarketPrashnaAnalysis;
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

export const StockMarketBreakdown: React.FC<StockMarketBreakdownProps> = ({ analysis }) => {
  const { breakdownRows } = analysis;

  return (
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
  );
};
