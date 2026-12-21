"""Prepare map metadata and individual calendar downloads for public events."""
import hashlib
import math
import re
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

BERLIN = ZoneInfo("Europe/Berlin")
# Only verified public venue addresses; calendar coordinates take precedence.
VENUES = (
    (re.compile(r"house\s*bar\s*55", re.I), "Housebar55, Elbestraße 55, 60329 Frankfurt am Main, Germany", (50.1101, 8.66603)),
    (re.compile(r"klassikstadt", re.I), "Klassikstadt, Orber Straße 4a, 60386 Frankfurt am Main, Germany", (50.131503, 8.755509)),
)

def coordinates(values):
    try:
        lat, lon = map(float, values)
        if math.isfinite(lat) and math.isfinite(lon) and -90 <= lat <= 90 and -180 <= lon <= 180:
            return [lat, lon]
    except (ValueError, TypeError):
        pass
    return None

def calendar_geo(component):
    """Use only the calendar's explicit geographic metadata; no guessing/geocoding."""
    prop = component.get("GEO")
    if prop is not None:
        result = coordinates((getattr(prop, "latitude", None), getattr(prop, "longitude", None)))
        if result:
            return result
        result = coordinates(str(prop).split(";"))
        if result:
            return result
    structured = component.get("X-APPLE-STRUCTURED-LOCATION")
    if structured:
        match = re.match(r"^geo:([^,;]+),([^,;]+)(?:[,;].*)?$", str(structured), re.I)
        if match:
            return coordinates(match.groups())
    return None

def enrich(event):
    location = event.get("location") or ""
    if "frankfurt" in location.casefold():
        for pattern, address, point in VENUES:
            if pattern.search(location):
                event["location"] = address
                if not coordinates(event.get("geo", [])):
                    event["geo"] = list(point)
                break
    if not coordinates(event.get("geo", [])):
        event.pop("geo", None)

def escape(value):
    return str(value).replace("\\", "\\\\").replace("\r\n", "\\n").replace("\r", "\\n").replace("\n", "\\n").replace(";", "\\;").replace(",", "\\,")

def fold(line):
    """Fold at 75 UTF-8 bytes; continuation space counts towards the limit."""
    parts, part, size = [], "", 0
    for char in line:
        width = len(char.encode("utf-8"))
        if size + width > 75:
            parts.append(part)
            part, size = " ", 1
        part += char
        size += width
    parts.append(part)
    return "\r\n".join(parts)

def utc_stamp(value):
    return value.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")

def ics(event, identifier):
    start, end = (datetime.fromisoformat(event[k]) for k in ("start", "end"))
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//DJAYX//Public Events//EN",
             "CALSCALE:GREGORIAN", "BEGIN:VEVENT", "UID:" + identifier + "@djayx-booking.com",
             "DTSTAMP:" + utc_stamp(datetime.now(timezone.utc))]
    if event.get("all_day"):
        lines += ["DTSTART;VALUE=DATE:" + start.astimezone(BERLIN).strftime("%Y%m%d"),
                  "DTEND;VALUE=DATE:" + end.astimezone(BERLIN).strftime("%Y%m%d")]
    else:
        lines.append("DTSTART:" + utc_stamp(start))
        if not event.get("end_tbc"):
            lines.append("DTEND:" + utc_stamp(end))
    lines += ["SUMMARY:" + escape(event["title"])]
    if event.get("location"):
        lines.append("LOCATION:" + escape(event["location"]))
    if event.get("geo"):
        lines.append("GEO:" + ";".join(str(v) for v in event["geo"]))
    if event.get("end_tbc"):
        lines.append("DESCRIPTION:End time to be confirmed.")
    lines += ["URL:https://djayx-booking.com/#events", "END:VEVENT", "END:VCALENDAR"]
    return "\r\n".join(fold(line) for line in lines) + "\r\n"

def export_assets(events, root=Path(".")):
    folder = root / "calendar"
    folder.mkdir(exist_ok=True)
    desired = set()
    for event in events:
        enrich(event)
        # Stable for an unchanged event, independent of file creation time.
        identifier = hashlib.sha256((event["title"] + "\n" + event["start"]).encode("utf-8")).hexdigest()[:20]
        name = "event-" + identifier + ".ics"
        desired.add(name)
        (folder / name).write_bytes(ics(event, identifier).encode("utf-8"))
        event["calendar_url"] = "calendar/" + name
    # Delete stale generated files only from the build's event asset directory.
    for path in folder.glob("event-*.ics"):
        if path.name not in desired:
            path.unlink()
