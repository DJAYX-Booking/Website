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
  function directionsUrl(e, geo) {
    return "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(e.location || geo.join(","));
  }
  function mapPreview(e, geo) {
    const [lat, lon] = geo;
    const map = document.createElement("div"); map.className = "event-map";
    const viewport = link("", directionsUrl(e, geo), "event-map-link", true);
    viewport.setAttribute("aria-label", "View directions to " + (e.location || e.title));
    const tiles = document.createElement("div"); tiles.className = "event-map-tiles";
    tiles.setAttribute("aria-hidden", "true");
    const pin = document.createElement("span"); pin.className = "event-map-pin"; pin.setAttribute("aria-hidden", "true");
    const fallback = document.createElement("span"); fallback.className = "event-map-fallback"; fallback.textContent = "Open in Maps";
    viewport.append(tiles, pin, fallback);
    map.append(viewport, link("© OpenStreetMap contributors", "https://www.openstreetmap.org/copyright", "event-map-credit", true));
    // Raster tiles: load only the visible viewport, and respect browser HTTP caching.
    const zoom = 16, n = 2 ** zoom, size = 256;
    const cx = (lon + 180) / 360 * n * size;
    const cy = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n * size;
    const tileCache = new Map();
    let shown = false, previousSize = "";
    function draw() {
      if (!shown) return;
      const w = viewport.clientWidth, h = viewport.clientHeight;
      if (!w || !h || previousSize === w + "x" + h) return;
      previousSize = w + "x" + h;
      const left = cx - w/2, top = cy - h/2;
      const visible = [];
      for (let x = Math.floor(left / size); x <= Math.floor((left + w - 1) / size); x++) {
        for (let y = Math.floor(top / size); y <= Math.floor((top + h - 1) / size); y++) {
          if (y < 0 || y >= n) continue;
          const tileX = ((x % n) + n) % n, key = x + ":" + y;
          let img = tileCache.get(key);
          if (!img) {
            img = document.createElement("img"); img.alt = ""; img.decoding = "async";
            img.width = size; img.height = size;
            img.referrerPolicy = "strict-origin-when-cross-origin";
            img.addEventListener("error", () => { if (img.isConnected) map.classList.add("map-unavailable"); });
            img.src = "https://tile.openstreetmap.org/" + zoom + "/" + tileX + "/" + y + ".png";
            tileCache.set(key,img);
          }
          img.style.left = (x*size-left) + "px"; img.style.top = (y*size-top) + "px";
          visible.push(img);
        }
      }
      tiles.replaceChildren(...visible);
    }
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          shown = true; draw(); observer.disconnect();
        }
      });
      observer.observe(map);
    } else { shown = true; requestAnimationFrame(draw); }
    if ("ResizeObserver" in window) new ResizeObserver(draw).observe(viewport);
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
        const directions = directionsUrl(e, geo);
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
