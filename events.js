(() => {
  const box = document.getElementById("public-events");
  if (!box) return;
  const format = new Intl.DateTimeFormat("en-GB", {day:"numeric",month:"long",year:"numeric",timeZone:"Europe/Berlin"});
  const clock = new Intl.DateTimeFormat("en-GB", {hour:"numeric",minute:"2-digit",hour12:true,timeZone:"Europe/Berlin"});
  function card(message) { const el=document.createElement("div"); el.className="card"; const h=document.createElement("h3"); h.textContent=message; el.append(h); return el; }
  fetch("events.json", {cache:"no-cache"}).then(r=>{if(!r.ok)throw Error("Events unavailable");return r.json();}).then(events=>{
    const now=Date.now();
    const upcoming=events.filter(e=>Date.parse(e.end)>now).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
    if(!upcoming.length){box.replaceChildren(card("More dates coming soon"));return;}
    const cards=upcoming.map(e=>{
      const el=card(e.title), d=document.createElement("div");d.className="event-date";
      const start=new Date(e.start),end=new Date(e.end);
      const dateLabel=e.night_before?format.formatRange(new Date(start.getTime()-3600000),start):format.format(start);
      d.textContent=dateLabel+(e.all_day?"":" | "+clock.format(start)+(e.end_tbc?" (end TBC)":" – "+clock.format(end)+(format.format(start)!==format.format(end)?" ("+format.format(end)+")":"")));
      el.prepend(d);
      if(e.location){const p=document.createElement("p");p.textContent=e.location;el.append(p);}
      if(e.url){try{const u=new URL(e.url);if(["https:","http:"].includes(u.protocol)){const a=document.createElement("a");a.href=u.href;a.textContent="Event info / tickets";a.target="_blank";a.rel="noopener noreferrer";el.append(a);}}catch{}}
      return el;
    });box.replaceChildren(...cards);
  }).catch(()=>box.replaceChildren(card("Event dates temporarily unavailable")));
})();
