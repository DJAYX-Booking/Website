import json
import os
from datetime import datetime, date, time, timedelta, timezone
from zoneinfo import ZoneInfo
from urllib.request import urlopen
from urllib.parse import urlparse
from icalendar import Calendar
from public_event_assets import calendar_geo, export_assets

tz = ZoneInfo("Europe/Berlin")
url = os.environ["PUBLIC_CALENDAR_URL"].replace("webcal://", "https://", 1)
if urlparse(url).scheme != "https" or not (urlparse(url).hostname or "").endswith(".icloud.com"):
    raise ValueError("Expected public iCloud HTTPS calendar")
with urlopen(url, timeout=30) as response:
    raw = response.read(5_000_001)
if len(raw) > 5_000_000:
    raise ValueError("Calendar exceeds size limit")
cal = Calendar.from_ical(raw)
def dt(value):
    if not isinstance(value, datetime):
        return datetime.combine(value, time.min, tz)
    return value.replace(tzinfo=tz) if value.tzinfo is None else value
events = []
now = datetime.now(timezone.utc)
# Temporary public booking fallback. The iCloud feed wins
# whenever it contains this booking (including changed times or cancellations).
# Remove each entry once public-feed delivery is confirmed.
manual_events = [dict(
    title="Winterfahrer-Treffen 2.0 – Après-Ski-Party",
    location="Klassikstadt, Frankfurt am Main",
    start="2027-01-24T10:00:00+01:00",
    end="2027-01-24T17:00:00+01:00",
    all_day=False,
    url="",
), dict(
    title="DJAYX B2B Tonlehrer – Housebar55",
    location="Housebar55, Frankfurt am Main",
    start="2026-12-23T00:00:00+01:00",
    end="2026-12-23T03:00:00+01:00",
    all_day=False,
    url="",
    end_tbc=True,
    night_before=True,
)]
def title_key(value):
    return " ".join(str(value).split()).casefold()
manual_titles = {title_key(e["title"]) for e in manual_events}
manual_titles_seen = set()
for e in cal.walk("VEVENT"):
    key = title_key(e.get("SUMMARY", ""))
    if key in manual_titles:
        manual_titles_seen.add(key)
    if str(e.get("STATUS", "")).upper() in ("CANCELLED", "TENTATIVE"):
        continue
    if str(e.get("CLASS", "PUBLIC")).upper() != "PUBLIC":
        continue
    if e.get("RRULE") or e.get("RECURRENCE-ID"):
        continue
    if not e.get("DTSTART") or not e.get("SUMMARY"):
        continue
    start_raw = e.decoded("DTSTART")
    all_day = not isinstance(start_raw, datetime)
    start = dt(start_raw)
    end = dt(e.decoded("DTEND")) if e.get("DTEND") else start + (e.decoded("DURATION") if e.get("DURATION") else timedelta(days=1) if all_day else timedelta(hours=1))
    if end <= now:
        continue
    link = str(e.get("URL", ""))
    if urlparse(link).scheme not in ("https", "http"):
        link = ""
    event = dict(title=str(e["SUMMARY"]),location=str(e.get("LOCATION","")),start=start.isoformat(),end=end.isoformat(),all_day=all_day,url=link)
    point = calendar_geo(e)
    if point:
        event["geo"] = point
    description = str(e.get("DESCRIPTION", "")).casefold()
    if "end time tbc" in description:
        event["end_tbc"] = True
    if "tuesday night" in description and start.astimezone(tz).hour == 0:
        event["night_before"] = True
    events.append(event)
for manual_event in manual_events:
    if title_key(manual_event["title"]) not in manual_titles_seen and datetime.fromisoformat(manual_event["end"]) > now:
        events.append(manual_event)
events.sort(key=lambda e: datetime.fromisoformat(e["start"]))
export_assets(events)
with open("events.json","w",encoding="utf-8") as f:
    json.dump(events,f,ensure_ascii=False,indent=2)
    f.write("\n")
