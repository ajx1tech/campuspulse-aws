"""CampusPulse serverless backend for AWS API Gateway HTTP API v2 + Lambda + DynamoDB + S3."""

from __future__ import annotations

import base64
import json
import logging
import math
import os
import time
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

import boto3
from boto3.dynamodb.conditions import Attr, Key
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

logger = logging.getLogger()
logger.setLevel(logging.INFO)

AWS_REGION = os.environ.get("AWS_REGION", "ap-southeast-2")
TABLE_NAME = os.environ.get("TABLE_NAME", "CampusPulseData")
BUCKET_NAME = os.environ.get("BUCKET_NAME", "")

CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
    "Content-Type": "application/json",
}

VALID_WIFI_STATUSES = {"GOOD", "SLOW", "DOWN"}
VALID_ISSUE_CATEGORIES = {
    "WIFI",
    "POWER",
    "CROWD",
    "HYGIENE",
    "EQUIPMENT",
    "INFRASTRUCTURE",
    "OTHER",
}
VALID_ISSUE_SEVERITIES = {"LOW", "MEDIUM", "HIGH", "CRITICAL"}
ALLOWED_UPLOAD_CONTENT_TYPES = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}

CHECKIN_TTL_SECONDS = 24 * 60 * 60  # 24 hours
AGGREGATION_WINDOW_HOURS = 3
OUTAGE_WINDOW_MINUTES = 15
DECAY_HALF_LIFE_MINUTES = 60.0
PRESIGNED_PUT_TTL_SECONDS = 300  # 5 minutes
PRESIGNED_GET_TTL_SECONDS = 900  # 15 minutes
ISSUES_QUERY_LIMIT = 20

SEED_ZONES: list[dict[str, Any]] = [
    {
        "zone_id": "central-library",
        "name": "Central Library Reading Hall",
        "category": "STUDY",
        "building": "Central Library, Floor 2",
        "capacity": 240,
    },
    {
        "zone_id": "it-cs-labs",
        "name": "IT & CS Computer Labs",
        "category": "LAB",
        "building": "Tech Tower, Floor 3",
        "capacity": 120,
    },
    {
        "zone_id": "hostel-block-a",
        "name": "Hostel Block A Wi-Fi",
        "category": "HOSTEL",
        "building": "Hostel Block A",
        "capacity": 300,
    },
    {
        "zone_id": "main-campus-mess",
        "name": "Main Campus Mess",
        "category": "DINING",
        "building": "Student Center, Ground Floor",
        "capacity": 400,
    },
    {
        "zone_id": "central-canteen",
        "name": "Central Canteen",
        "category": "DINING",
        "building": "Main Quad",
        "capacity": 160,
    },
    {
        "zone_id": "seminar-hall",
        "name": "Seminar Hall",
        "category": "EVENT",
        "building": "Auditorium Wing",
        "capacity": 180,
    },
]

dynamodb = boto3.resource("dynamodb", region_name=AWS_REGION)
table = dynamodb.Table(TABLE_NAME)
s3_client = boto3.client(
    "s3",
    region_name=AWS_REGION,
    config=Config(signature_version="s3v4", s3={"addressing_style": "virtual"}),
)


class DecimalEncoder(json.JSONEncoder):
    """JSON encoder that safely serializes DynamoDB Decimal values."""

    def default(self, obj: Any) -> Any:
        if isinstance(obj, Decimal):
            return int(obj) if obj % 1 == 0 else float(obj)
        return super().default(obj)


def _response(status_code: int, body: Any) -> dict[str, Any]:
    """Build an API Gateway HTTP API v2 JSON response with CORS headers."""
    return {
        "statusCode": status_code,
        "headers": dict(CORS_HEADERS),
        "body": json.dumps(body, cls=DecimalEncoder),
    }


def _error_response(status_code: int, message: str, details: Any = None) -> dict[str, Any]:
    """Build a standardized JSON error response."""
    payload: dict[str, Any] = {"error": message}
    if details is not None:
        payload["details"] = details
    return _response(status_code, payload)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _format_iso(dt: datetime) -> str:
    """Format a datetime as fixed-width UTC ISO-8601 string for lexicographical sorting."""
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


def _parse_iso(ts: str) -> datetime:
    """Parse an ISO-8601 timestamp string into a UTC-aware datetime."""
    if ts.endswith("Z"):
        ts = ts[:-1] + "+00:00"
    dt = datetime.fromisoformat(ts)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _short_id() -> str:
    return uuid.uuid4().hex[:8]


