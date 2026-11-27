import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertOctagon, Radar, ShieldAlert, X } from "lucide-react";
import { CheckInModal } from "./components/CheckInModal";
import { HeaderBar } from "./components/HeaderBar";
import { IssueBoard } from "./components/IssueBoard";
import { LogIssueModal } from "./components/LogIssueModal";
import { TelemetryModal } from "./components/TelemetryModal";
import { ZoneCard } from "./components/ZoneCard";
import {
  fetchHealth,
  fetchIssues,
  fetchZones,
  hasConfiguredApiBaseUrl,
} from "./lib/api";
import type {
  CheckinResponse,
  HealthTelemetry,
  Issue,
  Zone,
  ZoneFilter,
} from "./types/campus";

const FILTER_TABS: { id: ZoneFilter; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "STUDY_LABS", label: "Study & Labs" },
  { id: "WIFI_HOSTELS", label: "Wi-Fi & Hostels" },
  { id: "MESS_FOOD", label: "Mess & Food" },
];

function matchesZoneFilter(zone: Zone, filter: ZoneFilter): boolean {
  if (filter === "ALL") return true;
  const cat = zone.category.toUpperCase();
  if (filter === "STUDY_LABS") {
    return cat === "STUDY" || cat === "LAB" || cat === "LIBRARY" || cat === "EVENT";
  }
  if (filter === "WIFI_HOSTELS") {
    return cat === "HOSTEL" || cat === "WIFI";
  }
  if (filter === "MESS_FOOD") {
    return cat === "DINING" || cat === "MESS" || cat === "CANTEEN";
  }
  return true;
}

