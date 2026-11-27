import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { AlertCircle, ImagePlus, Loader2, Trash2, X } from "lucide-react";
import { requestUploadUrl, submitIssue, uploadImageToS3 } from "../lib/api";
import type {
  AllowedImageContentType,
  Issue,
  IssueCategory,
  IssueSeverity,
  Zone,
} from "../types/campus";

interface LogIssueModalProps {
  isOpen: boolean;
  zones: Zone[];
  onClose: () => void;
  onSuccess: (issue: Issue) => void;
}

const CATEGORIES: IssueCategory[] = [
  "WIFI",
  "POWER",
  "CROWD",
  "HYGIENE",
  "EQUIPMENT",
  "INFRASTRUCTURE",
  "OTHER",
];

const SEVERITIES: IssueSeverity[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

const ALLOWED_TYPES: AllowedImageContentType[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

function isAllowedImageType(type: string): type is AllowedImageContentType {
  return (ALLOWED_TYPES as string[]).includes(type);
}

export function LogIssueModal({
  isOpen,
  zones,
  onClose,
  onSuccess,
}: LogIssueModalProps) {
  const [zoneId, setZoneId] = useState("");
  const [category, setCategory] = useState<IssueCategory>("WIFI");
  const [severity, setSeverity] = useState<IssueSeverity>("MEDIUM");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setZoneId(zones[0]?.zone_id || "central-library");
    setCategory("WIFI");
    setSeverity("MEDIUM");
    setTitle("");
    setDescription("");
    setSelectedFile(null);
    setPreviewUrl(null);
    setSubmitting(false);
    setProgressLabel(null);
    setError(null);
  }, [isOpen, zones]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = event.target.files?.[0];
    if (!file) return;

    if (!isAllowedImageType(file.type)) {
      setError("Unsupported image format. Please choose JPEG, PNG, or WebP.");
      event.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("Image size must be under 10 MB.");
      event.target.value = "";
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function clearSelectedFile() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const cleanZone = zoneId.trim();
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();

    if (!cleanZone) {
      setError("Select or enter a zone.");
      return;
    }
    if (!cleanTitle || cleanTitle.length > 120) {
      setError("Title is required (max 120 characters).");
      return;
    }
    if (!cleanDescription || cleanDescription.length > 1000) {
      setError("Description is required (max 1000 characters).");
      return;
    }

    setSubmitting(true);
    try {
      let imageKey: string | undefined;

      if (selectedFile) {
        if (!isAllowedImageType(selectedFile.type)) {
          throw new Error("Unsupported image type.");
        }
        setProgressLabel("Requesting S3 upload URL...");
        const presign = await requestUploadUrl(selectedFile.type);

        setProgressLabel("Uploading photo to S3...");
        await uploadImageToS3(
          presign.upload_url,
          selectedFile,
          presign.content_type
        );
        imageKey = presign.image_key;
      }

      setProgressLabel("Saving campus issue...");
      const result = await submitIssue({
        zone_id: cleanZone,
        category,
        title: cleanTitle,
        description: cleanDescription,
        severity,
        ...(imageKey ? { image_key: imageKey } : {}),
      });

      onSuccess(result.issue);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log campus issue");
    } finally {
      setSubmitting(false);
      setProgressLabel(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="issue-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-400" />
            <h2
              id="issue-modal-title"
              className="text-sm font-semibold text-zinc-100"
            >
              Log Campus Issue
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label
                htmlFor="issue-zone"
                className="block text-xs font-medium text-zinc-300"
              >
                Zone
              </label>
              <select
                id="issue-zone"
                value={zoneId}
                onChange={(e) => setZoneId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-zinc-600"
              >
                {zones.map((z) => (
                  <option key={z.zone_id} value={z.zone_id}>
                    {z.name}
                  </option>
                ))}
                <option value="campus-wide">Campus-Wide</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="issue-category"
                className="block text-xs font-medium text-zinc-300"
              >
                Category
              </label>
              <select
                id="issue-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
                className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-zinc-600"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="issue-severity"
                className="block text-xs font-medium text-zinc-300"
              >
                Severity
              </label>
              <select
                id="issue-severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
                className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-zinc-600"
              >
                {SEVERITIES.map((sev) => (
                  <option key={sev} value={sev}>
                    {sev}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="issue-title"
                className="text-xs font-medium text-zinc-300"
              >
                Title
              </label>
              <span className="font-mono text-[10px] tabular-nums text-zinc-500">
                {title.length}/120
              </span>
            </div>
            <input
              id="issue-title"
              type="text"
              maxLength={120}
              required
              placeholder="e.g. Power sockets dead near east wing"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-zinc-600"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="issue-desc"
                className="text-xs font-medium text-zinc-300"
              >
                Description
              </label>
              <span className="font-mono text-[10px] tabular-nums text-zinc-500">
                {description.length}/1000
              </span>
            </div>
            <textarea
              id="issue-desc"
              rows={3}
              maxLength={1000}
              required
              placeholder="Describe exact floor, room, or equipment impacted..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full resize-none rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-zinc-600"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-zinc-300">
              Photo Evidence (optional — JPEG, PNG, WebP)
            </span>

            {previewUrl && selectedFile ? (
              <div className="mt-2 rounded-lg border border-zinc-800 bg-zinc-900/60 p-2.5">
                <div className="flex items-center justify-between pb-2 text-xs text-zinc-300">
                  <span className="truncate font-mono text-[11px]">
                    {selectedFile.name}
                  </span>
                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-rose-300 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Remove</span>
                  </button>
                </div>
                <img
                  src={previewUrl}
                  alt="Issue upload preview"
                  className="max-h-44 w-full rounded-md border border-zinc-800 object-cover"
                />
              </div>
            ) : (
              <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-zinc-700 bg-zinc-900/40 px-4 py-5 text-center transition hover:border-zinc-500 hover:bg-zinc-900/70">
                <ImagePlus className="h-5 w-5 text-zinc-400" />
                <span className="mt-1.5 text-xs font-medium text-zinc-300">
                  Attach photo for direct S3 upload
                </span>
                <span className="mt-0.5 text-[11px] text-zinc-500">
                  Uploaded via 5-min pre-signed PUT URL
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{progressLabel || "Submit Issue"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
