// Leaving a stream. Its player goes to a corner and plays on, until the cross ends it or another stream opens. When that is
// off in the settings, it falls away. The way there is the same from a swipe down, the back gesture and a tapped link.
(() => {
    'use strict';
    const page = globalThis.onlylivePage, motion = page?.motion, choices = page?.choices;
    if (!motion) return;
    const HELD = 'data-onlylive-held', KNOWN = 'data-onlylive-player';
    const { boxOf, moves, watching, same, between, pageVideo } = motion;
    // Slower at the start than the rest of the app: the video goes a long way. After a swipe it is already on its way.
    const TRAVEL = 'cubic-bezier(.3, .1, .1, 1)', THROWN = 'cubic-bezier(.2, .5, .2, 1)', FALL = 'cubic-bezier(.35, .1, .7, 1)';
    const plain = box => box && { left: box.left, top: box.top, width: box.width, height: box.height };
    const wait = time => new Promise(done => setTimeout(done, time));
    const here = () => location.pathname + location.search;
    const ask = (video, what) => video.dispatchEvent(new CustomEvent('onlylive-ask', { detail: what }));

    let held = null, seen = null, resume = null;
    /** What is known of the video while its page is there. */
    function remember() {
        if (!watching() || held?.early) return;
        const video = pageVideo();
        if (!video) return;
        const old = seen?.video === video ? seen : null;
        seen = { video, runs: !video.paused, address: old && same(old.path, location.pathname) ? old.address : here(), path: location.pathname, place: video.parentElement, box: !drag?.on && plain(boxOf(video)) || old?.box };
    }

    // A video whose page is gone stops by itself, and nobody asked for that. That event does not come here any more.
    for (const type of ['play', 'pause']) window.addEventListener(type, ({ target }) => { if (seen && target === seen.video) seen.runs = type === 'play'; }, true);

    // The corner.
    // Twitch's tabs at the bottom. The page of a stream has none, and the video goes to the place above them at once.
    let tabs = null, missing = 0;
    function heightOfTabs() {
        const bar = [...document.querySelectorAll('a[href="/directory"]')].map(tab => tab.getBoundingClientRect()).find(({ top, height }) => height > 30 && height < 100 && top > innerHeight - 150 && top <= innerHeight);
        return bar ? Math.max(bar.height, innerHeight - bar.top) : 0;
    }
    const travels = () => watching() || !!held && (!held.at || held.box.hasAttribute('data-moving'));
    function bottom() {
        const height = heightOfTabs();
        if (height) tabs = height;
        return 12 + (height || (travels() ? tabs ?? (innerWidth > 700 ? 0 : 57) : 0));
    }
    function corner(ratio) {
        let width = Math.min(240, innerWidth * .5), height = width / ratio;
        if (ratio < 1) { height = Math.min(230, innerHeight * .3); width = Math.max(112, height * ratio); }
        return { left: choices.miniLeft ? 12 : innerWidth - 12 - width, top: innerHeight - bottom() - height, width, height };
    }
    function put(box, at) { for (const side of ['left', 'top', 'width', 'height']) { const value = at[side] + 'px'; if (box.style[side] !== value) box.style[side] = value; } }
    /** To its place, when that is another one now. Not while it moves, or a finger has it. */
    function settle() {
        if (!held || held.falls || held.opens || held.closes || page.small) return;
        const { box, ratio, at } = held;
        if (box.hasAttribute('data-moving') || box.style.transform) { settleLater(); return; }
        // Between two pages the tabs are gone for a moment.
        if (!watching() && !heightOfTabs() && innerHeight - at.top - at.height > 13 && missing++ < 4) { settleLater(); return; }
        missing = 0;
        const to = corner(ratio);
        if (Math.abs(to.left - at.left) + Math.abs(to.top - at.top) + Math.abs(to.width - at.width) + Math.abs(to.height - at.height) < .5) return;
        put(box, held.at = to);
        if (moves()) box.animate([{ transform: between(at, to) }, { transform: 'none' }], { duration: 200, easing: THROWN });
    }
    let placing = null;
    /** The page changes many times in a row, and looking at it each time would take the time it needs itself. */
    function settleLater() { if (held && !placing) placing = setTimeout(() => { placing = null; settle(); }, 150); }
    /** The picture in the player, without the black beside it. */
    function pictureIn(box, ratio) {
        const width = Math.min(box.width, box.height * ratio), height = width / ratio;
        return { left: box.left + (box.width - width) / 2, top: box.top + (box.height - height) / 2, width, height };
    }
    const SVG = 'http://www.w3.org/2000/svg';
    function button(name, shape, use) {
        const made = document.createElement('button'), svg = document.createElementNS(SVG, 'svg'), path = document.createElementNS(SVG, 'path');
        made.type = 'button';
        made.id = 'onlylive-mini-' + name;
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        path.setAttribute('d', shape);
        svg.append(path);
        made.append(svg);
        made.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); if (event.isTrusted) use(); });
        return made;
    }
    const PLAY = 'M8 5v14l11-7Z', PAUSE = 'M7 5h3.5v14H7ZM13.5 5H17v14h-3.5Z';
    function label() {
        if (!held?.controls) return;
        const { open, play, end } = held.controls, runs = !held.video.paused && !held.video.ended;
        open.setAttribute('aria-label', page.say('Open stream'));
        end.setAttribute('aria-label', page.say('Close stream'));
        play.setAttribute('aria-label', page.say(runs ? 'Pause' : 'Play'));
        play.querySelector('path').setAttribute('d', runs ? PAUSE : PLAY);
    }
    function addControls() {
        const mine = held, { video, box } = mine, line = document.createElement('i');
        const open = button('open', '', () => expand()), end = button('close', 'M6 6l12 12M18 6 6 18', close);
        const play = button('play', PAUSE, () => {
            const stopped = video.paused || video.ended;
            mine.rests = !stopped;
            ask(video, stopped ? 'play' : 'pause');
        });
        line.id = 'onlylive-mini-line';
        held.controls = { open, play, end };
        box.append(open, play, end, line);
        followFinger(held);
        // A live stream has no end: its line is full.
        const live = /^\/\w+\/?$/.test(held.path);
        const passed = () => { line.style.transform = `scaleX(${live ? 1 : video.duration > 0 && Number.isFinite(video.duration) ? Math.min(1, video.currentTime / video.duration) : 0})`; };
        for (const type of ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata']) video.addEventListener(type, () => {
            if (held?.video !== video) return;
            if (type !== 'timeupdate') label();
            passed();
        }, { signal: held.over.signal });
        video.addEventListener('resize', () => {
            if (held?.video !== video || !(video.videoWidth > 0)) return;
            held.ratio = video.videoWidth / video.videoHeight;
            settle();
        }, { signal: held.over.signal });
        label();
        passed();
    }

    /** The page of the video is gone, or about to be: the video leaves it before Twitch ends its player. */
    function leave(thrown = false) {
        if (held || !seen || page.small) return;
        const { video, runs, address, path, place, box: last } = seen;
        seen = null;
        const from = video.isConnected && plain(boxOf(video)) || last || plain(motion.placeOfPlayer());
        const plays = video.hasAttribute(KNOWN) && !video.ended && !video.error && (video.readyState > 1 || video.currentTime > 0);
        const stays = choices.mini !== false && plays, animated = moves() && !!from;
        if (!stays && !animated) { dropDrag(); return; }
        const ratio = video.videoWidth > 0 ? video.videoWidth / video.videoHeight : 16 / 9, box = document.createElement('div');
        box.id = 'onlylive-mini';
        for (const type of ['click', 'contextmenu']) box.addEventListener(type, event => event.stopPropagation());
        if (plays) video.setAttribute(HELD, '');
        held = { video, box, address, path, place, ratio, falls: !stays, opens: false, early: watching() && video.isConnected, since: performance.now(), way: null, over: new AbortController() };
        const pulled = drag?.on ? drag.part * .85 : 0;
        put(box, held.at = stays ? corner(ratio) : from);
        if (animated && held.early) coverOld(held, pulled);
        document.body.append(box);
        const ran = !video.paused || runs && !video.isConnected;
        box.append(video);
        dropDrag();
        page.mini = stays ? held : null;
        // A video that changes its place may stop.
        if (ran && stays) {
            const mine = held, goOn = () => { if (held === mine && !mine.closes && !mine.opens && !mine.rests && !(Date.now() < page.restUntil) && video.paused && !video.ended) ask(video, 'play'); };
            Promise.resolve().then(goOn);
            // A busy page stops it a moment later. Its own button cannot be reached before the way is over.
            if (animated) setTimeout(goOn, 350);
            // Twitch may stop its player as late as that, for a page that is gone.
            let tries = 0;
            video.addEventListener('pause', () => { if (performance.now() - mine.since < 5000 && tries++ < 5) setTimeout(goOn, 150); }, { signal: mine.over.signal });
        }
        if (stays) {
            addControls();
            if (held.early) setTimeout((mine => () => { if (held === mine && mine.early && watching() && same(mine.path, location.pathname)) giveBack(); })(held), 8000);
            if (animated) {
                box.toggleAttribute('data-moving', true);
                held.way = box.animate([{ transform: between(pictureIn(from, ratio), held.at) }, { transform: 'none' }], { duration: 420, easing: thrown ? THROWN : TRAVEL });
                held.way.finished.catch(() => {}).then(() => { box.removeAttribute('data-moving'); settleLater(); });
            }
            tell();
        } else fall(held, from);
    }
    const tell = () => { for (const change of page.changes) change(); };
    /** Down and out of the screen. */
    async function fall(mine, from) {
        const { box, video } = mine;
        box.toggleAttribute('data-moving', true);
        ask(video, 'pause');
        const size = .72, to = `translate(${from.width * (1 - size) / 2}px, ${innerHeight - from.top}px) scale(${size})`;
        mine.way = box.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .45 }, { transform: to, opacity: 0 }], { duration: 340, easing: FALL, fill: 'both' });
        await Promise.race([mine.way.finished.catch(() => {}), wait(800)]);
        // Its page may still be there.
        for (let i = 0; i < 60 && held === mine && mine.early && watching(); i++) await wait(50);
        if (held === mine) { if (mine.early && watching()) giveBack(); else release(); }
    }
    let uncover = null;
    /** The page that is left goes out behind a plain cover while the video is on its way. Making the page itself transparent
        would have the phone draw all of it again for every step. */
    function coverOld(mine, from) {
        uncover?.();
        const cover = document.createElement('div'), end = performance.now() + 3000;
        cover.className = 'onlylive-veil';
        cover.setAttribute('aria-hidden', 'true');
        document.body.append(cover);
        cover.animate([{ opacity: from }, { opacity: 1 }], { duration: 160, easing: 'linear', fill: 'both' });
        // It goes with the first picture of the next page: the phone's graphics do that, however busy the page is.
        uncover = () => {
            uncover = null;
            motion.run(cover, [{ opacity: 1 }, { opacity: 0 }], 180, 'linear').then(() => cover.remove());
        };
        const lift = uncover;
        (function check() {
            if (uncover !== lift) return;
            if (performance.now() < end && watching() && held === mine) setTimeout(check, 30); else lift();
        })();
    }
    /** The movement is handed to the phone's graphics before Twitch gets to work on the next page, which takes all of the page's time. */
    async function begun(way) {
        await Promise.race([way?.ready.catch(() => {}), wait(500)]);
        await Promise.race([motion.frame().then(motion.frame), wait(200)]);
    }
    /** Twitch gets its player back as it would have left it. */
    function release() {
        if (!held) return;
        const { video, box, over } = held;
        held = null;
        page.mini = null;
        over.abort();
        ask(video, 'pause');
        ask(video, 'release');
        video.removeAttribute(HELD);
        // A player that Twitch has not ended yet still finds its video.
        box.remove();
        tell();
    }
    /** The other page did not come: the video goes back into its own. */
    function giveBack() {
        const { video, box, over, place, falls } = held;
        if (!place?.isConnected || pageVideo()) { release(); return; }
        held = null;
        page.mini = null;
        over.abort();
        place.prepend(video);
        video.removeAttribute(HELD);
        ask(video, 'play');
        if (falls) ask(video, 'release');
        box.remove();
        tell();
    }
    function close() {
        if (!held || held.closes) return;
        const mine = held;
        mine.closes = true;
        ask(mine.video, 'pause');
        if (!moves()) { release(); return; }
        motion.run(mine.box, [{ transformOrigin: '50% 50%', transform: 'none', opacity: 1 }, { transformOrigin: '50% 50%', transform: 'scale(.6)', opacity: 0 }], 170, 'ease-in').then(() => { if (held === mine) release(); });
    }

    // How fast a finger is when it lets go. Its own times count: a busy page hears of it late, and of few steps.
    const noted = (path, time, at) => [...path, [time, at]].filter(([when], i, all) => time - when < 120 || i >= all.length - 2);
    function speedOf(path, now) {
        const [time, from] = path[0], [lastTime, last] = path.at(-1);
        return lastTime > time && now - lastTime < 80 ? (last - from) / (lastTime - time) : 0;
    }
    // A finger on the small player. Down, or out at its side, takes it away like the cross; up opens the stream.
    const SLACK = 10, FLICK = .3;
    const wayOf = (right, down) => Math.hypot(right, down) < SLACK ? null : Math.abs(right) > Math.abs(down) ? 'side' : down > 0 ? 'down' : 'up';
    /** The side it is on is the one it goes out at: 1 is the right one. */
    const out = () => choices.miniLeft ? -1 : 1;
    function followFinger(mine) {
        const { box } = mine, listen = (type, use, passive) => box.addEventListener(type, event => { if (event.isTrusted) use(event); }, { passive });
        let hand = null;
        const place = (x, y) => { box.style.transform = x || y ? `translate(${x}px, ${y}px)` : ''; };
        function back() {
            const from = box.style.transform;
            hand = null;
            place(0, 0);
            if (from && moves()) box.animate([{ transform: from }, { transform: 'none' }], { duration: 220, easing: THROWN });
        }
        listen('touchstart', event => {
            if (hand?.way) back();
            const [finger] = event.touches;
            hand = event.touches.length === 1 && !mine.opens && !mine.closes ? { id: finger.identifier, x: finger.clientX, y: finger.clientY, way: null, far: 0, path: [[event.timeStamp, 0]] } : null;
        }, true);
        listen('touchmove', event => {
            if (!hand || held !== mine || mine.opens || mine.closes) return;
            const finger = [...event.touches].find(({ identifier }) => identifier === hand.id);
            if (!finger || event.touches.length > 1) { back(); return; }
            const right = finger.clientX - hand.x, down = finger.clientY - hand.y;
            if (!(hand.way ||= wayOf(right, down))) return;
            event.preventDefault();
            // How far it is on its way. The other way it hardly moves.
            const far = hand.far = hand.way === 'side' ? right * out() : hand.way === 'down' ? down : -down;
            const shown = far > 0 ? Math.max(0, far - SLACK) : far * .15;
            if (hand.way === 'side') place(shown * out(), 0); else place(0, hand.way === 'down' ? shown : -shown);
            hand.path = noted(hand.path, event.timeStamp, far);
        }, false);
        listen('touchend', event => {
            const end = hand && [...event.changedTouches].find(({ identifier }) => identifier === hand.id);
            // A busy phone may tell only where the finger came down and where it left.
            if (hand && !hand.way && end) hand.way = wayOf(end.clientX - hand.x, end.clientY - hand.y);
            if (!hand?.way) { hand = null; return; }
            // No tap on the button below the finger.
            event.preventDefault();
            const { way } = hand;
            const far = !end ? hand.far : way === 'side' ? (end.clientX - hand.x) * out() : way === 'down' ? end.clientY - hand.y : hand.y - end.clientY;
            const speed = speedOf(far === hand.far ? hand.path : noted(hand.path, event.timeStamp, far), event.timeStamp);
            const enough = way === 'side' ? box.offsetWidth * .4 : Math.min(70, box.offsetHeight * .5);
            if (held !== mine || mine.opens || mine.closes || !(far > enough && speed > -.2 || far > 20 && speed > FLICK)) { back(); return; }
            hand = null;
            if (way === 'up') expand(); else throwOut(mine, way === 'side', speed);
        }, false);
        listen('touchcancel', () => { if (hand?.way) back(); hand = null; }, true);
    }
    /** Out of the screen, from where the finger let it go. */
    function throwOut(mine, side, speed) {
        const { box, video } = mine, at = box.getBoundingClientRect(), from = box.style.transform || 'none', edge = 20;
        mine.closes = true;
        ask(video, 'pause');
        if (!moves()) { release(); return; }
        const left = !side ? 0 : out() > 0 ? innerWidth - at.left + edge : -at.right - edge, down = side ? 0 : innerHeight - at.top + edge;
        const time = Math.min(260, Math.max(120, (Math.abs(left) || down) / Math.max(speed, .9)));
        const to = `translate(${left}px, ${down}px)` + (from === 'none' ? '' : ' ' + from);
        box.toggleAttribute('data-moving', true);
        motion.run(box, [{ transform: from }, { transform: to }], time, speed > FLICK ? 'linear' : 'ease-in').then(() => { if (held === mine) release(); });
    }

    // Back to the page of the stream. The small player grows into the place and stays until the one of the page plays.
    function goTo(address) {
        motion.going = true;
        try { document.dispatchEvent(new CustomEvent('onlylive-go', { detail: address })); }
        finally { motion.going = false; }
    }
    function shrink(mine, grown) {
        const { box } = mine;
        put(box, mine.at = corner(mine.ratio));
        const { transform } = getComputedStyle(box);
        grown?.cancel();
        if (transform === 'none' || !moves()) { box.removeAttribute('data-moving'); return; }
        box.animate([{ transform }, { transform: 'none' }], { duration: 420, easing: TRAVEL }).finished.catch(() => {}).then(() => { box.removeAttribute('data-moving'); settleLater(); });
    }
    async function expand() {
        const mine = held;
        if (!mine || mine.opens || mine.closes) return;
        // A finger may have moved it.
        const start = mine.box.style.transform || 'none';
        mine.opens = true;
        const { box, video, address, path } = mine;
        // Only a past broadcast has a place to go on from.
        resume = /\/(?:videos|video|v)\//.test(path) ? { path, at: Date.now(), time: () => video.currentTime } : null;
        const to = moves() ? motion.placeOfPlayer() : null, cover = to && motion.coverPage(to);
        const grown = to && box.animate([{ transform: start }, { transform: between(pictureIn(to, mine.ratio), mine.at) }], { duration: 380, easing: TRAVEL, fill: 'both' });
        box.style.removeProperty('transform');
        box.toggleAttribute('data-moving', true);
        const until = async (test, longest) => {
            const end = performance.now() + longest;
            while (held === mine && mine.opens && !test() && performance.now() < end) await wait(50);
            return test();
        };
        if (grown) await begun(grown);
        if (held === mine) goTo(address);
        const there = () => watching() && same(location.pathname, path);
        const arrived = await until(() => there() && pageVideo()?.offsetHeight > 0, 8000);
        if (cover) {
            // The video stays above the page, whose player is below it.
            cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'both' }).finished.catch(() => {}).then(() => cover.remove());
        }
        if (held === mine && !(arrived && mine.opens)) {
            // The page did not come, or was left again: back to the corner.
            mine.opens = false;
            resume = null;
            shrink(mine, grown);
            return;
        }
        // The listener below takes it away as soon as the page's own player plays, which takes long on a slow connection.
        await until(() => false, 25000);
        if (held === mine) { if (there()) release(); else { mine.opens = false; shrink(mine, grown); } }
    }
    window.addEventListener('playing', event => {
        const video = event.target;
        if (!(video instanceof HTMLVideoElement) || video === held?.video || !watching() || video.closest('#onlylive-mini')) return;
        const from = resume;
        resume = null;
        const time = from?.time();
        if (held && !held.early) release();
        remember();
        if (!from || Date.now() - from.at > 30000 || !same(from.path, location.pathname) || !(time > 5)) return;
        if (Math.abs(video.currentTime - time) > 3) ask(video, 'seek ' + Math.floor(time));
    }, true);

    // Where the page goes. Twitch takes a page away and puts the next one there without loading it.
    let path = location.pathname;
    function moved() {
        const changed = path !== location.pathname;
        path = location.pathname;
        if (!watching()) uncover?.();
        // It left with its page, and another stream has no use for it.
        if (seen && !seen.video.isConnected && !watching()) leave();
        else if (seen && !seen.video.isConnected && !same(seen.path, path)) seen = null;
        if (changed && held) {
            if (!watching()) { held.early = false; if (held.opens) held.opens = false; }
            else if (!same(held.path, path)) release();
            // Its own page was opened by another way.
            else if (!held.opens && !held.early) setTimeout(mine => { if (held === mine && !mine.opens && watching()) release(); }, 10000, held);
        }
        remember();
    }
    window.addEventListener('popstate', () => { remember(); }, true);
    window.addEventListener('click', () => remember(), true);

    /** From the page of a stream to the last page that is none. */
    async function goAway(back) {
        if (held?.early && performance.now() - held.since < 1500) return;
        if (!held && moves()) {
            const { on, done } = drag || {};
            leave(!!(on && done));
            if (held) { const mine = held; await begun(mine.way); if (held !== mine || !watching()) return; }
        }
        const entries = (() => { try { return [...navigation.entries()]; } catch (_) { return []; } })(), now = (() => { try { return navigation.currentEntry.index; } catch (_) { return -1; } })();
        for (let i = now - 1; i >= 0; i--) {
            const { pathname, origin } = new URL(entries[i].url || 'about:blank');
            if (origin !== location.origin || watching(pathname)) continue;
            // Loading a page again would end the stream.
            if (entries[i].sameDocument || back) history.go(i - now); else goTo(pathname + new URL(entries[i].url).search);
            return;
        }
        if (back) history.back(); else goTo('/');
    }
    /** Android's back gesture, on the page of a stream. */
    page.back = () => {
        remember();
        let before = null;
        try { before = new URL(navigation.entries()[navigation.currentEntry.index - 1].url).pathname; } catch (_) { /* One page back. */ }
        // A menu is a step of its own.
        if (!watching() || document.fullscreenElement || !before || same(before, location.pathname) || document.querySelector('[role="dialog"]')) history.back();
        else goAway(true);
    };

    // A finger pulls the video down.
    const NOT_HERE = 'input, textarea, select, [role="slider"], [class*="seekbar"], .onlylive-ghost, #onlylive-mini, [role="dialog"], [role="menu"]';
    let drag = null, waiting = null;
    function letGo(target) {
        try { target.dispatchEvent(new TouchEvent('touchcancel', { bubbles: true, cancelable: true })); } catch (_) { /* It ends with the next touch. */ }
    }
    /** What holds the player and nothing more, and what is beside it. */
    function partsOf(video) {
        let around = video;
        while (around.parentElement && around.parentElement !== document.body && around.parentElement.offsetHeight < video.offsetHeight * 1.3) around = around.parentElement;
        return { around, beside: [...around.parentElement?.children || []].filter(part => part !== around) };
    }
    function dropDrag() {
        clearTimeout(waiting);
        waiting = null;
        if (drag?.on) {
            cancelAnimationFrame(drag.drawn);
            for (const name of ['transform', 'transform-origin', 'transition', 'z-index', 'will-change']) drag.around.style.removeProperty(name);
            for (const part of drag.beside) for (const name of ['opacity', 'transition', 'will-change']) part.style.removeProperty(name);
        }
        drag = null;
    }
    /** All that does not change while the finger moves. */
    function prepare() {
        const { around, beside, start } = drag;
        drag.end = choices.mini !== false ? corner(16 / 9) : { left: innerWidth * .1, top: innerHeight * .5, width: innerWidth * .8, height: innerWidth * .45 };
        around.style.zIndex = '5';
        around.style.transformOrigin = `${start.originX}px ${start.originY}px`;
        around.style.willChange = 'transform';
        for (const other of beside) other.style.willChange = 'opacity';
    }
    /** A finger can say more often where it is than the screen shows it. */
    function show(down) {
        drag.down = down;
        drag.part = Math.min(1, Math.max(0, down) / (innerHeight * .6));
        drag.drawn ||= requestAnimationFrame(draw);
    }
    function draw() {
        if (!drag?.on) return;
        const { start, end, around, beside, part } = drag;
        cancelAnimationFrame(drag.drawn);
        drag.drawn = 0;
        const size = 1 + (end.width / start.width - 1) * part;
        around.style.transform = `translate(${(end.left - start.left) * part}px, ${(end.top - start.top) * part}px) scale(${size})`;
        for (const other of beside) other.style.opacity = String(1 - part * .85);
    }
    window.addEventListener('touchstart', event => {
        if (drag?.on) { if (event.touches.length > 1) return; dropDrag(); }
        drag = null;
        const [finger] = event.touches, target = event.target;
        if (!event.isTrusted || event.touches.length !== 1 || !watching() || document.fullscreenElement || page.small || page.swiping?.() || !(target instanceof Element) || target.closest(NOT_HERE)) return;
        const video = pageVideo(), box = boxOf(video);
        // A video that fills the screen has other swipes.
        if (!box || box.height > innerHeight * .7 || finger.clientY < box.top || finger.clientY > box.bottom || finger.clientX < box.left || finger.clientX > box.right) return;
        const parts = partsOf(video), at = parts.around.getBoundingClientRect();
        if (!parts.around.contains(target)) return;
        drag = { ...parts, id: finger.identifier, x: finger.clientX, y: finger.clientY, on: false, part: 0, target, path: [[event.timeStamp, finger.clientY]],
            start: { ...plain(box), originX: box.left - at.left, originY: box.top - at.top } };
    }, { capture: true, passive: true });
    document.addEventListener('fullscreenchange', dropDrag);
    window.addEventListener('touchmove', event => {
        if (!drag || drag.done || !event.isTrusted) return;
        const finger = [...event.touches].find(({ identifier }) => identifier === drag.id);
        if (!finger || event.touches.length > 1 && !drag.on) { dropDrag(); return; }
        const right = finger.clientX - drag.x, down = finger.clientY - drag.y;
        if (!drag.on) {
            if (down <= 0 || down < Math.abs(right)) { if (Math.hypot(right, down) > 10) drag = null; return; }
            event.preventDefault();
            if (down < 12) return;
            remember();
            drag.on = true;
            prepare();
            letGo(drag.target);
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        drag.path = noted(drag.path, event.timeStamp, finger.clientY);
        show(down - 12);
    }, { capture: true, passive: false });
    for (const type of ['touchend', 'touchcancel']) window.addEventListener(type, event => {
        if (!drag || drag.done || !event.isTrusted) return;
        if (!drag.on) { drag = null; return; }
        event.preventDefault();
        event.stopImmediatePropagation();
        const speed = speedOf(drag.path, event.timeStamp);
        draw();
        drag.done = true;
        if (type === 'touchend' && watching() && (drag.part > .25 && speed > -.2 || speed > .5)) {
            waiting = setTimeout(dropDrag, 3000);
            goAway(false);
            return;
        }
        drag.around.style.transition = 'transform .2s ease-out';
        drag.around.style.transform = 'translate(0px, 0px) scale(1)';
        for (const part of drag.beside) { part.style.transition = 'opacity .2s ease-out'; part.style.opacity = '1'; }
        waiting = setTimeout(dropDrag, 220);
    }, { capture: true, passive: false });

    // At once: a video that is taken from the page and does not come back in the same moment stops.
    let pending = false;
    new MutationObserver(() => {
        if (seen && !seen.video.isConnected || path !== location.pathname) moved();
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => { pending = false; moved(); settleLater(); });
    }).observe(document, { childList: true, subtree: true });
    for (const type of ['resize', 'transitionend']) window.addEventListener(type, () => requestAnimationFrame(settle));
    page.changes.add(() => {
        if (held && !held.falls && !held.opens && choices.mini === false) close();
        label();
        settle();
    });
})();
