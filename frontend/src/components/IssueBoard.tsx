import { useState } from "react";
import {
  AlertTriangle,
  Camera,
  Clock,
  ExternalLink,
  Plus,
  X,
} from "lucide-react";
import { formatClockTime, formatRelativeTime } from "../lib/format";
import type { Issue, IssueSeverity, Zone } from "../types/campus";

interface IssueBoardProps {
  issues: Issue[];
  zones: Zone[];
  isLoading: boolean;
  onOpenLogIssue: () => void;
}

const SEVERITY_BADGE: Record<IssueSeverity, string> = {
  LOW: "border-zinc-700 bg-zinc-800/80 text-zinc-300",
  MEDIUM: "border-amber-500/35 bg-amber-500/10 text-amber-300",
  HIGH: "border-orange-500/40 bg-orange-500/15 text-orange-300",
  CRITICAL: "border-rose-500/50 bg-rose-500/15 text-rose-300",
};

export function IssueBoard({
  issues,
  zones,
  isLoading,
  onOpenLogIssue,
}: IssueBoardProps) {
  const [expandedImage, setExpandedImage] = useState<{
    url: string;
    title: string;
  } | null>(null);

  const zoneNameMap = new Map(zones.map((z) => [z.zone_id, z.name]));

  return (
    <section className="mt-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-200">
              Campus Issue Board
            </h2>
            <span className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-xs tabular-nums text-zinc-400">
              {issues.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">
            Latest 20 photo-backed incident reports stored in DynamoDB & S3
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenLogIssue}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Log Campus Issue</span>
        </button>
      </div>

      {isLoading && issues.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-xl border border-zinc-800 bg-zinc-900/50"
            />
          ))}
        </div>
      ) : issues.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 text-center">
          <p className="text-sm font-medium text-zinc-300">
            No campus issues reported yet
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Log power, Wi-Fi, equipment, or facility issues with optional photo evidence.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {issues.map((issue) => {
            const zoneLabel = zoneNameMap.get(issue.zone_id) ?? issue.zone_id;
            const sevClass =
              SEVERITY_BADGE[issue.severity] ?? SEVERITY_BADGE.MEDIUM;

            return (
              <article
                key={issue.issue_id}
                className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-900/75 p-4 transition hover:border-zinc-700"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${sevClass}`}
                      >
                        {issue.severity}
                      </span>
                      <span className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase text-zinc-400">
                        {issue.category}
                      </span>
                    </div>

                    <span className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-400">
                      {issue.status}
                    </span>
                  </div>

                  <h3 className="mt-2.5 text-sm font-semibold text-zinc-100">
                    {issue.title}
                  </h3>
                  <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-zinc-400">
                    {issue.description}
                  </p>

                  {issue.image_url && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedImage({
                          url: issue.image_url!,
                          title: issue.title,
                        })
                      }
                      className="group relative mt-3 block w-full overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 text-left"
                    >
                      <img
                        src={issue.image_url}
                        alt={issue.title}
                        loading="lazy"
                        className="h-40 w-full object-cover transition duration-200 group-hover:scale-[1.02]"
                      />
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-zinc-950/85 px-2 py-0.5 text-[10px] font-medium text-zinc-200 backdrop-blur-sm">
                        <Camera className="h-3 w-3" />
                        <span>S3 Photo</span>
                      </span>
                    </button>
                  )}
                </div>

                <div className="mt-3.5 flex items-center justify-between border-t border-zinc-800/80 pt-3 text-[11px] text-zinc-400">
                  <span className="truncate font-medium text-zinc-300">
                    {zoneLabel}
                  </span>
                  <span
                    className="ml-2 flex shrink-0 items-center gap-1 font-mono tabular-nums"
                    title={formatClockTime(issue.created_at)}
                  >
                    <Clock className="h-3 w-3 text-zinc-500" />
                    {formatRelativeTime(issue.created_at)}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {expandedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setExpandedImage(null)}
        >
          <div
            className="w-full max-w-2xl rounded-xl border border-zinc-800 bg-zinc-950 p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="truncate text-xs font-semibold text-zinc-200">
                {expandedImage.title}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={expandedImage.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100"
                >
                  <span>Open</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setExpandedImage(null)}
                  className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                  aria-label="Close image preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <img
              src={expandedImage.url}
              alt={expandedImage.title}
              className="max-h-[75vh] w-full rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </section>
  );
}
