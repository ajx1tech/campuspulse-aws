# CampusPulse Backend API Contract

Base runtime: AWS API Gateway HTTP API v2 -> AWS Lambda (Python 3.12) -> DynamoDB (`CampusPulseData`) & S3 (`ap-southeast-2`).

## Global Behavior

### CORS Headers (returned on every response)

```http
Access-Control-Allow-Origin: *
Access-Control-Allow-Headers: *
Access-Control-Allow-Methods: GET,POST,PUT,OPTIONS
Content-Type: application/json
```

### Preflight (`OPTIONS /*`)

- **Status:** `200 OK`
- **Response Body:**

```json
{
  "status": "ok"
}
```

### Error Shape (`400`, `404`, `500`)

```json
{
  "error": "Human-readable error message"
}
```

---

## Endpoints

### 1. `GET /health`

Returns service health, AWS region, current UTC timestamp, architecture services, and handler latency.

- **Request Body:** None
- **Status:** `200 OK`
- **Response Body:**

```json
{
  "status": "ok",
  "region": "ap-southeast-2",
  "timestamp": "2026-11-27T07:26:16.123456Z",
  "services": [
    "API Gateway",
    "Lambda",
    "DynamoDB",
    "S3"
  ],
  "latency_ms": 0.42
}
```

---

### 2. `GET /zones`

Returns all campus zones with metrics aggregated from check-ins over the last **3 hours** using exponential time decay (60-minute half-life). If the database has 0 zones, 6 default campus zones are automatically seeded.

**Outage Status Rules (based on `DOWN` reports in the last 15 minutes):**
- `CRITICAL`: `down_reports_15m >= 3`
- `DEGRADED`: `1 <= down_reports_15m <= 2`
- `OPERATIONAL`: `down_reports_15m == 0`

- **Request Body:** None
- **Status:** `200 OK`
- **Response Body:**

```json
{
  "zones": [
    {
      "zone_id": "central-library",
      "name": "Central Library Reading Hall",
      "category": "STUDY",
      "building": "Central Library, Floor 2",
      "capacity": 240,
      "crowd_score": 68,
      "wifi_status": "GOOD",
      "queue_mins": 0,
      "recent_reports": 5,
      "down_reports_15m": 0,
      "outage_status": "OPERATIONAL",
      "last_updated": "2026-11-27T07:20:00.000000Z",
      "latest_note": "Second floor quiet desks mostly full"
    }
  ],
  "count": 6
}
```

**Seeded Zone IDs:**
- `central-library` — Central Library Reading Hall
- `it-cs-labs` — IT & CS Computer Labs
- `hostel-block-a` — Hostel Block A Wi-Fi
- `main-campus-mess` — Main Campus Mess
- `central-canteen` — Central Canteen
- `seminar-hall` — Seminar Hall

---

### 3. `POST /checkin`

Submits a live crowd, Wi-Fi, and queue check-in for a zone (stored with a 24-hour DynamoDB TTL), recomputes the zone's aggregated metrics and outage status, and returns the updated zone plus `alert_triggered` (`true` when `outage_status == "CRITICAL"`).

- **Request Body:**

```json
{
  "zone_id": "hostel-block-a",
  "crowd_level": 75,
  "wifi_status": "DOWN",
  "queue_mins": 0,
  "note": "Packet loss and disconnects on 3rd floor"
}
```

| Field | Type | Required | Constraints |
|---|---|---|---|
| `zone_id` | `string` | Yes | Non-empty existing zone ID |
| `crowd_level` | `integer` | Yes | `0` to `100` inclusive |
| `wifi_status` | `string` | Yes | `"GOOD"`, `"SLOW"`, or `"DOWN"` |
| `queue_mins` | `integer` | Yes | `>= 0` |
| `note` | `string` | No | Max `160` characters |

- **Status:** `201 Created` (or `400 Bad Request` / `404 Not Found`)
- **Response Body:**

