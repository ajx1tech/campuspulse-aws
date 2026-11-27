export type WifiStatus = "GOOD" | "SLOW" | "DOWN";

export type OutageStatus = "OPERATIONAL" | "DEGRADED" | "CRITICAL";

export type IssueCategory =
  | "WIFI"
  | "POWER"
  | "CROWD"
  | "HYGIENE"
  | "EQUIPMENT"
  | "INFRASTRUCTURE"
  | "OTHER";

export type IssueSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type ZoneFilter = "ALL" | "STUDY_LABS" | "WIFI_HOSTELS" | "MESS_FOOD";

export interface HealthResponse {
  status: string;
  region: string;
  timestamp: string;
  services: string[];
  latency_ms: number;
}

export interface HealthTelemetry {
  data: HealthResponse;
  rttMs: number;
  checkedAt: string;
}

export interface Zone {
  zone_id: string;
  name: string;
  category: string;
  building: string;
  capacity: number;
  crowd_score: number;
  wifi_status: WifiStatus;
  queue_mins: number;
  recent_reports: number;
  down_reports_15m: number;
  outage_status: OutageStatus;
  last_updated: string | null;
  latest_note: string | null;
}

export interface ZonesResponse {
  zones: Zone[];
  count: number;
}

export interface CheckinPayload {
  zone_id: string;
  crowd_level: number;
  wifi_status: WifiStatus;
  queue_mins: number;
  note?: string;
}

export interface CheckinResponse {
  zone: Zone;
  checkin_id: string;
  alert_triggered: boolean;
}

export interface Issue {
  issue_id: string;
  zone_id: string;
  category: IssueCategory;
  title: string;
  description: string;
  severity: IssueSeverity;
  status: string;
  created_at: string;
  image_key?: string;
  image_url?: string;
}

export interface IssuesResponse {
  issues: Issue[];
  count: number;
}

export type AllowedImageContentType = "image/jpeg" | "image/png" | "image/webp";

export interface UploadUrlResponse {
  upload_url: string;
  image_key: string;
  content_type: AllowedImageContentType;
}

export interface CreateIssuePayload {
  zone_id: string;
  category: IssueCategory;
  title: string;
  description: string;
  severity: IssueSeverity;
  image_key?: string;
}

export interface CreateIssueResponse {
  issue: Issue;
}
