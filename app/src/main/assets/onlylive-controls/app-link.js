// What the app says to the page: colors, choices, the sleep timer's volume, picture-in-picture and the update dot.
(() => {
    'use strict';
    let port = null, retry = null, waits = 0;

    // Twitch asks once a visit to open its own app, unless it was told no already.
    try { sessionStorage.setItem('twilight.mweb-upsell-dismissed', 'true'); } catch (_) { /* Then it asks. */ }

    // The player can leave the page while it plays, so remember what was played.
    const played = [], ownVolumes = new WeakMap();
    let level = 1;
    function fade() {
        for (const media of new Set([...played, ...document.querySelectorAll('audio, video')])) {
            if (level < 1) {
                if (!ownVolumes.has(media)) ownVolumes.set(media, media.volume);
                media.volume = ownVolumes.get(media) * level;
            } else if (ownVolumes.has(media)) {
                media.volume = ownVolumes.get(media);
                ownVolumes.delete(media);
            }
        }
    }
    window.addEventListener('play', event => {
        const media = event.target;
        if (!(media instanceof HTMLMediaElement)) return;
        if (!played.includes(media)) played.unshift(media);
        played.length = Math.min(played.length, 4);
        if (level < 1) fade();
    }, true);

    const page = globalThis.onlylivePage = { desktop: location.hostname === 'www.twitch.tv', choices: { swipe: false, mini: true, miniLeft: false, audio: false, moves: true }, mini: null, back: null, keepChoices: () => save(CHOICES, JSON.stringify(page.choices)), changes: new Set(), small: false, restUntil: 0, pip: null, connected: null, swiping: null, start: 0, away: false, texts: {} };
    /** A text of OnlyLive in the language of the app. */
    page.say = english => page.texts[english] || english;
    page.tell = message => {
        if (!port) return false;
        try { port.postMessage(message); return true; } catch (_) { return false; }
    };

    // Twitch would lay out its page and its player again for the small window, and stop the video on the way.
    const tiny = () => page.small || innerWidth < 300 && innerHeight < 300 && played.some(media => !media.paused);
    function unseen(event) {
        if ((event.target === window || event.target === window.visualViewport) && tiny()) event.stopImmediatePropagation();
    }
    for (const type of ['resize', 'orientationchange']) window.addEventListener(type, unseen, true);
    window.visualViewport?.addEventListener('resize', unseen, true);
    function showSmall(small) {
        const before = page.small;
        page.small = small;
        page.pip?.(small);
        // What it missed meanwhile.
        if (before && !small) setTimeout(() => { if (!page.small) window.dispatchEvent(new Event('resize')); }, 300);
    }

    const THEME = 'onlylive-theme', LIMIT = 'onlylive-quality-limit', CHOICES = 'onlylive-choices', TEXTS = 'onlylive-texts';
    const saved = name => { try { return localStorage.getItem(name); } catch (_) { return null; } };
    function save(name, value) { try { localStorage.setItem(name, value); } catch (_) { /* The app says it again on the next page. */ } }

    // Twitch names its colors, and page.css gives those names the chosen ones.
    let theme = { black: false, accent: '', button: '' };
    const color = value => /^#[0-9a-f]{6}$/i.test(value || '') ? value : '';
    function showTheme(next) {
        theme = { black: next?.black === true, accent: color(next?.accent), button: color(next?.button) };
        const root = document.documentElement;
        if (!root) {
            new MutationObserver((_, watch) => { if (document.documentElement) { watch.disconnect(); showTheme(theme); } }).observe(document, { childList: true });
            return;
        }
        root.toggleAttribute('data-onlylive-black', theme.black);
        root.toggleAttribute('data-onlylive-accent', !!theme.accent);
        for (const [name, value] of [['--ol-accent', theme.accent], ['--ol-button', theme.button || theme.accent]]) {
            if (value) root.style.setProperty(name, value);
            else root.style.removeProperty(name);
        }
    }

    /** NoAds for Twitch reads it where it handles the list of qualities. */
    function limitQuality(lines) {
        const limit = String(Number.isInteger(lines) && lines > 0 ? lines : 0);
        if ((saved(LIMIT) || '0') === limit) return;
        save(LIMIT, limit);
        window.dispatchEvent(new Event(LIMIT));
    }

    function heard(message) {
        waits = 0;
        const root = document.documentElement;
        if (message?.type === 'theme') { showTheme(message); save(THEME, JSON.stringify(theme)); return; }
        else if (message?.type === 'choices') {
            const { choices } = page;
            choices.swipe = message.swipe === true;
            choices.mini = message.mini !== false;
            choices.miniLeft = message.miniLeft === true;
            choices.audio = message.audio === true;
            choices.moves = message.moves !== false;
            page.keepChoices();
            limitQuality(message.limit);
            page.start = Number.isInteger(message.start) && message.start > 0 ? message.start : 0;
        }
        else if (message?.type === 'away') page.away = message.enabled === true;
        else if (message?.type === 'texts') {
            page.texts = message.texts && typeof message.texts === 'object' ? message.texts : {};
            save(TEXTS, JSON.stringify(page.texts));
        }
        // Without an answer the app goes one page back by itself.
        else if (message?.type === 'back') { if (page.back) { page.tell({ back: true }); page.back(); } return; }
        else if (message?.type === 'volume' && Number.isFinite(message.level)) { level = Math.min(1, Math.max(0, message.level)); fade(); return; }
        else if (message?.type === 'pip') { showSmall(message.enabled === true); return; }
        // The app is about to pause the video, and means it.
        else if (message?.type === 'rest') { page.restUntil = Date.now() + 2000; return; }
        else if (message?.type === 'update') root?.toggleAttribute('data-onlylive-update', message.available === true);
        for (const change of page.changes) change();
    }
    /** The app's own language, unless another one is chosen there, is the one of Twitch. */
    function tellLanguage() {
        const { lang } = document.documentElement || {};
        if (lang) page.tell({ language: lang });
    }
    document.addEventListener('DOMContentLoaded', tellLanguage);
    function connect() {
        clearTimeout(retry);
        retry = null;
        if (port) return;
        try {
            const opened = port = browser.runtime.connectNative('onlylive_phone');
            opened.onMessage.addListener(heard);
            opened.onDisconnect.addListener(() => {
                if (port !== opened) return;
                port = null;
                // At a start the app may not listen yet.
                if (waits < 6) retry = setTimeout(connect, 500 * 2 ** waits++);
            });
            page.connected?.();
            tellLanguage();
        } catch (_) {
            port = null;
            if (waits < 6) retry = setTimeout(connect, 500 * 2 ** waits++);
        }
    }
    // A page that comes back from the browser's memory has lost its connection.
    window.addEventListener('pagehide', () => { const old = port; port = null; clearTimeout(retry); try { old?.disconnect(); } catch (_) { /* Already closed. */ } });
    window.addEventListener('pageshow', () => { waits = 0; connect(); });
    // Before the first picture; the app's answer comes later.
    try { const { mini, miniLeft, audio, moves } = JSON.parse(saved(CHOICES)); Object.assign(page.choices, { mini: mini !== false, miniLeft: miniLeft === true, audio: audio === true, moves: moves !== false }); } catch (_) { /* The app sends them. */ }
    try { page.texts = JSON.parse(saved(TEXTS)) || {}; } catch (_) { /* The app sends them. */ }
    try { showTheme(JSON.parse(saved(THEME))); } catch (_) { /* The app sends it. */ }
    connect();
})();
