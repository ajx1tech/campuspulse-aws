import {
  Activity,
  ArrowRight,
  Database,
  ExternalLink,
  HardDrive,
  RefreshCw,
  Server,
  ShieldCheck,
  X,
} from "lucide-react";
import { API_BASE_URL } from "../lib/api";
import { formatClockTime } from "../lib/format";
import type { HealthTelemetry } from "../types/campus";

interface TelemetryModalProps {
  isOpen: boolean;
  telemetry: HealthTelemetry | null;
  telemetryError: string | null;
  isChecking: boolean;
  onPing: () => void;
  onClose: () => void;
}

const GITHUB_REPO_URL = "https://github.com/ajx1tech/campuspulse-aws";

export function TelemetryModal({
  isOpen,
  telemetry,
  telemetryError,
  isChecking,
  onPing,
  onClose,
}: TelemetryModalProps) {
  if (!isOpen) return null;

  const services = telemetry?.data.services ?? [
    "API Gateway",
    "Lambda",
    "DynamoDB",
    "S3",
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="telemetry-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Activity className="h-4.5 w-4.5 text-emerald-400" />
            <h2
              id="telemetry-modal-title"
              className="text-sm font-semibold text-zinc-100"
            >
              Architecture & Live Telemetry
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {telemetryError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              <span className="font-semibold">Health check failed: </span>
              {telemetryError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3">
              <div className="text-[11px] text-zinc-400">Browser RTT</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-emerald-400">
                {telemetry ? `${telemetry.rttMs} ms` : "--"}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3">
              <div className="text-[11px] text-zinc-400">Lambda Handler</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-zinc-100">
                {telemetry ? `${telemetry.data.latency_ms} ms` : "--"}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3">
              <div className="text-[11px] text-zinc-400">AWS Region</div>
              <div className="mt-1 font-mono text-sm font-semibold text-zinc-100">
                {telemetry?.data.region ?? "ap-southeast-2"}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3">
              <div className="text-[11px] text-zinc-400">Last Ping</div>
              <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-zinc-100">
                {telemetry ? formatClockTime(telemetry.checkedAt) : "--:--"}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Serverless Request Path
              </span>
              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                {telemetry?.data.status === "ok" ? "Healthy" : "Unverified"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 font-medium text-zinc-200">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                API Gateway v2
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-zinc-500" />
              <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 font-medium text-zinc-200">
                <Server className="h-3.5 w-3.5 text-amber-400" />
                Lambda (Py 3.12)
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-zinc-500" />
              <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 font-medium text-zinc-200">
                <Database className="h-3.5 w-3.5 text-sky-400" />
                DynamoDB
              </span>
              <span className="text-zinc-500">+</span>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 font-medium text-zinc-200">
                <HardDrive className="h-3.5 w-3.5 text-purple-400" />
                S3 SigV4
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {services.map((service) => (
                <span
                  key={service}
                  className="rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-300"
                >
                  {service}
                </span>
              ))}
            </div>

            <div className="mt-3 truncate rounded border border-zinc-800/80 bg-zinc-950 px-2.5 py-1.5 font-mono text-[11px] text-zinc-400">
              Endpoint: {API_BASE_URL || "VITE_API_BASE_URL not set"}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 px-5 py-3.5">
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300 underline decoration-zinc-700 underline-offset-4 transition hover:text-white"
          >
            <span>github.com/ajx1tech/campuspulse-aws</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPing}
              disabled={isChecking}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isChecking ? "animate-spin" : ""}`}
              />
              <span>Ping /health</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-white"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
