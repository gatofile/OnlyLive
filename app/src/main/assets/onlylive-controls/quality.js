// The quality a stream starts in, and a smaller one while nobody looks. player.js asks Twitch's player for both; it reads
// here what is wanted.
(() => {
    'use strict';
    const page = globalThis.onlylivePage;
    if (!page) return;
    const START = 'data-onlylive-start', AWAY = 'data-onlylive-away', AUDIO = 'data-onlylive-audio', KNOWN = 'data-onlylive-player';
    let last = '';
    function choose() {
        const root = document.documentElement;
        if (!root) return;
        if (page.start > 0) root.setAttribute(START, page.start); else root.removeAttribute(START);
        root.toggleAttribute(AWAY, page.away);
        const now = root.hasAttribute(AUDIO) + ' ' + page.away;
        if (now === last) return;
        last = now;
        for (const video of document.querySelectorAll(`video[${KNOWN}]`)) video.dispatchEvent(new CustomEvent('onlylive-ask', { detail: 'fit' }));
    }
    page.changes.add(choose);
    choose();
})();
