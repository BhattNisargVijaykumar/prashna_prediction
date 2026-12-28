import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { PLANET_META } from '../astro/constants';
import type { KundaliChart } from '../astro/types';

interface PlanetaryTableProps {
  kundali: KundaliChart;
}

export const PlanetaryTable: React.FC<PlanetaryTableProps> = ({ kundali }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="rounded-2xl border border-amber-500/20 bg-slate-900/80 p-3 shadow-xl backdrop-blur-md">
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        aria-expanded={isExpanded}
        className="flex w-full flex-wrap items-center justify-between gap-2 text-left"
      >
        <h3 className="font-serif text-base font-semibold tracking-wide text-amber-200">
          Planetary Positions (Graha Sthiti)
        </h3>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-slate-700 bg-slate-950/80 px-2.5 py-0.5 text-[11px] text-slate-300">
            {kundali.input.utcOffsetLabel} • Sidereal Lahiri
          </span>
          <span className="rounded-lg border border-slate-700/80 bg-slate-950/80 p-1 text-amber-300">
            {isExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </span>
        </div>
      </button>

      {isExpanded && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3 font-medium">Body</th>
                <th className="py-2 pr-3 font-medium">Rashi (Sign)</th>
                <th className="py-2 pr-3 font-medium">Degree</th>
                <th className="py-2 pr-3 font-medium">Nakshatra</th>
                <th className="py-2 pr-3 font-medium">House</th>
                <th className="py-2 font-medium">Lord</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {/* Ascendant / Lagna Row */}
              <tr className="bg-amber-500/10 text-amber-100">
                <td className="py-2 pr-3 font-semibold">
                  Lagna (Asc)
                  <span className="ml-1.5 rounded bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
                    1st
                  </span>
                </td>
                <td className="py-2 pr-3 font-medium">
                  {kundali.lagnaRashi.symbol} {kundali.lagnaRashi.iast}{' '}
                  <span className="text-slate-400">({kundali.lagnaRashi.english})</span>
                </td>
                <td className="py-2 pr-3 font-mono text-amber-200">{kundali.lagnaDms}</td>
                <td className="py-2 pr-3">
                  {kundali.lagnaNakshatraName}{' '}
                  <span className="text-slate-400">P{kundali.lagnaNakshatraPada}</span>
                </td>
                <td className="py-2 pr-3 font-semibold text-amber-300">H1</td>
                <td className="py-2 text-amber-200">
                  {PLANET_META[kundali.lagnaLord].sanskrit} ({kundali.lagnaLord})
                </td>
              </tr>

              {kundali.planets.map((planet) => {
                const isLagnaLord = planet.id === kundali.lagnaLord;
                return (
                  <tr
                    key={planet.id}
                    className={
                      isLagnaLord
                        ? 'bg-amber-500/10 text-amber-50'
                        : 'text-slate-200 hover:bg-slate-800/30'
                    }
                  >
                    <td className="py-2 pr-3 font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <span>{planet.sanskritName}</span>
                        <span className="text-slate-400">({planet.name})</span>
                        {planet.isRetrograde && planet.id !== 'Rahu' && planet.id !== 'Ketu' && (
                          <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[10px] font-semibold text-amber-300">
                            R
                          </span>
                        )}
                        {isLagnaLord && (
                          <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                            Lagna Lord
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      {planet.rashiName}{' '}
                      <span className="text-slate-400">({planet.rashiEnglish})</span>
                    </td>
                    <td className="py-2 pr-3 font-mono text-slate-300">{planet.dms}</td>
                    <td className="py-2 pr-3">
                      {planet.nakshatraName}{' '}
                      <span className="text-slate-400">P{planet.nakshatraPada}</span>
                    </td>
                    <td className="py-2 pr-3">
                      <span className="inline-flex items-center rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-300">
                        H{planet.house}
                      </span>
                    </td>
                    <td className="py-2 text-slate-300">{PLANET_META[planet.rashiLord].sanskrit}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
