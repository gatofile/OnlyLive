// Twitch's own player, for the mini player and audio only. This runs among the page's scripts, where the player's
// functions are; mini.js and video.js ask for them with events on the video.
(() => {
    'use strict';
    const HELD = 'data-onlylive-held', KNOWN = 'data-onlylive-player', AUDIO = 'data-onlylive-audio', ASK = 'onlylive-ask';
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
        const mine = { player, real, later, sparing: false };
        known.set(video, mine);
        video.setAttribute(KNOWN, '');
        return mine;
    }

    /** Audio only: the smallest picture there is, which is not shown. The advertisement blocker needs one with a picture. */
    function spare(mine, on) {
        const { player } = mine;
        if (on) {
            const smallest = [...player.getQualities()].filter(({ height }) => height > 0).sort((a, b) => a.height - b.height || a.bitrate - b.bitrate)[0];
            if (!smallest || player.getQuality()?.group === smallest.group && !player.isAutoQualityMode()) return;
            mine.sparing ||= { auto: player.isAutoQualityMode(), group: player.getQuality()?.group };
            player.setQuality(smallest);
        } else if (mine.sparing) {
            const { auto, group } = mine.sparing, before = !auto && player.getQualities().find(quality => quality.group === group);
            mine.sparing = null;
            if (before) player.setQuality(before); else player.setAutoQualityMode(true);
        }
    }

    window.addEventListener(ASK, event => {
        const video = event.target, mine = video instanceof HTMLVideoElement && known.get(video);
        if (!mine) return;
        const { player, real, later } = mine;
        try {
            switch (event.detail) {
                case 'play': player.play(); break;
                case 'pause': real.pause.call(player); break;
                case 'spare': spare(mine, true); break;
                case 'spare-no-more': spare(mine, false); break;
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
        if (mine && type === 'playing' && document.documentElement.hasAttribute(AUDIO)) try { spare(mine, true); } catch (_) { /* It plays as it is. */ }
    }, true);

    /** To another page of Twitch without loading it, like its own links. */
    document.addEventListener('onlylive-go', ({ detail }) => {
        if (typeof detail !== 'string' || !/^\/(?!\/)/.test(detail)) return;
        history.pushState({ usr: null, key: Math.random().toString(36).slice(2, 10), idx: (history.state?.idx ?? 0) + 1 }, '', detail);
        window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    });
})();
