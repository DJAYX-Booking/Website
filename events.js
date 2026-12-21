(() => {
  const box = document.getElementById("public-events");
  if (!box) return;
  const format = new Intl.DateTimeFormat("en-GB", {day:"numeric",month:"long",year:"numeric",timeZone:"Europe/Berlin"});
  const clock = new Intl.DateTimeFormat("en-GB", {hour:"numeric",minute:"2-digit",hour12:true,timeZone:"Europe/Berlin"});
  function card(message) {
    const el = document.createElement("div"); el.className = "card";
    const h = document.createElement("h3"); h.textContent = message; el.append(h);
    return el;
  }
  function link(label, href, className, external = false) {
    const a = document.createElement("a");
    a.textContent = label; a.href = href; a.className = className;
    if (external) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
    return a;
  }
  function point(e) {
    if (!Array.isArray(e.geo) || e.geo.length !== 2) return null;
    const [lat, lon] = e.geo;
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) < 85 && Math.abs(lon) <= 180 ? [lat, lon] : null;
  }
  function mapPreview(e, geo) {
    const [lat, lon] = geo;
    const map = document.createElement("iframe");
    const dx = 0.0025 / Math.max(0.35, Math.cos(lat * Math.PI / 180));
    const dy = 0.0016;
    const params = new URLSearchParams({
      bbox: [Math.max(-180, lon-dx), Math.max(-85, lat-dy), Math.min(180, lon+dx), Math.min(85, lat+dy)].join(","),
      layer:"mapnik",
      marker: geo.join(",")
    });
    map.className = "event-map";
    map.src = "https://www.openstreetmap.org/export/embed.html?" + params.toString();
    map.title = "Map: " + (e.location || e.title);
    map.loading = "lazy";
    map.referrerPolicy = "no-referrer";
    return map;
  }
  fetch("events.json", {cache:"no-cache"}).then(r => {
    if (!r.ok) throw Error("Events unavailable");
    return r.json();
  }).then(events => {
    const now = Date.now();
    const upcoming = events.filter(e => Date.parse(e.end) > now).sort((a,b) => Date.parse(a.start)-Date.parse(b.start));
    if (!upcoming.length) { box.replaceChildren(card("More dates coming soon")); return; }
    const cards = upcoming.map(e => {
      const el = card(e.title), d = document.createElement("div");
      el.classList.add("event-card"); d.className = "event-date";
      const start = new Date(e.start), end = new Date(e.end);
      const dateLabel = e.night_before && typeof format.formatRange === "function" ? format.formatRange(new Date(start.getTime()-3600000),start) : format.format(start);
      d.textContent = dateLabel + (e.all_day ? "" : " | " + clock.format(start) + (e.end_tbc ? " (end TBC)" : " – " + clock.format(end) + (format.format(start) !== format.format(end) ? " (" + format.format(end) + ")" : "")));
      el.prepend(d);
      if (e.location) {
        const p = document.createElement("p"); p.className = "event-location";
        p.textContent = e.location; el.append(p);
      }
      const geo = point(e);
      if (geo) el.append(mapPreview(e, geo));
      const actions = document.createElement("div"); actions.className = "event-actions";
      if (e.calendar_url && /^calendar\/event-[a-f0-9]{20}\.ics$/.test(e.calendar_url)) {
        const a = link("Add to calendar", e.calendar_url, "event-action event-action-primary");
        a.download = (String(e.title).replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s+/g,"-") || "DJAYX-event") + ".ics";
        a.setAttribute("aria-label", "Add " + e.title + " to calendar (ICS)");
        actions.append(a);
      }
      if (e.location || geo) {
        const destination = e.location || geo.join(",");
        const directions = "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(destination);
        const a = link("Get directions", directions, "event-action event-action-secondary", true);
        a.setAttribute("aria-label", "Get directions to " + destination);
        actions.append(a);
      }
      if (actions.children.length) el.append(actions);
      if (e.url) {
        try {
          const u = new URL(e.url);
          if (["https:","http:"].includes(u.protocol)) el.append(link("Event info / tickets", u.href, "event-tickets", true));
        } catch {}
      }
      return el;
    });
    box.replaceChildren(...cards);
  }).catch(() => box.replaceChildren(card("Event dates temporarily unavailable")));
})();