```json
{
  "zone": {
    "zone_id": "hostel-block-a",
    "name": "Hostel Block A Wi-Fi",
    "category": "HOSTEL",
    "building": "Hostel Block A",
    "capacity": 300,
    "crowd_score": 75,
    "wifi_status": "DOWN",
    "queue_mins": 0,
    "recent_reports": 3,
    "down_reports_15m": 3,
    "outage_status": "CRITICAL",
    "last_updated": "2026-11-27T07:26:16.123456Z",
    "latest_note": "Packet loss and disconnects on 3rd floor"
  },
  "checkin_id": "a1b2c3d4",
  "alert_triggered": true
}
```

---

### 4. `GET /issues`

Returns the latest 20 campus issue reports sorted newest-first. When an issue has an `image_key`, a fresh 15-minute S3 pre-signed GET URL is attached as `image_url`.

- **Request Body:** None
- **Status:** `200 OK`
- **Response Body:**

```json
{
  "issues": [
    {
      "issue_id": "9f8e7d6c",
      "zone_id": "central-library",
      "category": "POWER",
      "title": "Power sockets dead near east wing",
      "description": "Row 4 floor outlets have no power since morning.",
      "severity": "HIGH",
      "status": "OPEN",
      "created_at": "2026-11-27T07:25:00.000000Z",
      "image_key": "issues/550e8400-e29b-41d4-a716-446655440000.jpg",
      "image_url": "https://<bucket>.s3.ap-southeast-2.amazonaws.com/issues/550e8400-e29b-41d4-a716-446655440000.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&..."
    }
  ],
  "count": 1
}
```

---

### 5. `POST /issues`

Creates a new campus issue report in DynamoDB.

- **Request Body:**

```json
{
  "zone_id": "central-library",
  "category": "POWER",
  "title": "Power sockets dead near east wing",
  "description": "Row 4 floor outlets have no power since morning.",
  "severity": "HIGH",
  "image_key": "issues/550e8400-e29b-41d4-a716-446655440000.jpg"
}
```

| Field | Type | Required | Constraints |
|---|---|---|---|
| `zone_id` | `string` | Yes | Non-empty string |
| `category` | `string` | Yes | `"WIFI"`, `"POWER"`, `"CROWD"`, `"HYGIENE"`, `"EQUIPMENT"`, `"INFRASTRUCTURE"`, `"OTHER"` |
| `title` | `string` | Yes | Non-empty, max `120` chars |
| `description` | `string` | Yes | Non-empty, max `1000` chars |
| `severity` | `string` | Yes | `"LOW"`, `"MEDIUM"`, `"HIGH"`, `"CRITICAL"` |
| `image_key` | `string` | No | Must start with `"issues/"` without `".."` |

- **Status:** `201 Created` (or `400 Bad Request`)
- **Response Body:**

```json
{
  "issue": {
    "issue_id": "9f8e7d6c",
    "zone_id": "central-library",
    "category": "POWER",
    "title": "Power sockets dead near east wing",
    "description": "Row 4 floor outlets have no power since morning.",
    "severity": "HIGH",
    "status": "OPEN",
    "created_at": "2026-11-27T07:25:00.000000Z",
    "image_key": "issues/550e8400-e29b-41d4-a716-446655440000.jpg",
    "image_url": "https://<bucket>.s3.ap-southeast-2.amazonaws.com/issues/550e8400-e29b-41d4-a716-446655440000.jpg?..."
  }
}
```

---

### 6. `POST /upload-url`

Generates a 5-minute S3 pre-signed `PUT` URL (SigV4, virtual-hosted addressing in `ap-southeast-2`) so the browser can upload an issue photo directly to S3.

- **Request Body:**

```json
{
  "content_type": "image/jpeg"
}
```

| Field | Type | Required | Constraints |
|---|---|---|---|
| `content_type` | `string` | Yes | `"image/jpeg"`, `"image/png"`, or `"image/webp"` |

- **Status:** `200 OK` (or `400 Bad Request` / `500 Internal Server Error`)
- **Response Body:**

```json
{
  "upload_url": "https://<bucket>.s3.ap-southeast-2.amazonaws.com/issues/<uuid>.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&...",
  "image_key": "issues/<uuid>.jpg",
  "content_type": "image/jpeg"
}
```
