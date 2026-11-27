import { Activity, AlertTriangle, Plus, Radio, RefreshCw } from "lucide-react";
import type { HealthTelemetry } from "../types/campus";

interface HeaderBarProps {
  telemetry: HealthTelemetry | null;
  telemetryError: string | null;
  isCheckingHealth: boolean;
  isRefreshing: boolean;
  onOpenTelemetry: () => void;
  onRefreshAll: () => void;
  onOpenCheckin: () => void;
  onOpenLogIssue: () => void;
}

export function HeaderBar({
  telemetry,
  telemetryError,
  isCheckingHealth,
  isRefreshing,
  onOpenTelemetry,
  onRefreshAll,
  onOpenCheckin,
  onOpenLogIssue,
}: HeaderBarProps) {
  const servicesLabel = telemetry?.data.services?.length
    ? telemetry.data.services.join(" • ")
    : "API Gateway • Lambda • DynamoDB • S3";

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-zinc-950/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <Radio className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-zinc-100 sm:text-lg">
                  CampusPulse
                </h1>
                <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Live Radar
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Real-time campus crowd, Wi-Fi, mess queues & outage telemetry
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenTelemetry}
            className="group flex items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-1.5 text-left transition hover:border-zinc-700 hover:bg-zinc-900 lg:ml-4"
            title="Inspect AWS architecture & live telemetry"
          >
            {telemetryError ? (
              <>
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-medium text-rose-300">
                    <span>AWS Telemetry Offline</span>
                  </div>
                  <div className="truncate text-[11px] text-zinc-400">
                    Click for diagnostics
                  </div>
                </div>
              </>
            ) : (
              <>
                <Activity
                  className={`h-4 w-4 shrink-0 ${
                    isCheckingHealth
                      ? "text-amber-400 animate-pulse"
                      : "text-emerald-400"
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                    <span>AWS</span>
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-emerald-300">
                      {telemetry ? `${telemetry.rttMs} ms` : "Pinging..."}
                    </span>
                  </div>
                  <div className="hidden truncate text-[11px] text-zinc-400 sm:block">
                    {servicesLabel}
                  </div>
                </div>
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefreshAll}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={onOpenCheckin}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
          >
            <Radio className="h-3.5 w-3.5" />
            <span>Check In</span>
          </button>

          <button
            type="button"
            onClick={onOpenLogIssue}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Log Campus Issue</span>
          </button>
        </div>
      </div>
    </header>
  );
}
