// Lists stay where they were. Twitch keeps its lists, and goes back to the place only when the page is long enough at once.
// Home is not: it grows again while it is looked at.
(() => {
    'use strict';
    const page = globalThis.onlylivePage;
    if (!page || page.desktop) return;
    const LONGEST = 4000, HOLD = 500;
    const tops = new Map();
    /** One visit of a page. The same page opened again starts at its top. */
    const visit = () => location.pathname + location.search + ' ' + (history.state?.key || '');
    const pictures = name => [...document.images].filter(({ src }) => src === name);
    /** What was tapped stays under the finger, also when the page above it has another height by then. */
    function note({ target }) {
        const name = visit(), old = tops.get(name);
        const tapped = target instanceof Element ? target.closest('article, [role="listitem"], li, a[href], button') : null, picture = tapped && (tapped.querySelector('img') || tapped.closest('article')?.querySelector('img'));
        const at = picture?.getBoundingClientRect();
        tops.delete(name);
        tops.set(name, { top: scrollY, picture: at?.height > 0 ? picture.src : null, at: at?.top, left: at?.left });
        // The small player opens its stream right after the tap on it.
        if (old?.picture && old.top === scrollY && !picture) tops.set(name, old);
        if (tops.size > 30) tops.delete(tops.keys().next().value);
    }
    let turn = 0;
    /** Where the page has to be for the tapped picture to be where it was. */
    function placeFor({ top, picture, at, left }) {
        if (!picture) return top;
        const far = pictures(picture).map(image => image.getBoundingClientRect()).filter(box => box.height > 0 && Math.abs(box.left - left) < 40).map(box => box.top - at).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
        return far !== undefined && Math.abs(scrollY + far - top) < 2000 ? Math.max(0, scrollY + far) : top;
    }
    function restore(place) {
        const mine = ++turn, name = visit(), end = performance.now() + LONGEST;
        let since = 0;
        (function step() {
            const now = performance.now();
            if (mine !== turn || visit() !== name || now > end) return;
            // A page that is left in the small player's way is still there for a moment.
            const most = document.documentElement.scrollHeight - innerHeight, long = most >= place.top - 1, to = Math.min(long ? placeFor(place) : place.top, most);
            if (to > 0 && Math.abs(scrollY - to) > 1) scrollTo({ top: to, behavior: 'instant' });
            if (!long) since = 0;
            else if (!since) since = now;
            else if (now - since > HOLD) return;
            requestAnimationFrame(step);
        })();
    }
    // The page is left by a tap, or by the small player that opens its stream.
    window.addEventListener('click', note, true);
    window.addEventListener('onlylive-go', note, true);
    window.addEventListener('popstate', () => {
        turn++;
        const place = tops.get(visit());
        if (place?.top > 0) restore(place);
    }, true);
    // A finger, or a tap that opens something else, has the last word.
    for (const type of ['touchstart', 'wheel']) window.addEventListener(type, () => { turn++; }, { capture: true, passive: true });
})();