def _normalize_path(event: dict[str, Any]) -> str:
    """Extract and normalize the request path from an HTTP API v2 event."""
    raw_path = event.get("rawPath") or "/"
    stage = event.get("requestContext", {}).get("stage")
    if stage and stage != "$default":
        prefix = f"/{stage}"
        if raw_path == prefix:
            raw_path = "/"
        elif raw_path.startswith(prefix + "/"):
            raw_path = raw_path[len(prefix) :]
    return raw_path.rstrip("/") or "/"


def _parse_json_body(event: dict[str, Any]) -> tuple[dict[str, Any] | None, str | None]:
    """Decode and parse a JSON object body from an API Gateway event."""
    raw_body = event.get("body")
    if raw_body is None or raw_body == "":
        return None, "Request body is required"

    if event.get("isBase64Encoded"):
        try:
            raw_body = base64.b64decode(raw_body).decode("utf-8")
        except (ValueError, UnicodeDecodeError):
            return None, "Invalid base64-encoded request body"

    try:
        parsed = json.loads(raw_body)
    except json.JSONDecodeError:
        return None, "Request body must be valid JSON"

    if not isinstance(parsed, dict):
        return None, "Request body must be a JSON object"
    return parsed, None


def _is_strict_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _scan_zone_metas() -> list[dict[str, Any]]:
    """Scan all zone metadata records from the single-table DynamoDB table."""
    items: list[dict[str, Any]] = []
    scan_kwargs: dict[str, Any] = {
        "FilterExpression": Attr("SK").eq("META") & Attr("PK").begins_with("ZONE#"),
    }
    while True:
        resp = table.scan(**scan_kwargs)
        items.extend(resp.get("Items", []))
        last_key = resp.get("LastEvaluatedKey")
        if not last_key:
            break
        scan_kwargs["ExclusiveStartKey"] = last_key
    return items


def _ensure_seeded_zones(now: datetime) -> list[dict[str, Any]]:
    """Return all zones, auto-seeding the 6 campus zones if none exist."""
    zones = _scan_zone_metas()
    if zones:
        return zones

    iso_now = _format_iso(now)
    for zone in SEED_ZONES:
        item = {
            "PK": f"ZONE#{zone['zone_id']}",
            "SK": "META",
            "zone_id": zone["zone_id"],
            "name": zone["name"],
            "category": zone["category"],
            "building": zone["building"],
            "capacity": zone["capacity"],
            "created_at": iso_now,
        }
        try:
            table.put_item(
                Item=item,
                ConditionExpression="attribute_not_exists(PK)",
            )
        except ClientError as exc:
            if exc.response.get("Error", {}).get("Code") != "ConditionalCheckFailedException":
                raise
    return _scan_zone_metas()


def _query_recent_checkins(zone_id: str, cutoff: datetime) -> list[dict[str, Any]]:
    """Query check-in records for a zone since the cutoff timestamp."""
    cutoff_sk = f"CHECKIN#{_format_iso(cutoff)}"
    items: list[dict[str, Any]] = []
    query_kwargs: dict[str, Any] = {
        "KeyConditionExpression": (
            Key("PK").eq(f"ZONE#{zone_id}")
            & Key("SK").between(cutoff_sk, "CHECKIN#\uffff")
        ),
    }
    while True:
        resp = table.query(**query_kwargs)
        items.extend(resp.get("Items", []))
        last_key = resp.get("LastEvaluatedKey")
        if not last_key:
            break
        query_kwargs["ExclusiveStartKey"] = last_key
    return items