export function App() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [telemetry, setTelemetry] = useState<HealthTelemetry | null>(null);

  const [activeFilter, setActiveFilter] = useState<ZoneFilter>("ALL");
  const [isLoadingZones, setIsLoadingZones] = useState(true);
  const [isLoadingIssues, setIsLoadingIssues] = useState(true);
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);

  const [triggeredAlertZone, setTriggeredAlertZone] = useState<Zone | null>(null);

  const [telemetryModalOpen, setTelemetryModalOpen] = useState(false);
  const [checkinModalOpen, setCheckinModalOpen] = useState(false);
  const [checkinZoneId, setCheckinZoneId] = useState<string | null>(null);
  const [issueModalOpen, setIssueModalOpen] = useState(false);

  const loadHealth = useCallback(async () => {
    setIsCheckingHealth(true);
    try {
      const result = await fetchHealth();
      setTelemetry(result);
      setTelemetryError(null);
    } catch (err) {
      setTelemetryError(
        err instanceof Error ? err.message : "Failed to reach /health"
      );
    } finally {
      setIsCheckingHealth(false);
    }
  }, []);

  const loadZones = useCallback(async () => {
    try {
      const data = await fetchZones();
      setZones(data.zones);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load zones");
    } finally {
      setIsLoadingZones(false);
    }
  }, []);

  const loadIssues = useCallback(async () => {
    try {
      const data = await fetchIssues();
      setIssues(data.issues);
    } catch (err) {
      setLoadError((prev) =>
        prev ?? (err instanceof Error ? err.message : "Failed to load issues")
      );
    } finally {
      setIsLoadingIssues(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setIsRefreshing(true);
    await Promise.all([loadHealth(), loadZones(), loadIssues()]);
    setIsRefreshing(false);
  }, [loadHealth, loadZones, loadIssues]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const filteredZones = useMemo(
    () => zones.filter((zone) => matchesZoneFilter(zone, activeFilter)),
    [zones, activeFilter]
  );

  const criticalZones = useMemo(
    () => zones.filter((z) => z.outage_status === "CRITICAL"),
    [zones]
  );

  const operationalCount = useMemo(
    () => zones.filter((z) => z.outage_status === "OPERATIONAL").length,
    [zones]
  );

  function handleOpenCheckin(zoneId?: string) {
    setCheckinZoneId(zoneId ?? null);
    setCheckinModalOpen(true);
  }

  function handleCheckinSuccess(response: CheckinResponse) {
    setZones((prev) => {
      const exists = prev.some((z) => z.zone_id === response.zone.zone_id);
      if (!exists) return [...prev, response.zone];
      return prev.map((z) =>
        z.zone_id === response.zone.zone_id ? response.zone : z
      );
    });

    if (
      response.alert_triggered ||
      response.zone.outage_status === "CRITICAL"
    ) {
      setTriggeredAlertZone(response.zone);
    }

    // Immediately refresh full grid from backend
    void loadZones();
  }

  function handleIssueCreated(issue: Issue) {
    setIssues((prev) => [issue, ...prev].slice(0, 20));
    void loadIssues();
  }

  const envMissing = !hasConfiguredApiBaseUrl();

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <HeaderBar
        telemetry={telemetry}
        telemetryError={telemetryError}
        isCheckingHealth={isCheckingHealth}
        isRefreshing={isRefreshing}
        onOpenTelemetry={() => setTelemetryModalOpen(true)}
        onRefreshAll={refreshAll}
        onOpenCheckin={() => handleOpenCheckin()}
        onOpenLogIssue={() => setIssueModalOpen(true)}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {envMissing && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-semibold text-amber-100">
                Missing VITE_API_BASE_URL environment variable
              </p>
              <p className="mt-0.5 text-amber-200/80">
                Copy <code className="font-mono">frontend/.env.example</code> to{" "}
                <code className="font-mono">frontend/.env</code> and set your API
                Gateway URL.
              </p>
            </div>
          </div>
        )}

        {/* Critical Outage Alert Banner */}
        {(triggeredAlertZone || criticalZones.length > 0) && (
          <div
            role="alert"
            className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-3.5 text-rose-100"
          >
            <div className="flex items-start gap-3">
              <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-rose-400 animate-pulse" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-rose-300">
                  Critical Campus Outage Alert
                </p>
                <p className="mt-0.5 text-xs text-rose-100">
                  {triggeredAlertZone ? (
                    <>
                      <span className="font-semibold">
                        {triggeredAlertZone.name}
                      </span>{" "}
                      hit CRITICAL status (
                      <span className="font-mono tabular-nums">
                        {triggeredAlertZone.down_reports_15m}
                      </span>{" "}
                      DOWN reports in the last 15 mins).
                    </>
                  ) : (
                    <>
                      {criticalZones.map((z) => z.name).join(", ")}{" "}
                      {criticalZones.length === 1 ? "is" : "are"} currently
                      reporting CRITICAL Wi-Fi outage (3+ DOWN reports in 15m).
                    </>
                  )}
                </p>
              </div>
            </div>
            {triggeredAlertZone && (
              <button
                type="button"
                onClick={() => setTriggeredAlertZone(null)}
                className="rounded p-1 text-rose-300 transition hover:bg-rose-500/20 hover:text-white"
                aria-label="Dismiss alert"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {loadError && !envMissing && (
          <div className="mb-5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <span className="font-semibold">API Error: </span>
            {loadError}
          </div>
        )}

        {/* Zone Radar Toolbar */}
        <section>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Radar className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-200">
                  Zone Operations Radar
                </h2>
                <span className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-xs tabular-nums text-zinc-400">
                  {operationalCount}/{zones.length} operational
                </span>
              </div>
              <p className="mt-0.5 text-xs text-zinc-400">
                Time-decayed 3-hour telemetry • Critical outage triggered at 3+ DOWN
                reports in 15m
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/70 p-1">
              {FILTER_TABS.map((tab) => {
                const isActive = activeFilter === tab.id;
                const count = zones.filter((z) =>
                  matchesZoneFilter(z, tab.id)
                ).length;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveFilter(tab.id)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                      isActive
                        ? "bg-zinc-100 text-zinc-950"
                        : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                        isActive ? "text-zinc-700" : "text-zinc-500"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {isLoadingZones && zones.length === 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div
                  key={idx}
                  className="h-64 animate-pulse rounded-xl border border-zinc-800 bg-zinc-900/50"
                />
              ))}
            </div>
          ) : filteredZones.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 text-center text-xs text-zinc-400">
              No campus zones match the selected filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredZones.map((zone) => (
                <ZoneCard
                  key={zone.zone_id}
                  zone={zone}
                  onReportStatus={(id) => handleOpenCheckin(id)}
                />
              ))}
            </div>
          )}
        </section>

        <IssueBoard
          issues={issues}
          zones={zones}
          isLoading={isLoadingIssues}
          onOpenLogIssue={() => setIssueModalOpen(true)}
        />
      </main>

      <TelemetryModal
        isOpen={telemetryModalOpen}
        telemetry={telemetry}
        telemetryError={telemetryError}
        isChecking={isCheckingHealth}
        onPing={loadHealth}
        onClose={() => setTelemetryModalOpen(false)}
      />

      <CheckInModal
        isOpen={checkinModalOpen}
        zones={zones}
        initialZoneId={checkinZoneId}
        onClose={() => setCheckinModalOpen(false)}
        onSuccess={handleCheckinSuccess}
      />

      <LogIssueModal
        isOpen={issueModalOpen}
        zones={zones}
        onClose={() => setIssueModalOpen(false)}
        onSuccess={handleIssueCreated}
      />
    </div>
  );
}

export default App;
