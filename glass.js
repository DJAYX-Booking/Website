(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const selector = "#music .card, #highlights .card, #stats .card, #public-events .event-card";
    let frame = 0, pending = null, active = null;
    function clear(card) {
        if (!card) return;
        card.style.removeProperty("--glass-x");
        card.style.removeProperty("--glass-y");
    }
    document.addEventListener("pointermove", e => {
        if (!fine.matches || motion.matches || e.pointerType === "touch") return;
        const card = e.target instanceof Element ? e.target.closest(selector) : null;
        if (!card) {
            clear(active); active = null; pending = null;
            return;
        }
        if (active && active !== card) clear(active);
        active = card;
        pending = {card, x:e.clientX, y:e.clientY};
        if (frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            if (!pending || !pending.card.isConnected) return;
            const {card, x, y} = pending;
            const r = card.getBoundingClientRect();
            const pct = (p, size) => Math.min(100, Math.max(0, p / Math.max(1,size) * 100)).toFixed(1) + "%";
            card.style.setProperty("--glass-x", pct(x-r.left,r.width));
            card.style.setProperty("--glass-y", pct(y-r.top,r.height));
        });
    }, {passive:true});
    document.addEventListener("pointerout", e => {
        if (active && e.target instanceof Element && active.contains(e.target) &&
            (!(e.relatedTarget instanceof Node) || !active.contains(e.relatedTarget))) {
            clear(active); active = null; pending = null;
        }
    }, {passive:true});
    motion.addEventListener?.("change", () => {
        if (motion.matches) { clear(active); active = null; pending = null; }
    });
})();
