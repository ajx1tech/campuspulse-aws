import {
  Clock,
  MapPin,
  MessageSquare,
  Radio,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { formatClockTime, formatRelativeTime } from "../lib/format";
import type { OutageStatus, WifiStatus, Zone } from "../types/campus";

interface ZoneCardProps {
  zone: Zone;
  onReportStatus: (zoneId: string) => void;
}

const OUTAGE_STYLES: Record<
  OutageStatus,
  { label: string; badge: string; border: string; dot: string }
> = {
  OPERATIONAL: {
    label: "OPERATIONAL",
    badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    border: "border-zinc-800 hover:border-zinc-700",
    dot: "bg-emerald-400",
  },
  DEGRADED: {
    label: "DEGRADED",
    badge: "border-amber-500/35 bg-amber-500/10 text-amber-300",
    border: "border-amber-500/35 hover:border-amber-500/60",
    dot: "bg-amber-400",
  },
  CRITICAL: {
    label: "CRITICAL OUTAGE",
    badge: "border-rose-500/45 bg-rose-500/15 text-rose-300",
    border: "border-rose-500/50 hover:border-rose-500/80",
    dot: "bg-rose-400 animate-pulse",
  },
};

const WIFI_STYLES: Record<WifiStatus, string> = {
  GOOD: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  SLOW: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  DOWN: "border-rose-500/40 bg-rose-500/15 text-rose-300",
};

function getCrowdBarColor(score: number): string {
  if (score >= 80) return "bg-rose-500";
  if (score >= 55) return "bg-amber-500";
  return "bg-emerald-500";
}

export function ZoneCard({ zone, onReportStatus }: ZoneCardProps) {
  const outageStyle = OUTAGE_STYLES[zone.outage_status] ?? OUTAGE_STYLES.OPERATIONAL;
  const wifiStyle = WIFI_STYLES[zone.wifi_status] ?? WIFI_STYLES.GOOD;
  const clampedCrowd = Math.max(0, Math.min(100, zone.crowd_score));

  return (
    <article
      className={`flex flex-col justify-between rounded-xl border bg-zinc-900/75 p-4 transition ${outageStyle.border}`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                {zone.category}
              </span>
              {zone.down_reports_15m > 0 && (
                <span className="rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-rose-300">
                  {zone.down_reports_15m} DOWN / 15m
                </span>
              )}
            </div>
            <h3 className="mt-2 truncate text-sm font-semibold text-zinc-100">
              {zone.name}
            </h3>
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-zinc-400">
              <MapPin className="h-3 w-3 shrink-0 text-zinc-500" />
              <span className="truncate">{zone.building}</span>
            </p>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-semibold tracking-wider ${outageStyle.badge}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${outageStyle.dot}`} />
            {outageStyle.label}
          </span>
        </div>

        {/* Crowd density bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-zinc-400">
              <Users className="h-3.5 w-3.5 text-zinc-500" />
              <span>Crowd Density</span>
            </span>
            <span className="font-mono font-semibold tabular-nums text-zinc-100">
              {clampedCrowd}%
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${getCrowdBarColor(
                clampedCrowd
              )}`}
              style={{ width: `${clampedCrowd}%` }}
            />
          </div>
        </div>

        {/* Wi-Fi & Queue metrics */}
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <div className="flex items-center justify-between rounded-lg border border-zinc-800/90 bg-zinc-950/70 px-2.5 py-2">
            <span className="text-[11px] text-zinc-400">Wi-Fi</span>
            <span
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${wifiStyle}`}
            >
              {zone.wifi_status === "DOWN" ? (
                <WifiOff className="h-3 w-3" />
              ) : (
                <Wifi className="h-3 w-3" />
              )}
              {zone.wifi_status}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-zinc-800/90 bg-zinc-950/70 px-2.5 py-2">
            <span className="flex items-center gap-1 text-[11px] text-zinc-400">
              <Clock className="h-3 w-3 text-zinc-500" />
              <span>Queue</span>
            </span>
            <span className="font-mono text-xs font-semibold tabular-nums text-zinc-100">
              {zone.queue_mins} min
            </span>
          </div>
        </div>

        {zone.latest_note && (
          <div className="mt-3 flex items-start gap-1.5 rounded-lg border border-zinc-800/80 bg-zinc-950/50 px-2.5 py-2 text-[11px] text-zinc-300">
            <MessageSquare className="mt-0.5 h-3 w-3 shrink-0 text-zinc-500" />
            <p className="line-clamp-2">{zone.latest_note}</p>
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-zinc-800/80 pt-3">
        <div className="text-[11px] text-zinc-400">
          <span
            className="font-mono tabular-nums"
            title={
              zone.last_updated
                ? `Updated at ${formatClockTime(zone.last_updated)}`
                : "No check-ins in the last 3 hours"
            }
          >
            {formatRelativeTime(zone.last_updated)}
          </span>
          <span className="mx-1.5 text-zinc-600">•</span>
          <span className="font-mono tabular-nums">
            {zone.recent_reports} {zone.recent_reports === 1 ? "report" : "reports"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onReportStatus(zone.zone_id)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/80 px-2.5 py-1.5 text-xs font-medium text-zinc-100 transition hover:border-emerald-500/50 hover:bg-emerald-500/15 hover:text-emerald-300"
        >
          <Radio className="h-3 w-3" />
          <span>Report Live Status</span>
        </button>
      </div>
    </article>
  );
}