def _aggregate_zone_state(
    zone_meta: dict[str, Any],
    checkins: list[dict[str, Any]],
    now: datetime,
) -> dict[str, Any]:
    """Compute time-decayed metrics and deterministic outage state for a zone."""
    outage_cutoff = now - timedelta(minutes=OUTAGE_WINDOW_MINUTES)
    wifi_score_map = {"GOOD": 0.0, "SLOW": 1.0, "DOWN": 2.0}

    total_weight = 0.0
    weighted_crowd = 0.0
    weighted_queue = 0.0
    weighted_wifi = 0.0
    down_reports_15m = 0
    latest_ts: datetime | None = None
    latest_ts_str: str | None = None
    latest_note: str | None = None

    for item in checkins:
        created_str = item.get("created_at")
        if not created_str:
            continue
        created_dt = _parse_iso(created_str)
        age_minutes = max(0.0, (now - created_dt).total_seconds() / 60.0)
        weight = math.exp(-math.log(2.0) * age_minutes / DECAY_HALF_LIFE_MINUTES)

        crowd_val = float(item.get("crowd_level", 0))
        queue_val = float(item.get("queue_mins", 0))
        wifi_val = str(item.get("wifi_status", "GOOD")).upper()
        wifi_num = wifi_score_map.get(wifi_val, 0.0)

        total_weight += weight
        weighted_crowd += crowd_val * weight
        weighted_queue += queue_val * weight
        weighted_wifi += wifi_num * weight

        if created_dt >= outage_cutoff and wifi_val == "DOWN":
            down_reports_15m += 1

        if latest_ts is None or created_dt > latest_ts:
            latest_ts = created_dt
            latest_ts_str = created_str
            note = item.get("note")
            latest_note = str(note) if note else None

    if down_reports_15m >= 3:
        outage_status = "CRITICAL"
    elif down_reports_15m >= 1:
        outage_status = "DEGRADED"
    else:
        outage_status = "OPERATIONAL"

    if total_weight > 0.0:
        crowd_score = max(0, min(100, round(weighted_crowd / total_weight)))
        queue_mins = max(0, round(weighted_queue / total_weight))
        avg_wifi = weighted_wifi / total_weight
        if outage_status == "CRITICAL" or avg_wifi >= 1.35:
            wifi_status = "DOWN"
        elif avg_wifi >= 0.65:
            wifi_status = "SLOW"
        else:
            wifi_status = "GOOD"
    else:
        crowd_score = 0
        queue_mins = 0
        wifi_status = "GOOD"

    return {
        "zone_id": zone_meta["zone_id"],
        "name": zone_meta["name"],
        "category": zone_meta.get("category", "GENERAL"),
        "building": zone_meta.get("building", ""),
        "capacity": int(zone_meta.get("capacity", 0)),
        "crowd_score": crowd_score,
        "wifi_status": wifi_status,
        "queue_mins": queue_mins,
        "recent_reports": len(checkins),
        "down_reports_15m": down_reports_15m,
        "outage_status": outage_status,
        "last_updated": latest_ts_str,
        "latest_note": latest_note,
    }


def _presign_get_url(image_key: str) -> str | None:
    """Generate a 15-minute pre-signed GET URL for an issue image."""
    if not image_key or not BUCKET_NAME:
        return None
    return s3_client.generate_presigned_url(
        "get_object",
        Params={"Bucket": BUCKET_NAME, "Key": image_key},
        ExpiresIn=PRESIGNED_GET_TTL_SECONDS,
    )


def _serialize_issue(item: dict[str, Any]) -> dict[str, Any]:
    """Convert a DynamoDB issue item into the public API response shape."""
    image_key = item.get("image_key")
    issue: dict[str, Any] = {
        "issue_id": item["issue_id"],
        "zone_id": item["zone_id"],
        "category": item["category"],
        "title": item["title"],
        "description": item["description"],
        "severity": item["severity"],
        "status": item.get("status", "OPEN"),
        "created_at": item["created_at"],
    }
    if image_key:
        issue["image_key"] = image_key
        image_url = _presign_get_url(str(image_key))
        if image_url:
            issue["image_url"] = image_url
    return issue


def _handle_health(start_time: float) -> dict[str, Any]:
    latency_ms = round((time.perf_counter() - start_time) * 1000.0, 2)
    return _response(
        200,
        {
            "status": "ok",
            "region": AWS_REGION,
            "timestamp": _format_iso(_utc_now()),
            "services": ["API Gateway", "Lambda", "DynamoDB", "S3"],
            "latency_ms": latency_ms,
        },
    )


def _handle_get_zones() -> dict[str, Any]:
    now = _utc_now()
    cutoff = now - timedelta(hours=AGGREGATION_WINDOW_HOURS)
    zone_metas = _ensure_seeded_zones(now)

    order_index = {z["zone_id"]: idx for idx, z in enumerate(SEED_ZONES)}
    zone_metas.sort(key=lambda z: (order_index.get(z.get("zone_id", ""), 999), z.get("name", "")))

    zones = [
        _aggregate_zone_state(meta, _query_recent_checkins(meta["zone_id"], cutoff), now)
        for meta in zone_metas
    ]
    return _response(200, {"zones": zones, "count": len(zones)})


