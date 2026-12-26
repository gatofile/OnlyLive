// What OnlyLive adds to Twitch's player: the video alone in picture-in-picture, and swipes for brightness and volume.
(() => {
    'use strict';
    const page = globalThis.onlylivePage;
    if (!page) return;
    // Pages with silent previews. Everywhere else the video is what the page is about.
    const LISTS = /^\/(?:$|(?:home|directory|search|settings|activity|following|inventory|wallet|subscriptions|login|signup)(?:\/|$))/;

    // The video that picture-in-picture would show. Silent previews in a list are not worth a window.
    let told = null, alone = false, shown = null;
    const size = video => { const { width, height } = video.getBoundingClientRect(); return width * height; };
    function playingVideo() {
        const watching = !LISTS.test(location.pathname);
        return [...document.querySelectorAll('video')]
            .filter(video => !video.paused && !video.ended && video.videoWidth > 0 && (watching || video === page.mini?.video || !video.muted && video.volume > 0))
            .sort((a, b) => size(b) - size(a))[0] || null;
    }
    function tellVideo() {
        // Sound alone has nothing to show in a small window.
        const video = !alone && page.choices.audio && document.querySelector('video[data-onlylive-silent-picture]') ? null : playingVideo();
        if (alone && !video) return;
        let state = null;
        if (alone) state = { width: video.videoWidth, height: video.videoHeight }; // Its place in the small window says nothing.
        else if (video) {
            const box = video.getBoundingClientRect(), scale = devicePixelRatio;
            state = { width: video.videoWidth, height: video.videoHeight };
            for (const side of ['left', 'top', 'right', 'bottom']) state[side] = Math.round(box[side] * scale);
        }
        const now = JSON.stringify(state);
        if (now !== told && page.tell({ video: state })) told = now;
    }
    function markVideo() {
        const video = alone ? playingVideo() || shown : null;
        for (const part of document.querySelectorAll('[data-onlylive-pip-part]')) part.removeAttribute('data-onlylive-pip-part');
        if (alone && video) {
            video.setAttribute('data-onlylive-pip-part', 'video');
            for (let part = video.parentElement; part && part !== document.documentElement; part = part.parentElement) part.setAttribute('data-onlylive-pip-part', 'around');
        }
        shown = video;
    }

    // The video must go on in the small window. Twitch, or the browser, may stop it while the window changes.
    let paused = { video: null, at: 0 }, touched = 0, opened = 0, tries = 0, watching = null, last = null, still = 0, moving = 0;
    window.addEventListener('pause', event => {
        if (!(event.target instanceof HTMLVideoElement)) return;
        paused = { video: event.target, at: Date.now() };
        if (!alone) return;
        if (!shown?.isConnected && event.target.videoWidth > 0) shown = event.target;
        setTimeout(goOn, 250);
    }, true);
    window.addEventListener('pointerdown', () => { touched = Date.now(); }, true);
    /** Asked for in the app, or with a finger on the page: which the small window does not have. */
    const meant = () => Date.now() < page.restUntil || paused.at < opened && paused.at >= touched && paused.at - touched < 600;
    function goOn() {
        const video = shown;
        if (!alone || !video?.isConnected || !video.paused || video.ended || meant() || tries >= 5 || Date.now() - opened > 6000) return;
        tries++;
        video.play().then(() => page.tell({ smallVideo: 'resumed' }), () => setTimeout(goOn, 500));
    }
    /** Playing is not enough: the picture has to move as well. */
    function checkPicture() {
        const video = shown;
        if (!alone || !video) return;
        const now = { video, time: video.currentTime, frames: video.getVideoPlaybackQuality?.().totalVideoFrames ?? video.currentTime };
        if (!video.paused && !video.ended && video.readyState > 2 && last?.video === video) {
            if (now.time !== last.time && now.frames !== last.frames) { still = 0; if (++moving === 3) page.tell({ smallVideo: 'moving' }); }
            else if (++still % 3 === 2 && still < 12) page.tell({ smallVideo: 'stuck' });
        }
        last = now;
    }
    function guard() {
        clearInterval(watching);
        watching = null;
        if (!alone) return;
        opened = Date.now();
        tries = still = moving = 0;
        last = null;
        watching = setInterval(checkPicture, 1000);
        goOn();
    }
    page.pip = on => {
        const changes = on !== alone;
        alone = on;
        // It may have stopped just before the window got small.
        if (on && changes && !playingVideo() && paused.video?.isConnected && paused.video.videoWidth > 0 && Date.now() - paused.at < 3000) shown = paused.video;
        markVideo();
        if (changes) guard();
        document.documentElement.toggleAttribute('data-onlylive-pip', on && !!shown);
        if (!on) { told = null; requestAnimationFrame(tellVideo); }
    };
    page.connected = () => { told = null; tellVideo(); };
    let soon = null;
    const videoChanged = () => { soon ??= setTimeout(() => { soon = null; if (alone) page.pip(true); tellVideo(); }, 100); };
    for (const type of ['play', 'playing', 'pause', 'ended', 'emptied', 'loadedmetadata', 'volumechange', 'resize']) window.addEventListener(type, videoChanged, true);
    for (const type of ['fullscreenchange', 'scrollend']) document.addEventListener(type, videoChanged, true);


    // Where a finger may swipe: a video that is fullscreen, or fills most of a wide screen. The app looks at the sides.
    const MENUS = 'a, input, textarea, select, [role="dialog"], [role="menu"], [role="slider"], [aria-modal="true"], [class*="seekbar"]';
    const LARGE = .7;
    const largeVideo = () => [...document.querySelectorAll('video')].map(video => ({ video, box: video.getBoundingClientRect() }))
        .find(({ box }) => box.width >= innerWidth * LARGE && box.height >= innerHeight * LARGE || document.fullscreenElement && box.width >= innerWidth * LARGE);
    function onVideo({ target, touches: [finger] }, { video, box }) {
        if (!(target instanceof Element)) return false;
        // Menus and lists above the video keep their touches. What the video itself lies in, such as Twitch's scrolling page, is not above it.
        for (let part = target; part && !part.contains(video); part = part.parentElement)
            if (part.matches(MENUS) || part.scrollHeight > part.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(part).overflowY)) return false;
        return finger.clientX >= box.left && finger.clientX <= box.right && finger.clientY >= box.top && finger.clientY <= box.bottom;
    }
    let swiped = false, side = null;
    page.swiping = () => !!side;
    window.addEventListener('touchstart', event => {
        side = null;
        if (!page.choices.swipe || !event.isTrusted) return;
        const large = largeVideo();
        if (!large) return;
        const [finger] = event.touches, swipe = event.touches.length === 1 && onVideo(event, large), at = finger.clientX / innerWidth;
        if (swipe && (at >= .1 && at < .35 || at > .65 && at <= .9)) side = { x: finger.clientX, y: finger.clientY };
        swiped = true;
        page.tell({ swipe });
    }, { capture: true, passive: true });
    // Until the app takes the finger, the page stays where it is.
    window.addEventListener('touchmove', event => {
        if (!side) return;
        const [finger] = event.touches, x = Math.abs(finger.clientX - side.x), y = Math.abs(finger.clientY - side.y);
        if (event.touches.length > 1 || x > 16 && x > y) side = null;
        else if (y > x && event.cancelable) event.preventDefault();
    }, { capture: true, passive: false });
    // After the video the phone has its own brightness again.
    function endSwipes() {
        if (!swiped || largeVideo()) return;
        swiped = false;
        page.tell({ swipesOver: true });
    }
    const later = () => setTimeout(endSwipes, 300);
    window.addEventListener('resize', later);
    document.addEventListener('fullscreenchange', later);

    // Twitch opens its pages without loading them, and may take the video away without an event.
    let path = location.pathname, hadVideo = false, pending = false;
    function sync() {
        const video = !!document.querySelector('video');
        if (path === location.pathname && video === hadVideo && (video || !told || told === 'null')) return;
        path = location.pathname;
        hadVideo = video;
        videoChanged();
        later();
    }
    new MutationObserver(() => {
        if (pending) return;
        pending = true;
        setTimeout(() => { pending = false; sync(); }, 250);
    }).observe(document, { subtree: true, childList: true });
    page.changes.add(videoChanged);
    if (page.small) page.pip(true);
    page.connected();
})();
