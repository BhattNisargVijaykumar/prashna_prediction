import React from 'react';
import type { HouseInfo, KundaliChart, PlanetId } from '../astro/types';

interface KundaliChartsProps {
  kundali: KundaliChart;
  isFavourable: boolean;
  chartStyle: 'north' | 'south';
  onChangeChartStyle: (style: 'north' | 'south') => void;
}

interface NorthHouseGeometry {
  house: number;
  points: string;
  cx: number;
  cy: number;
  rashiX: number;
  rashiY: number;
  badgeY: number;
  maxChipsPerRow: number;
}

// 400x400 SVG coordinate space for North Indian diamond Kundali.
// Every label coordinate is placed inside its triangle/diamond's widest safe band.
const NORTH_HOUSES: readonly NorthHouseGeometry[] = [
  { house: 1, points: '200,4 298,102 200,200 102,102', cx: 200, cy: 116, rashiX: 200, rashiY: 52, badgeY: 74, maxChipsPerRow: 3 },
  { house: 2, points: '4,4 200,4 102,102', cx: 102, cy: 54, rashiX: 102, rashiY: 22, badgeY: 78, maxChipsPerRow: 2 },
  { house: 3, points: '4,4 102,102 4,200', cx: 46, cy: 108, rashiX: 40, rashiY: 74, badgeY: 136, maxChipsPerRow: 2 },
  { house: 4, points: '4,200 102,102 200,200 102,298', cx: 102, cy: 206, rashiX: 102, rashiY: 162, badgeY: 244, maxChipsPerRow: 3 },
  { house: 5, points: '4,200 102,298 4,396', cx: 46, cy: 304, rashiX: 40, rashiY: 270, badgeY: 332, maxChipsPerRow: 2 },
  { house: 6, points: '4,396 102,298 200,396', cx: 102, cy: 344, rashiX: 102, rashiY: 376, badgeY: 320, maxChipsPerRow: 2 },
  { house: 7, points: '200,200 298,298 200,396 102,298', cx: 200, cy: 298, rashiX: 200, rashiY: 348, badgeY: 256, maxChipsPerRow: 3 },
  { house: 8, points: '200,396 298,298 396,396', cx: 298, cy: 344, rashiX: 298, rashiY: 376, badgeY: 320, maxChipsPerRow: 2 },
  { house: 9, points: '396,200 298,298 396,396', cx: 354, cy: 304, rashiX: 360, rashiY: 270, badgeY: 332, maxChipsPerRow: 2 },
  { house: 10, points: '200,200 298,102 396,200 298,298', cx: 298, cy: 206, rashiX: 298, rashiY: 162, badgeY: 244, maxChipsPerRow: 3 },
  { house: 11, points: '396,4 298,102 396,200', cx: 354, cy: 108, rashiX: 360, rashiY: 74, badgeY: 136, maxChipsPerRow: 2 },
  { house: 12, points: '200,4 396,4 298,102', cx: 298, cy: 54, rashiX: 298, rashiY: 22, badgeY: 78, maxChipsPerRow: 2 },
];

// South Indian 4x4 grid mapping: [col, row] for each rashiIndex (0=Mesha..11=Meena)
const SOUTH_GRID_POSITIONS: ReadonlyArray<{ rashiIndex: number; col: number; row: number }> = [
  { rashiIndex: 11, col: 0, row: 0 }, // Meena
  { rashiIndex: 0, col: 1, row: 0 }, // Mesha
  { rashiIndex: 1, col: 2, row: 0 }, // Vrishabha
  { rashiIndex: 2, col: 3, row: 0 }, // Mithuna
  { rashiIndex: 10, col: 0, row: 1 }, // Kumbha
  { rashiIndex: 3, col: 3, row: 1 }, // Karka
  { rashiIndex: 9, col: 0, row: 2 }, // Makara
  { rashiIndex: 4, col: 3, row: 2 }, // Simha
  { rashiIndex: 8, col: 0, row: 3 }, // Dhanu
  { rashiIndex: 7, col: 1, row: 3 }, // Vrishchika
  { rashiIndex: 6, col: 2, row: 3 }, // Tula
  { rashiIndex: 5, col: 3, row: 3 }, // Kanya
];

function getHouseFill(houseNum: number): string {
  if (houseNum === 1) {
    return 'rgba(245, 158, 11, 0.16)';
  }
  return 'rgba(15, 23, 42, 0.45)';
}

