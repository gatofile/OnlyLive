// Twitch's own player, for the mini player, audio only and the quality. This runs among the page's scripts, where the player's
// functions are; mini.js and quality.js ask for them with events on the video.
(() => {
    'use strict';
    const HELD = 'data-onlylive-held', KNOWN = 'data-onlylive-player', AUDIO = 'data-onlylive-audio', START = 'data-onlylive-start', AWAY = 'data-onlylive-away', MODEST = 360, ASK = 'onlylive-ask';
    const known = new WeakMap();

    /** React knows which player a video belongs to. */
    function playerOf(video) {
        for (let element = video.parentElement; element; element = element.parentElement) {
            const key = Object.keys(element).find(name => name.startsWith('__reactFiber') || name.startsWith('__reactInternalInstance'));
            if (!key) continue;
            let fiber = element[key];
            for (let i = 0; fiber && i < 200; i++, fiber = fiber.return) {
                const { memoizedProps: props } = fiber, player = props?.mediaPlayerInstance || props?.value?.mediaPlayerInstance;
                if (typeof player?.getHTMLVideoElement === 'function' && player.getHTMLVideoElement() === video) return player;
            }
            return null;
        }
        return null;
    }
    function meet(video) {
        if (known.has(video)) return known.get(video);
        const player = playerOf(video);
        if (!player) return null;
        const real = {}, later = new Map();
        // Twitch ends the player when its page is left. While the mini player has it, that waits.
        for (const name of ['delete', 'pause', 'setMuted']) {
            if (typeof player[name] !== 'function') return null;
            real[name] = player[name];
            player[name] = function (...given) {
                if (!video.hasAttribute(HELD)) return real[name].apply(player, given);
                later.set(name, () => real[name].apply(player, given));
            };
        }
        const mine = { player, real, later, before: null, started: null };
        known.set(video, mine);
        video.setAttribute(KNOWN, '');
        return mine;
    }

    /** The largest quality up to this height, or the smallest there is. One with a picture: the advertisement blocker needs it. */
    function upTo(player, height) {
        const all = [...player.getQualities()].filter(quality => quality.height > 0).sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);
        return all.find(quality => quality.height <= height) || all.at(-1);
    }
    /** What plays instead of the chosen quality: the smallest for audio only, and a modest one while nobody looks. */
    function fit(mine) {
        const { player } = mine, root = document.documentElement;
        let wanted = root.hasAttribute(AUDIO) ? upTo(player, 0) : root.hasAttribute(AWAY) ? upTo(player, MODEST) : null;
        if (!wanted) {
            if (!mine.before) return;
            const { auto, group } = mine.before, before = !auto && player.getQualities().find(quality => quality.group === group);
            mine.before = null;
            if (before) player.setQuality(before); else player.setAutoQualityMode(true);
            return;
        }
        const auto = player.isAutoQualityMode(), now = player.getQuality();
        const chosen = mine.before || { auto, group: now?.group, height: now?.height };
        // A quality that was chosen smaller than that stays.
        if (!chosen.auto && chosen.height <= wanted.height) wanted = player.getQualities().find(quality => quality.group === chosen.group) || wanted;
        if (!auto && now?.group === wanted.group) return;
        mine.before = chosen;
        player.setQuality(wanted);
    }
    /** Once for every stream, so that a quality chosen in the player stays. */
    function start(mine, video, tries = 0) {
        const height = Number(document.documentElement.getAttribute(START)), { player } = mine, path = location.pathname;
        if (video.hasAttribute(HELD) || mine.started === path && !tries) return;
        mine.started = path;
        if (!(height > 0)) return;
        const wanted = upTo(player, height);
        if (!wanted) { if (tries < 40) setTimeout(() => { if (mine.started === path && video.isConnected) attempt(() => start(mine, video, tries + 1)); }, 500); return; }
        if (mine.before) mine.before = { auto: false, group: wanted.group, height: wanted.height };
        else if (player.isAutoQualityMode() || player.getQuality()?.group !== wanted.group) player.setQuality(wanted);
    }
    function attempt(act) { try { act(); } catch (_) { /* It plays as it is. */ } }

    window.addEventListener(ASK, event => {
        const video = event.target, mine = video instanceof HTMLVideoElement && known.get(video);
        if (!mine) return;
        const { player, real, later } = mine;
        try {
            switch (event.detail) {
                case 'play': player.play(); break;
                case 'pause': real.pause.call(player); break;
                case 'fit': fit(mine); break;
                // What Twitch wanted meanwhile happens now.
                case 'release': {
                    const wanted = [...later.values()];
                    later.clear();
                    for (const act of wanted) act();
                    break;
                }
                default: if (/^seek \d+$/.test(event.detail)) player.seekTo(Number(event.detail.slice(5)));
            }
        } catch (error) { console.warn('OnlyLive could not ask the player', error); }
    }, true);
    for (const type of ['loadedmetadata', 'play', 'playing']) window.addEventListener(type, ({ target }) => {
        if (!(target instanceof HTMLVideoElement)) return;
        const mine = meet(target);
        // Twitch chooses a quality of its own when a stream starts.
        if (mine && type === 'playing') { attempt(() => start(mine, target)); attempt(() => fit(mine)); }
    }, true);

    /** To another page of Twitch without loading it, like its own links. */
    document.addEventListener('onlylive-go', ({ detail }) => {
        if (typeof detail !== 'string' || !/^\/(?!\/)/.test(detail)) return;
        history.pushState({ usr: null, key: Math.random().toString(36).slice(2, 10), idx: (history.state?.idx ?? 0) + 1 }, '', detail);
        window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    });

    /** Twitch asks again for what the page shows. Loading the page would end the stream in the corner. */
    function clientOf() {
        const root = document.querySelector('#root'), key = root && Object.keys(root).find(name => name.startsWith('__reactContainer'));
        const parts = key ? [root[key]] : [];
        for (let i = 0; i < 3000 && parts.length; i++) {
            const fiber = parts.pop(), client = fiber.memoizedProps?.client;
            if (typeof client?.reFetchObservableQueries === 'function') return client;
            if (fiber.sibling) parts.push(fiber.sibling);
            if (fiber.child) parts.push(fiber.child);
        }
        return null;
    }
    document.addEventListener('onlylive-refresh', () => {
        const done = () => document.dispatchEvent(new Event('onlylive-refreshed'));
        try { Promise.resolve(clientOf()?.reFetchObservableQueries()).then(done, done); } catch (_) { done(); }
    });
})();
