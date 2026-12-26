(() => {
    const page = globalThis.onlylivePage;
    const isSettings = () => /^\/settings(?:\/|$)/.test(location.pathname);
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'onlylive-settings-button';
    button.textContent = 'OnlyLive settings';

    function send(action) {
        browser.runtime.sendNativeMessage('onlylive_controls', action)
            .catch(error => console.warn('OnlyLive could not open this control', error));
    }

    button.addEventListener('click', event => {
        if (!event.isTrusted || !isSettings()) return;
        event.preventDefault();
        event.stopPropagation();
        send('open-settings');
    });

    function syncSettings() {
        const panel = isSettings() && (document.querySelector(
            '[data-a-target="settings-page"], main, [role="main"]') || document.querySelector('#root'));
        if (!panel) button.remove();
        else if (button.parentElement !== panel) panel.prepend(button);
    }

    let pending = false;
    function scheduleSettings() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => { pending = false; syncSettings(); });
    }

    new MutationObserver(scheduleSettings).observe(document.documentElement, {
        subtree: true, childList: true
    });
    window.addEventListener('popstate', scheduleSettings);
    syncSettings();

    const logo = '[data-a-target="home-link"], [data-a-target="twitch-logo"], '
        + '[aria-label="Go to the Twitch home page"], header a[href="/"], nav a[href="/"]';
    const blocked = 'input,textarea,select,video,[contenteditable="true"],[role="dialog"],[aria-modal="true"]';
    let pull = null;
    let lastRefresh = -Infinity;

    function refresh(action) {
        const now = performance.now();
        if (document.fullscreenElement || now - lastRefresh < 1200) return;
        lastRefresh = now;
        window.scrollTo(0, 0);
        send(action);
    }

    window.addEventListener('click', event => {
        if (!event.isTrusted || document.fullscreenElement || !event.target.closest?.(logo)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        refresh('refresh-home');
    }, true);

    // A long press on the logo is a way to the settings that does not need an account.
    window.addEventListener('contextmenu', event => {
        if (!event.isTrusted || document.fullscreenElement || !event.target.closest?.(logo)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        send('open-settings');
    }, true);

    function atTop(target) {
        if (window.scrollY > 1 || (document.scrollingElement?.scrollTop ?? 0) > 1) return false;
        for (let node = target; node instanceof Element; node = node.parentElement) {
            if (node.scrollTop > 1) return false;
        }
        return true;
    }

    window.addEventListener('touchstart', event => {
        pull = null;
        if (!event.isTrusted || event.touches.length !== 1 || document.fullscreenElement
                || event.target.closest?.(blocked) || page?.swiping?.() || !atTop(event.target)) return;
        const touch = event.touches[0];
        pull = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
    }, { capture: true, passive: true });

    window.addEventListener('touchmove', event => {
        if (!pull) return;
        const touch = event.touches[0];
        if (!touch || event.touches.length !== 1 || touch.identifier !== pull.id) {
            pull = null;
            return;
        }
        const dy = touch.clientY - pull.y;
        const dx = Math.abs(touch.clientX - pull.x);
        if (dy < -12 || (dx > 16 && dx > dy)) {
            pull = null;
        } else if (dy > 12 && dy > dx && event.cancelable) {
            event.preventDefault();
        }
    }, { capture: true, passive: false });

    window.addEventListener('touchend', event => {
        if (!pull) return;
        const start = pull;
        pull = null;
        const touch = Array.from(event.changedTouches).find(point => point.identifier === start.id);
        if (!event.isTrusted || !touch || event.touches.length || !atTop(event.target)) return;
        const dy = touch.clientY - start.y;
        const dx = Math.abs(touch.clientX - start.x);
        if (dy >= 72 && dx < dy * 0.65) refresh('refresh-page');
    }, { capture: true, passive: true });

    window.addEventListener('touchcancel', () => { pull = null; }, true);
})();
