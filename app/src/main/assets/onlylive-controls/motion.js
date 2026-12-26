// Movement when a page changes and when a stream opens. mini.js has closing. The player itself is not moved: a picture of the stream travels
// above the page, and is gone when the stream plays.
(() => {
    'use strict';
    const page = globalThis.onlylivePage;
    // Twitch's site for computers has its own ways, and its own small player.
    if (!page || page.desktop) return;
    const EASE = 'cubic-bezier(.05, .7, .1, 1)', HEADER = 58;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    // Pages that are not about one stream or video, and those that are: /name, /videos/1, /name/video/1, /name/clip/x.
    const LISTS = /^\/(?:$|(?:home|directory|search|settings|activity|following|inventory|wallet|subscriptions|login|signup|drops|store|turbo|prime|jobs|p|privacy|friends|messages|broadcast)(?:\/|$))/;
    const WATCH = /^\/(?:videos\/\d+|clip\/[\w-]+|\w+\/(?:v|video|clip)\/[\w-]+|\w+)\/?$/;
    const watching = (path = location.pathname) => !LISTS.test(path) && WATCH.test(path);
    const same = (one, other) => one.toLowerCase().replace(/\/$/, '') === other.toLowerCase().replace(/\/$/, '');
    const moves = () => page.choices.moves !== false && !page.small && !calm.matches && !document.fullscreenElement && !!document.body;
    const frame = () => new Promise(done => requestAnimationFrame(done));

    function boxOf(element) {
        const box = element?.getBoundingClientRect();
        return box && box.width > 40 && box.height > 30 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth ? box : null;
    }
    /** The video that the page is about. Not a silent preview, and not the one in the corner. */
    const pageVideo = () => watching() ? [...document.querySelectorAll('video')].filter(video => !video.closest('#onlylive-mini')).sort((a, b) => b.offsetWidth - a.offsetWidth)[0] || null : null;
    const between = (from, to) => `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
    /** Whatever happens to the animation, nothing may stay above the page. */
    function run(made, steps, duration, easing = EASE) {
        const gone = setTimeout(() => made.remove(), duration + 400);
        return made.animate(steps, { duration, easing, fill: 'both' }).finished.then(() => clearTimeout(gone), () => { clearTimeout(gone); made.remove(); });
    }
    /** Where Twitch puts the player on a phone that is held upright. */
    function placeOfPlayer() {
        const box = boxOf(pageVideo());
        if (box) return box;
        if (innerWidth > innerHeight || innerWidth > 700) return null;
        return { left: 0, top: HEADER, width: innerWidth, height: innerWidth * 9 / 16 };
    }
    function coverPage(player) {
        const made = document.createElement('div');
        made.className = 'onlylive-cover';
        made.setAttribute('aria-hidden', 'true');
        made.style.paddingTop = player.top + player.height + 'px';
        for (let i = 0; i < 6; i++) made.append(document.createElement('i'));
        document.body.append(made);
        made.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
        return made;
    }

    // Opening: the picture that was tapped grows into the player. It starts at the tap, not when Twitch has the page:
    // until then a sketch of the page is below it.
    let turn = 0, touched = 0;
    window.addEventListener('pointerdown', () => { touched = performance.now(); }, true);
    const channelOf = image => /\/previews-ttv\/live_user_(\w+?)-\d/.exec(image.currentSrc || image.src)?.[1];
    /** The picture of a stream or video that this tap opens, and its page. */
    function pictureOf(target) {
        const tapped = target.closest('a[href], button');
        if (!tapped) return null;
        const path = tapped.matches('a') && tapped.origin === location.origin && watching(tapped.pathname) ? tapped.pathname : null;
        const large = image => image.naturalWidth > 0 && boxOf(image)?.width > 80;
        let image = [...tapped.querySelectorAll('img')].find(large);
        if (path) {
            image ||= [...tapped.closest('article, [role="listitem"], li')?.querySelectorAll('img') || []].find(large);
            return image && { image, path };
        }
        const channel = tapped.matches('button') && image && channelOf(image);
        return channel ? { image, path: '/' + channel } : null;
    }
    async function open({ image, path }) {
        const mine = ++turn, from = boxOf(image), there = () => same(location.pathname, path);
        if (!from || there()) return;
        const picture = image.cloneNode(), before = location.pathname, started = performance.now();
        for (const name of ['id', 'class', 'style', 'loading']) picture.removeAttribute(name);
        // No other size of it: that would have to load first.
        picture.removeAttribute('srcset');
        // It is needed in the first frame.
        picture.decoding = 'sync';
        picture.src = image.currentSrc || image.src;
        /** False when something else was opened meanwhile, or it took too long. */
        const until = async (test, longest) => {
            const end = performance.now() + longest;
            while (mine === turn && moves() && performance.now() < end) { if (test()) return true; await frame(); }
            return false;
        };
        let to = placeOfPlayer();
        if (!to && !(await until(() => there() && (to = boxOf(pageVideo())), 2500))) return;
        const cover = coverPage(to), made = document.createElement('div'), parts = [cover, made];
        made.className = 'onlylive-ghost';
        made.setAttribute('aria-hidden', 'true');
        for (const side of ['left', 'top', 'width', 'height']) made.style[side] = to[side] + 'px';
        made.append(picture);
        document.body.append(made);
        const drop = () => parts.forEach(part => part.remove());
        const last = setTimeout(drop, 12000);
        const leave = (part, time) => part.isConnected && mine === turn
            ? part.animate([{ opacity: 1 }, { opacity: 0 }], { duration: time, easing: 'linear', fill: 'both' }).finished.then(() => part.remove(), () => part.remove()) : part.remove();
        try {
            const grown = made.animate([{ transform: between(from, to), borderRadius: '8px' }, { transform: 'none', borderRadius: '0px' }], { duration: 380, easing: EASE, fill: 'both' }).finished;
            const arrived = await until(() => there() || location.pathname !== before, 5000) && there();
            await grown;
            if (!arrived) { await Promise.all(parts.map(part => leave(part, 160))); return; }
            const since = performance.now(), wanted = () => touched > since || !there();
            const fit = async () => {
                const real = boxOf(pageVideo());
                if (!real || Math.abs(real.height - to.height) + Math.abs(real.top - to.top) <= 3) return;
                await made.animate([{ transform: 'none' }, { transform: between(real, to) }], { duration: 140, easing: EASE, fill: 'both' }).finished;
            };
            // The page and the stream do not wait for each other. A finger on the page ends the waiting.
            const plays = () => { const video = pageVideo(); return video && !video.paused && video.readyState > 2 && video.currentTime > 0; };
            await Promise.all([
                until(() => wanted() || pageVideo()?.offsetHeight > 0, 5000).then(() => leave(cover, 200)),
                until(() => wanted() || plays(), Math.max(400, 8000 - (since - started))).then(fit).then(() => leave(made, 180))
            ]);
        } catch (_) { /* Taken away below. */ }
        finally { clearTimeout(last); drop(); }
    }

    page.motion = { EASE, HEADER, watching, same, moves, frame, boxOf, pageVideo, between, run, placeOfPlayer, coverPage };

    // Pages slide in a little: from the side of the tab that was tapped, and from the other side on the way back. The page
    // of a stream has its own way in.
    let side = null;
    const barOf = target => {
        const tab = target.closest('a[href="/"], a[href="/directory"], a[href="/home"]'), box = tab?.getBoundingClientRect();
        return box && box.height > 30 && box.height < 100 && box.top > innerHeight - 150 ? tab : null;
    };
    const tabNow = bar => [...bar.querySelectorAll('a[href]')].find(({ pathname }) => pathname === '/' ? location.pathname === '/' : location.pathname.startsWith(pathname));
    function sideOf(target) {
        const link = target.closest('a[href]');
        if (!link || link.origin !== location.origin || link.pathname === location.pathname) return;
        const tab = barOf(target);
        if (tab) {
            const icon = tab.querySelector('svg'), before = tabNow(tab.parentElement);
            icon?.animate([{ transform: 'none' }, { transform: 'scale(1.16)', offset: .4 }, { transform: 'none' }], { duration: 300, easing: 'ease-out' });
            side = before && before !== tab ? Math.sign(tab.getBoundingClientRect().left - before.getBoundingClientRect().left) * 28 : 0;
        } else side = 28;
    }
    let shown = location.pathname;
    function showPage(node) {
        const from = side ?? 28, left = watching(shown);
        side = null;
        shown = location.pathname;
        // The cover of the page that was left goes away above it.
        if (document.querySelector('.onlylive-veil')) return;
        if (watching() || !moves() || typeof node.animate !== 'function') return;
        node.animate([{ opacity: 0, transform: `translateX(${left ? 0 : from}px)` }, { opacity: 1, transform: 'none' }], { duration: 300, easing: EASE });
    }
    new MutationObserver(records => {
        if (shown === location.pathname) return;
        const added = records.filter(({ target }) => target.id === 'page-main-content-wrapper').flatMap(({ addedNodes }) => [...addedNodes]).find(node => node.nodeType === 1);
        if (added) showPage(added);
    }).observe(document, { childList: true, subtree: true });
    function still() { document.documentElement?.toggleAttribute('data-onlylive-still', page.choices.moves === false); }
    page.changes.add(still);
    still();

    window.addEventListener('popstate', () => { if (!page.motion.going) { turn++; side = -28; } }, true);
    window.addEventListener('click', event => {
        if (!event.target.closest || !event.isTrusted || !moves()) return;
        side = null;
        sideOf(event.target);
        const found = pictureOf(event.target);
        if (found) open(found);
    }, true);
})();
