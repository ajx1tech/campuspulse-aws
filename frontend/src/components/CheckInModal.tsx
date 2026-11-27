import { useEffect, useState, type FormEvent } from "react";
import { Activity, Loader2, Radio, Wifi, WifiOff, X } from "lucide-react";
import { fetchHealth, submitCheckin } from "../lib/api";
import type { CheckinResponse, WifiStatus, Zone } from "../types/campus";

interface CheckInModalProps {
  isOpen: boolean;
  zones: Zone[];
  initialZoneId: string | null;
  onClose: () => void;
  onSuccess: (response: CheckinResponse) => void;
}

const WIFI_OPTIONS: { value: WifiStatus; label: string; activeClass: string }[] = [
  {
    value: "GOOD",
    label: "GOOD",
    activeClass: "border-emerald-500/50 bg-emerald-500/15 text-emerald-300",
  },
  {
    value: "SLOW",
    label: "SLOW",
    activeClass: "border-amber-500/50 bg-amber-500/15 text-amber-300",
  },
  {
    value: "DOWN",
    label: "DOWN",
    activeClass: "border-rose-500/50 bg-rose-500/15 text-rose-300",
  },
];

export function CheckInModal({
  isOpen,
  zones,
  initialZoneId,
  onClose,
  onSuccess,
}: CheckInModalProps) {
  const [zoneId, setZoneId] = useState("");
  const [crowdLevel, setCrowdLevel] = useState(50);
  const [wifiStatus, setWifiStatus] = useState<WifiStatus>("GOOD");
  const [queueMins, setQueueMins] = useState("0");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [testingLatency, setTestingLatency] = useState(false);
  const [latencyResult, setLatencyResult] = useState<number | null>(null);
  const [latencyError, setLatencyError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const defaultZone =
      initialZoneId || zones[0]?.zone_id || "";
    const matched = zones.find((z) => z.zone_id === defaultZone);
    setZoneId(defaultZone);
    setCrowdLevel(matched ? matched.crowd_score : 50);
    setWifiStatus(matched ? matched.wifi_status : "GOOD");
    setQueueMins(matched ? String(matched.queue_mins) : "0");
    setNote("");
    setError(null);
    setLatencyResult(null);
    setLatencyError(null);
  }, [isOpen, initialZoneId, zones]);

  if (!isOpen) return null;

  async function handleTestLatency() {
    setTestingLatency(true);
    setLatencyError(null);
    try {
      const result = await fetchHealth();
      setLatencyResult(result.rttMs);
    } catch (err) {
      setLatencyError(err instanceof Error ? err.message : "Latency test failed");
      setLatencyResult(null);
    } finally {
      setTestingLatency(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!zoneId) {
      setError("Select a campus zone.");
      return;
    }

    const parsedQueue = Number.parseInt(queueMins, 10);
    if (!Number.isInteger(parsedQueue) || parsedQueue < 0) {
      setError("Queue wait must be a non-negative integer.");
      return;
    }

    const trimmedNote = note.trim();
    if (trimmedNote.length > 160) {
      setError("Note must be 160 characters or fewer.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await submitCheckin({
        zone_id: zoneId,
        crowd_level: crowdLevel,
        wifi_status: wifiStatus,
        queue_mins: parsedQueue,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      });
      onSuccess(response);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit check-in");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkin-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-emerald-400" />
            <h2
              id="checkin-modal-title"
              className="text-sm font-semibold text-zinc-100"
            >
              Quick Check-In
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

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="checkin-zone"
              className="block text-xs font-medium text-zinc-300"
            >
              Campus Zone
            </label>
            <select
              id="checkin-zone"
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none transition focus:border-emerald-500/60"
            >
              {zones.map((zone) => (
                <option key={zone.zone_id} value={zone.zone_id}>
                  {zone.name} ({zone.building})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="checkin-crowd"
                className="text-xs font-medium text-zinc-300"
              >
                Crowd Density
              </label>
              <span className="font-mono text-xs font-semibold tabular-nums text-emerald-300">
                {crowdLevel}%
              </span>
            </div>
            <input
              id="checkin-crowd"
              type="range"
              min={0}
              max={100}
              value={crowdLevel}
              onChange={(e) => setCrowdLevel(Number(e.target.value))}
              className="mt-2 w-full accent-emerald-400"
            />
            <div className="mt-1 flex justify-between text-[10px] text-zinc-500">
              <span>0% Empty</span>
              <span>50% Moderate</span>
              <span>100% Packed</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-300">
                Wi-Fi Health
              </span>
              <button
                type="button"
                onClick={handleTestLatency}
                disabled={testingLatency}
                className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800 disabled:opacity-50"
              >
                <Activity
                  className={`h-3 w-3 text-emerald-400 ${
                    testingLatency ? "animate-pulse" : ""
                  }`}
                />
                <span>{testingLatency ? "Testing..." : "Test Latency"}</span>
              </button>
            </div>

            {(latencyResult !== null || latencyError) && (
              <div className="mt-1.5 text-[11px] font-mono tabular-nums">
                {latencyError ? (
                  <span className="text-rose-400">Ping failed: {latencyError}</span>
                ) : (
                  <span className="text-emerald-400">
                    /health round-trip: {latencyResult} ms
                  </span>
                )}
              </div>
            )}

            <div className="mt-2 grid grid-cols-3 gap-2">
              {WIFI_OPTIONS.map((option) => {
                const isActive = wifiStatus === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setWifiStatus(option.value)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      isActive
                        ? option.activeClass
                        : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    }`}
                  >
                    {option.value === "DOWN" ? (
                      <WifiOff className="h-3.5 w-3.5" />
                    ) : (
                      <Wifi className="h-3.5 w-3.5" />
                    )}
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="checkin-queue"
              className="block text-xs font-medium text-zinc-300"
            >
              Queue Wait (minutes)
            </label>
            <input
              id="checkin-queue"
              type="number"
              min={0}
              step={1}
              value={queueMins}
              onChange={(e) => setQueueMins(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-sm tabular-nums text-zinc-100 outline-none transition focus:border-emerald-500/60"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="checkin-note"
                className="text-xs font-medium text-zinc-300"
              >
                Status Note (optional)
              </label>
              <span className="font-mono text-[10px] tabular-nums text-zinc-500">
                {note.length}/160
              </span>
            </div>
            <input
              id="checkin-note"
              type="text"
              maxLength={160}
              placeholder="e.g. 2nd floor outlets busy, Wi-Fi dropping every 5m"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none transition focus:border-emerald-500/60"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || zones.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{submitting ? "Submitting..." : "Submit Check-In"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
