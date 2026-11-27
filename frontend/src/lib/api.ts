import type {
  AllowedImageContentType,
  CheckinPayload,
  CheckinResponse,
  CreateIssuePayload,
  CreateIssueResponse,
  HealthResponse,
  HealthTelemetry,
  IssuesResponse,
  UploadUrlResponse,
  ZonesResponse,
} from "../types/campus";

const RAW_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").trim();
export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");

export function hasConfiguredApiBaseUrl(): boolean {
  return API_BASE_URL.length > 0;
}

function requireBaseUrl(): string {
  if (!API_BASE_URL) {
    throw new Error(
      "VITE_API_BASE_URL is not configured. Add it to frontend/.env and restart the dev server."
    );
  }
  return API_BASE_URL;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = requireBaseUrl();
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errorMessage =
      parsed &&
      typeof parsed === "object" &&
      "error" in parsed &&
      typeof (parsed as { error: unknown }).error === "string"
        ? (parsed as { error: string }).error
        : `Request failed with HTTP ${response.status}`;
    throw new Error(errorMessage);
  }

  return parsed as T;
}

export async function fetchHealth(): Promise<HealthTelemetry> {
  const startedAt = performance.now();
  const data = await requestJson<HealthResponse>("/health", { method: "GET" });
  const rttMs = Math.max(1, Math.round(performance.now() - startedAt));
  return {
    data,
    rttMs,
    checkedAt: new Date().toISOString(),
  };
}

export async function fetchZones(): Promise<ZonesResponse> {
  return requestJson<ZonesResponse>("/zones", { method: "GET" });
}

export async function submitCheckin(
  payload: CheckinPayload
): Promise<CheckinResponse> {
  return requestJson<CheckinResponse>("/checkin", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchIssues(): Promise<IssuesResponse> {
  return requestJson<IssuesResponse>("/issues", { method: "GET" });
}

export async function requestUploadUrl(
  contentType: AllowedImageContentType
): Promise<UploadUrlResponse> {
  return requestJson<UploadUrlResponse>("/upload-url", {
    method: "POST",
    body: JSON.stringify({ content_type: contentType }),
  });
}

export async function uploadImageToS3(
  uploadUrl: string,
  file: File,
  contentType: AllowedImageContentType
): Promise<void> {
  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
    },
    body: file,
  });

  if (!response.ok) {
    throw new Error(`S3 photo upload failed with HTTP ${response.status}`);
  }
}

export async function submitIssue(
  payload: CreateIssuePayload
): Promise<CreateIssueResponse> {
  return requestJson<CreateIssueResponse>("/issues", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
