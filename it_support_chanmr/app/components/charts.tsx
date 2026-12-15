"use client";

import React, { useState } from "react";
import {
  REVENUE_ORDERS_DATA,
  SALES_PIPELINE_DATA,
  SITE_TRAFFIC_DATA,
  SUPPORT_TICKETS_DATA,
} from "./dashboard-data";

type Point = { x: number; y: number };

function buildSmoothPath(points: Point[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    path += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return path;
}

export function RevenueAreaChart() {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 620;
  const height = 270;
  const pad = { top: 18, right: 18, bottom: 32, left: 46 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const maxY = 60000;
  const ticks = [0, 15000, 30000, 45000, 60000];

  const points: Point[] = REVENUE_ORDERS_DATA.map((d, i) => ({
    x: pad.left + (i / (REVENUE_ORDERS_DATA.length - 1)) * plotW,
    y: pad.top + plotH - (d.revenue / maxY) * plotH,
  }));

  const linePath = buildSmoothPath(points);
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${(
    pad.top + plotH
  ).toFixed(2)} L ${points[0].x.toFixed(2)} ${(pad.top + plotH).toFixed(2)} Z`;

  const active = hoveredIdx !== null ? REVENUE_ORDERS_DATA[hoveredIdx] : null;
  const activePt = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="relative h-[280px] w-full select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-full w-full overflow-visible"
        role="img"
        aria-label="Revenue and Orders area chart"
      >
        <defs>
          <linearGradient id="revenueAreaGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {ticks.map((t) => {
          const y = pad.top + plotH - (t / maxY) * plotH;
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeDasharray="4 4"
                strokeWidth={1}
              />
              <text
                x={pad.left - 10}
                y={y + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[11px]"
              >
                ${t / 1000}k
              </text>
            </g>
          );
        })}

        {REVENUE_ORDERS_DATA.map((d, i) => (
          <text
            key={d.month}
            x={points[i].x}
            y={height - 8}
            textAnchor="middle"
            className="fill-muted-foreground text-[11px]"
          >
            {d.month}
          </text>
        ))}

        <path d={areaPath} fill="url(#revenueAreaGradient)" />
        <path
          d={linePath}
          fill="none"
          stroke="var(--chart-1)"
          strokeWidth={2.5}
          strokeLinecap="round"
        />

        {activePt && (
          <line
            x1={activePt.x}
            x2={activePt.x}
            y1={pad.top}
            y2={pad.top + plotH}
            stroke="var(--chart-1)"
            strokeDasharray="3 3"
            strokeOpacity={0.5}
          />
        )}

        {points.map((pt, i) => (
          <g key={REVENUE_ORDERS_DATA[i].month}>
            <circle
              cx={pt.x}
              cy={pt.y}
              r={hoveredIdx === i ? 5 : 3}
              fill={hoveredIdx === i ? "var(--card)" : "var(--chart-1)"}
              stroke="var(--chart-1)"
              strokeWidth={hoveredIdx === i ? 2.5 : 0}
              className="transition-all duration-150"
            />
            <rect
              x={pt.x - plotW / (REVENUE_ORDERS_DATA.length * 2)}
              y={pad.top}
              width={plotW / REVENUE_ORDERS_DATA.length}
              height={plotH}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
            />
          </g>
        ))}
      </svg>

      {active && activePt && (
        <div
          className="pointer-events-none absolute z-10 rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-dropdown"
          style={{
            left: `${Math.min(Math.max((activePt.x / width) * 100, 12), 78)}%`,
            top: `${Math.max((activePt.y / height) * 100 - 18, 4)}%`,
            transform: "translate(-50%, -100%)",
          }}
        >
          <p className="font-semibold text-foreground">{active.month} 2026</p>
          <p className="text-muted-foreground">
            Revenue:{" "}
            <span className="font-semibold text-primary">
              ${active.revenue.toLocaleString()}
            </span>
          </p>
          <p className="text-muted-foreground">
            Orders:{" "}
            <span className="font-semibold text-foreground">
              {active.orders}
            </span>
          </p>
        </div>
      )}
    </div>
  );
}

export function TrafficBarChart() {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 460;
  const height = 270;
  const pad = { top: 18, right: 14, bottom: 32, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const maxY = 6000;
  const ticks = [0, 1500, 3000, 4500, 6000];
  const slotW = plotW / SITE_TRAFFIC_DATA.length;
  const barW = Math.min(28, slotW * 0.56);

  return (
    <div className="relative h-[280px] w-full select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-full w-full overflow-visible"
        role="img"
        aria-label="Site Traffic bar chart"
      >
        {ticks.map((t) => {
          const y = pad.top + plotH - (t / maxY) * plotH;
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeDasharray="4 4"
                strokeWidth={1}
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[11px]"
              >
                {t}
              </text>
            </g>
          );
        })}

        {SITE_TRAFFIC_DATA.map((d, i) => {
          const barH = (d.visits / maxY) * plotH;
          const x = pad.left + i * slotW + (slotW - barW) / 2;
          const y = pad.top + plotH - barH;
          const isHovered = hoveredIdx === i;

          return (
            <g
              key={d.day}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={6}
                fill="var(--chart-2)"
                fillOpacity={isHovered ? 1 : 0.85}
                className="transition-all duration-150"
              />
              <rect
                x={x}
                y={y + Math.max(0, barH - 6)}
                width={barW}
                height={Math.min(6, barH)}
                fill="var(--chart-2)"
                fillOpacity={isHovered ? 1 : 0.85}
              />
              <text
                x={x + barW / 2}
                y={height - 8}
                textAnchor="middle"
                className="fill-muted-foreground text-[11px]"
              >
                {d.day}
              </text>
            </g>
          );
        })}
      </svg>

      {hoveredIdx !== null && (
        <div
          className="pointer-events-none absolute z-10 rounded-lg border border-border bg-card px-3 py-1.5 text-xs shadow-dropdown"
          style={{
            left: `${((pad.left + hoveredIdx * slotW + slotW / 2) / width) * 100}%`,
            top: `${
              ((pad.top +
                plotH -
                (SITE_TRAFFIC_DATA[hoveredIdx].visits / maxY) * plotH) /
                height) *
              100
            }%`,
            transform: "translate(-50%, -115%)",
          }}
        >
          <p className="font-semibold text-foreground">
            {SITE_TRAFFIC_DATA[hoveredIdx].day}
          </p>
          <p className="text-muted-foreground">
            Visits:{" "}
            <span className="font-semibold text-foreground">
              {SITE_TRAFFIC_DATA[hoveredIdx].visits.toLocaleString()}
            </span>
          </p>
        </div>
      )}
    </div>
  );
}

export function SalesPipelineChart() {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 540;
  const height = 215;
  const pad = { top: 10, right: 20, bottom: 26, left: 82 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const maxX = 60;
  const ticks = [0, 15, 30, 45, 60];
  const rowH = plotH / SALES_PIPELINE_DATA.length;
  const barH = Math.min(20, rowH * 0.58);

  return (
    <div className="relative h-[220px] w-full select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-full w-full overflow-visible"
        role="img"
        aria-label="Sales Pipeline horizontal bar chart"
      >
        {ticks.map((t) => {
          const x = pad.left + (t / maxX) * plotW;
          return (
            <g key={t}>
              <line
                x1={x}
                x2={x}
                y1={pad.top}
                y2={pad.top + plotH}
                stroke="var(--border)"
                strokeDasharray="4 4"
                strokeWidth={1}
              />
              <text
                x={x}
                y={height - 6}
                textAnchor="middle"
                className="fill-muted-foreground text-[11px]"
              >
                {t}
              </text>
            </g>
          );
        })}

        {SALES_PIPELINE_DATA.map((d, i) => {
          const barW = (d.count / maxX) * plotW;
          const y = pad.top + i * rowH + (rowH - barH) / 2;
          const isHovered = hoveredIdx === i;

          return (
            <g
              key={d.stage}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <text
                x={pad.left - 10}
                y={y + barH / 2 + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[11px]"
              >
                {d.stage}
              </text>
              <rect
                x={pad.left}
                y={y}
                width={barW}
                height={barH}
                rx={6}
                fill="var(--chart-3)"
                fillOpacity={isHovered ? 1 : 0.85}
                className="transition-all duration-150"
              />
              <rect
                x={pad.left}
                y={y}
                width={Math.min(6, barW)}
                height={barH}
                fill="var(--chart-3)"
                fillOpacity={isHovered ? 1 : 0.85}
              />
            </g>
          );
        })}
      </svg>

      {hoveredIdx !== null && (
        <div
          className="pointer-events-none absolute z-10 rounded-lg border border-border bg-card px-3 py-1.5 text-xs shadow-dropdown"
          style={{
            left: `${
              ((pad.left +
                (SALES_PIPELINE_DATA[hoveredIdx].count / maxX) * plotW) /
                width) *
              100
            }%`,
            top: `${
              ((pad.top + hoveredIdx * rowH + rowH / 2) / height) * 100
            }%`,
            transform: "translate(8px, -50%)",
          }}
        >
          <p className="font-semibold text-foreground">
            {SALES_PIPELINE_DATA[hoveredIdx].stage}
          </p>
          <p className="text-muted-foreground">
            {SALES_PIPELINE_DATA[hoveredIdx].count} deals ·{" "}
            <span className="font-semibold text-success">
              {SALES_PIPELINE_DATA[hoveredIdx].amount}
            </span>
          </p>
        </div>
      )}
    </div>
  );
}

export function SupportTicketsChart() {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 540;
  const height = 215;
  const pad = { top: 14, right: 18, bottom: 28, left: 36 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const maxY = 24;
  const ticks = [0, 6, 12, 18, 24];

  const openPts: Point[] = SUPPORT_TICKETS_DATA.map((d, i) => ({
    x: pad.left + (i / (SUPPORT_TICKETS_DATA.length - 1)) * plotW,
    y: pad.top + plotH - (d.open / maxY) * plotH,
  }));

  const resolvedPts: Point[] = SUPPORT_TICKETS_DATA.map((d, i) => ({
    x: pad.left + (i / (SUPPORT_TICKETS_DATA.length - 1)) * plotW,
    y: pad.top + plotH - (d.resolved / maxY) * plotH,
  }));

  const openPath = buildSmoothPath(openPts);
  const resolvedPath = buildSmoothPath(resolvedPts);

  return (
    <div className="relative h-[220px] w-full select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-full w-full overflow-visible"
        role="img"
        aria-label="Support Tickets line chart"
      >
        {ticks.map((t) => {
          const y = pad.top + plotH - (t / maxY) * plotH;
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeDasharray="4 4"
                strokeWidth={1}
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[11px]"
              >
                {t}
              </text>
            </g>
          );
        })}

        {SUPPORT_TICKETS_DATA.map((d, i) => (
          <text
            key={d.day}
            x={openPts[i].x}
            y={height - 6}
            textAnchor="middle"
            className="fill-muted-foreground text-[11px]"
          >
            {d.day}
          </text>
        ))}

        <path
          d={openPath}
          fill="none"
          stroke="var(--chart-6)"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <path
          d={resolvedPath}
          fill="none"
          stroke="var(--chart-3)"
          strokeWidth={2.5}
          strokeLinecap="round"
        />

        {hoveredIdx !== null && (
          <line
            x1={openPts[hoveredIdx].x}
            x2={openPts[hoveredIdx].x}
            y1={pad.top}
            y2={pad.top + plotH}
            stroke="var(--muted-foreground)"
            strokeDasharray="3 3"
            strokeOpacity={0.45}
          />
        )}

        {SUPPORT_TICKETS_DATA.map((d, i) => (
          <g key={d.day}>
            <circle
              cx={openPts[i].x}
              cy={openPts[i].y}
              r={hoveredIdx === i ? 4.5 : 2.5}
              fill="var(--chart-6)"
            />
            <circle
              cx={resolvedPts[i].x}
              cy={resolvedPts[i].y}
              r={hoveredIdx === i ? 4.5 : 2.5}
              fill="var(--chart-3)"
            />
            <rect
              x={openPts[i].x - plotW / (SUPPORT_TICKETS_DATA.length * 2)}
              y={pad.top}
              width={plotW / SUPPORT_TICKETS_DATA.length}
              height={plotH}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
            />
          </g>
        ))}
      </svg>

      {hoveredIdx !== null && (
        <div
          className="pointer-events-none absolute z-10 rounded-lg border border-border bg-card px-3 py-1.5 text-xs shadow-dropdown"
          style={{
            left: `${Math.min(
              Math.max((openPts[hoveredIdx].x / width) * 100, 14),
              84,
            )}%`,
            top: "12%",
            transform: "translate(-50%, 0)",
          }}
        >
          <p className="font-semibold text-foreground">
            {SUPPORT_TICKETS_DATA[hoveredIdx].day}
          </p>
          <p className="text-destructive">
            Open: {SUPPORT_TICKETS_DATA[hoveredIdx].open}
          </p>
          <p className="text-success">
            Resolved: {SUPPORT_TICKETS_DATA[hoveredIdx].resolved}
          </p>
        </div>
      )}
    </div>
  );
}