def _handle_post_checkin(event: dict[str, Any]) -> dict[str, Any]:
    body, parse_err = _parse_json_body(event)
    if parse_err or body is None:
        return _error_response(400, parse_err or "Invalid request body")

    zone_id = body.get("zone_id")
    if not isinstance(zone_id, str) or not zone_id.strip():
        return _error_response(400, "zone_id must be a non-empty string")
    zone_id = zone_id.strip()

    crowd_level = body.get("crowd_level")
    if not _is_strict_int(crowd_level) or not (0 <= crowd_level <= 100):
        return _error_response(400, "crowd_level must be an integer between 0 and 100")

    wifi_status_raw = body.get("wifi_status")
    if not isinstance(wifi_status_raw, str):
        return _error_response(400, "wifi_status must be one of GOOD, SLOW, DOWN")
    wifi_status = wifi_status_raw.strip().upper()
    if wifi_status not in VALID_WIFI_STATUSES:
        return _error_response(400, "wifi_status must be one of GOOD, SLOW, DOWN")

    queue_mins = body.get("queue_mins")
    if not _is_strict_int(queue_mins) or queue_mins < 0:
        return _error_response(400, "queue_mins must be a non-negative integer")

    note = body.get("note")
    if note is not None:
        if not isinstance(note, str):
            return _error_response(400, "note must be a string")
        note = note.strip()
        if len(note) > 160:
            return _error_response(400, "note must be at most 160 characters")

    now = _utc_now()
    zone_resp = table.get_item(Key={"PK": f"ZONE#{zone_id}", "SK": "META"})
    zone_meta = zone_resp.get("Item")
    if not zone_meta:
        # Auto-seed if the table has not been initialized yet, then re-check.
        _ensure_seeded_zones(now)
        zone_meta = table.get_item(Key={"PK": f"ZONE#{zone_id}", "SK": "META"}).get("Item")
    if not zone_meta:
        return _error_response(404, f"Zone '{zone_id}' not found")

    iso_now = _format_iso(now)
    checkin_id = _short_id()
    checkin_item: dict[str, Any] = {
        "PK": f"ZONE#{zone_id}",
        "SK": f"CHECKIN#{iso_now}#{checkin_id}",
        "checkin_id": checkin_id,
        "zone_id": zone_id,
        "crowd_level": crowd_level,
        "wifi_status": wifi_status,
        "queue_mins": queue_mins,
        "created_at": iso_now,
        "ttl": int(now.timestamp()) + CHECKIN_TTL_SECONDS,
    }
    if note:
        checkin_item["note"] = note

    table.put_item(Item=checkin_item)

    cutoff = now - timedelta(hours=AGGREGATION_WINDOW_HOURS)
    recent_checkins = _query_recent_checkins(zone_id, cutoff)
    updated_zone = _aggregate_zone_state(zone_meta, recent_checkins, now)
    alert_triggered = updated_zone["outage_status"] == "CRITICAL"

    return _response(
        201,
        {
            "zone": updated_zone,
            "checkin_id": checkin_id,
            "alert_triggered": alert_triggered,
        },
    )


def _handle_get_issues() -> dict[str, Any]:
    resp = table.query(
        KeyConditionExpression=Key("PK").eq("ISSUE"),
        ScanIndexForward=False,
        Limit=ISSUES_QUERY_LIMIT,
    )
    issues = [_serialize_issue(item) for item in resp.get("Items", [])]
    return _response(200, {"issues": issues, "count": len(issues)})