function formatPlanetChips(house: HouseInfo, lagnaLord: PlanetId): string[] {
  return house.planets.map((p) => {
    const retro = p.isRetrograde && p.id !== 'Rahu' && p.id !== 'Ketu' ? '(R)' : '';
    const crown = p.id === lagnaLord ? '★' : '';
    return `${crown}${p.shortCode}${retro}`;
  });
}

function chunkIntoRows(items: string[], maxPerRow: number): string[] {
  const rows: string[] = [];
  for (let i = 0; i < items.length; i += maxPerRow) {
    rows.push(items.slice(i, i + maxPerRow).join(' '));
  }
  return rows;
}

export const KundaliCharts: React.FC<KundaliChartsProps> = ({
  kundali,
  isFavourable,
  chartStyle,
  onChangeChartStyle,
}) => {
  return (
    <div className="rounded-2xl border border-amber-500/20 bg-slate-900/80 p-3 shadow-xl backdrop-blur-md">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-serif text-base font-semibold tracking-wide text-amber-200">
            Prashna Rashi Kundali (D1)
          </h3>
          <p className="text-[11px] text-slate-400">
            Lahiri Ayanamsha {kundali.ayanamshaDms} • {kundali.input.location.name}
          </p>
        </div>

        <div
          className="inline-flex rounded-lg border border-slate-700 bg-slate-950/80 p-0.5 text-xs"
          role="tablist"
          aria-label="Kundali chart style"
        >
          <button
            type="button"
            role="tab"
            aria-selected={chartStyle === 'north'}
            onClick={() => onChangeChartStyle('north')}
            className={`rounded-md px-3 py-1 font-medium transition ${
              chartStyle === 'north'
                ? 'bg-amber-500/20 text-amber-200 shadow-inner'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            North Indian
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={chartStyle === 'south'}
            onClick={() => onChangeChartStyle('south')}
            className={`rounded-md px-3 py-1 font-medium transition ${
              chartStyle === 'south'
                ? 'bg-amber-500/20 text-amber-200 shadow-inner'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            South Indian
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="mb-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-amber-400/70 bg-amber-500/30" />
          H1 Lagna ({kundali.lagnaRashi.iast})
        </span>
        <span className="inline-flex items-center gap-1 text-amber-300">
          ★ Lagna Lord ({kundali.lagnaLordPosition.sanskritName})
        </span>
      </div>

      {chartStyle === 'north' ? (
        <div className="mx-auto max-w-[300px]">
          <svg
            viewBox="0 0 400 400"
            className="h-auto w-full select-none"
            role="img"
            aria-label="North Indian Prashna Kundali Diamond Chart"
          >
            <rect
              x="4"
              y="4"
              width="392"
              height="392"
              rx="8"
              fill="#0b1120"
              stroke="rgba(245, 158, 11, 0.45)"
              strokeWidth="2"
            />

            {NORTH_HOUSES.map((geom) => {
              const house = kundali.houses[geom.house - 1];
              const isLagna = geom.house === 1;
              const chips = formatPlanetChips(house, kundali.lagnaLord);
              const rows = chunkIntoRows(chips, geom.maxChipsPerRow);
              const isSideTriangle =
                geom.house === 3 || geom.house === 5 || geom.house === 9 || geom.house === 11;

              return (
                <g key={geom.house}>
                  <polygon
                    points={geom.points}
                    fill={getHouseFill(geom.house)}
                    stroke={isLagna ? 'rgba(251, 191, 36, 0.75)' : 'rgba(245, 158, 11, 0.3)'}
                    strokeWidth={isLagna ? 1.8 : 1.1}
                  />

                  {/* Rashi number + short name */}
                  <text
                    x={geom.rashiX}
                    y={geom.rashiY}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={isSideTriangle ? '9.5' : '10.5'}
                    fontWeight="700"
                    fill={isLagna ? '#fcd34d' : '#94a3b8'}
                  >
                    {house.rashi.number}·{house.rashi.iast}
                  </text>

                  {/* Lagna badge */}
                  {isLagna && (
                    <text
                      x={geom.cx}
                      y={geom.badgeY}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="600"
                      fill="#fbbf24"
                    >
                      ASC (LAGNA)
                    </text>
                  )}

                  {/* Planets in this house */}
                  {rows.map((line, idx) => {
                    const hasLagnaLord = house.planets.some((p) => p.id === kundali.lagnaLord);
                    return (
                      <text
                        key={idx}
                        x={geom.cx}
                        y={geom.cy + idx * 13 - (rows.length - 1) * 6.5}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={isSideTriangle ? '11' : '12'}
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                        fill={hasLagnaLord ? '#fef08a' : '#e2e8f0'}
                      >
                        {line}
                      </text>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        <div className="mx-auto max-w-[300px]">
          <svg
            viewBox="0 0 400 400"
            className="h-auto w-full select-none"
            role="img"
            aria-label="South Indian Prashna Kundali Chart"
          >
            <rect
              x="4"
              y="4"
              width="392"
              height="392"
              rx="8"
              fill="#0b1120"
              stroke="rgba(245, 158, 11, 0.45)"
              strokeWidth="2"
            />

            {SOUTH_GRID_POSITIONS.map(({ rashiIndex, col, row }) => {
              const house = kundali.houses.find((h) => h.rashi.index === rashiIndex)!;
              const x = 4 + col * 98;
              const y = 4 + row * 98;
              const isLagna = house.houseNumber === 1;
              const chips = formatPlanetChips(house, kundali.lagnaLord);
              const rows = chunkIntoRows(chips, 2);

              return (
                <g key={rashiIndex}>
                  <rect
                    x={x}
                    y={y}
                    width="98"
                    height="98"
                    fill={getHouseFill(house.houseNumber)}
                    stroke={isLagna ? 'rgba(251, 191, 36, 0.8)' : 'rgba(245, 158, 11, 0.3)'}
                    strokeWidth={isLagna ? 1.8 : 1}
                  />

                  {/* Diagonal Lagna slash */}
                  {isLagna && (
                    <line
                      x1={x}
                      y1={y + 20}
                      x2={x + 20}
                      y2={y}
                      stroke="#fbbf24"
                      strokeWidth="2"
                    />
                  )}

                  <text
                    x={x + 7}
                    y={y + 16}
                    fontSize="10"
                    fontWeight="700"
                    fill={isLagna ? '#fcd34d' : '#94a3b8'}
                  >
                    {house.rashi.iast}
                  </text>
                  <text
                    x={x + 91}
                    y={y + 16}
                    textAnchor="end"
                    fontSize="9.5"
                    fontWeight="600"
                    fill={isLagna ? '#fbbf24' : '#64748b'}
                  >
                    H{house.houseNumber}
                  </text>

                  {rows.map((line, idx) => (
                    <text
                      key={idx}
                      x={x + 49}
                      y={y + 48 + idx * 15}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                      fill={
                        house.planets.some((p) => p.id === kundali.lagnaLord)
                          ? '#fef08a'
                          : '#e2e8f0'
                      }
                    >
                      {line}
                    </text>
                  ))}
                </g>
              );
            })}

            {/* Center 2x2 Summary Box */}
            <rect
              x="102"
              y="102"
              width="196"
              height="196"
              fill="rgba(15, 23, 42, 0.85)"
              stroke="rgba(245, 158, 11, 0.35)"
              strokeWidth="1.2"
            />
            <text
              x="200"
              y="165"
              textAnchor="middle"
              fontSize="13"
              fontWeight="700"
              fill="#fde68a"
            >
              Prashna Kundali
            </text>
            <text x="200" y="188" textAnchor="middle" fontSize="11" fill="#cbd5e1">
              Lagna: {kundali.lagnaRashi.iast}
            </text>
            <text x="200" y="208" textAnchor="middle" fontSize="11" fill="#cbd5e1">
              Lord: {kundali.lagnaLordPosition.sanskritName}
            </text>
            <text
              x="200"
              y="230"
              textAnchor="middle"
              fontSize="11"
              fontWeight="600"
              fill={isFavourable ? '#34d399' : '#fb7185'}
            >
              {isFavourable ? 'FAVOURABLE (YES)' : 'NOT FAVOURABLE (NO)'}
            </text>
            <text x="200" y="252" textAnchor="middle" fontSize="10" fill="#94a3b8">
              {kundali.input.date} · {kundali.input.time}
            </text>
          </svg>
        </div>
      )}
    </div>
  );
};