def _handle_post_issues(event: dict[str, Any]) -> dict[str, Any]:
    body, parse_err = _parse_json_body(event)
    if parse_err or body is None:
        return _error_response(400, parse_err or "Invalid request body")

    zone_id = body.get("zone_id")
    if not isinstance(zone_id, str) or not zone_id.strip():
        return _error_response(400, "zone_id must be a non-empty string")
    zone_id = zone_id.strip()

    category_raw = body.get("category")
    if not isinstance(category_raw, str):
        return _error_response(
            400,
            f"category must be one of {sorted(VALID_ISSUE_CATEGORIES)}",
        )
    category = category_raw.strip().upper()
    if category not in VALID_ISSUE_CATEGORIES:
        return _error_response(
            400,
            f"category must be one of {sorted(VALID_ISSUE_CATEGORIES)}",
        )

    title = body.get("title")
    if not isinstance(title, str) or not title.strip() or len(title.strip()) > 120:
        return _error_response(400, "title must be a non-empty string up to 120 characters")
    title = title.strip()

    description = body.get("description")
    if not isinstance(description, str) or not description.strip() or len(description.strip()) > 1000:
        return _error_response(400, "description must be a non-empty string up to 1000 characters")
    description = description.strip()

    severity_raw = body.get("severity")
    if not isinstance(severity_raw, str):
        return _error_response(
            400,
            f"severity must be one of {sorted(VALID_ISSUE_SEVERITIES)}",
        )
    severity = severity_raw.strip().upper()
    if severity not in VALID_ISSUE_SEVERITIES:
        return _error_response(
            400,
            f"severity must be one of {sorted(VALID_ISSUE_SEVERITIES)}",
        )

    image_key = body.get("image_key")
    if image_key is not None:
        if not isinstance(image_key, str):
            return _error_response(400, "image_key must be a string")
        image_key = image_key.strip()
        if image_key and (not image_key.startswith("issues/") or ".." in image_key):
            return _error_response(400, "image_key must be a valid 'issues/<file>' S3 key")

    now = _utc_now()
    iso_now = _format_iso(now)
    issue_id = _short_id()

    item: dict[str, Any] = {
        "PK": "ISSUE",
        "SK": f"{iso_now}#{issue_id}",
        "issue_id": issue_id,
        "zone_id": zone_id,
        "category": category,
        "title": title,
        "description": description,
        "severity": severity,
        "status": "OPEN",
        "created_at": iso_now,
    }
    if image_key:
        item["image_key"] = image_key

    table.put_item(Item=item)
    return _response(201, {"issue": _serialize_issue(item)})


def _handle_post_upload_url(event: dict[str, Any]) -> dict[str, Any]:
    body, parse_err = _parse_json_body(event)
    if parse_err or body is None:
        return _error_response(400, parse_err or "Invalid request body")

    content_type_raw = body.get("content_type")
    if not isinstance(content_type_raw, str):
        return _error_response(
            400,
            f"content_type must be one of {sorted(ALLOWED_UPLOAD_CONTENT_TYPES)}",
        )
    content_type = content_type_raw.strip().lower()
    ext = ALLOWED_UPLOAD_CONTENT_TYPES.get(content_type)
    if not ext:
        return _error_response(
            400,
            f"content_type must be one of {sorted(ALLOWED_UPLOAD_CONTENT_TYPES)}",
        )

    if not BUCKET_NAME:
        logger.error("BUCKET_NAME environment variable is not configured")
        return _error_response(500, "S3 upload bucket is not configured")

    image_key = f"issues/{uuid.uuid4()}.{ext}"
    upload_url = s3_client.generate_presigned_url(
        "put_object",
        Params={
            "Bucket": BUCKET_NAME,
            "Key": image_key,
            "ContentType": content_type,
        },
        ExpiresIn=PRESIGNED_PUT_TTL_SECONDS,
    )

    return _response(
        200,
        {
            "upload_url": upload_url,
            "image_key": image_key,
            "content_type": content_type,
        },
    )


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """AWS API Gateway HTTP API v2 entrypoint."""
    start_time = time.perf_counter()
    try:
        method = (
            event.get("requestContext", {})
            .get("http", {})
            .get("method", "")
            .upper()
        )
        path = _normalize_path(event)

        if method == "OPTIONS":
            return _response(200, {"status": "ok"})

        if method == "GET" and path == "/health":
            return _handle_health(start_time)
        if method == "GET" and path == "/zones":
            return _handle_get_zones()
        if method == "POST" and path == "/checkin":
            return _handle_post_checkin(event)
        if method == "GET" and path == "/issues":
            return _handle_get_issues()
        if method == "POST" and path == "/issues":
            return _handle_post_issues(event)
        if method == "POST" and path == "/upload-url":
            return _handle_post_upload_url(event)

        return _error_response(404, f"Route not found: {method} {path}")
    except (ClientError, BotoCoreError) as exc:
        logger.exception("AWS service error while processing request: %s", exc)
        return _error_response(500, "Internal AWS service error")
    except Exception as exc:
        logger.exception("Unhandled error in lambda_handler: %s", exc)
        return _error_response(500, "Internal server error")
