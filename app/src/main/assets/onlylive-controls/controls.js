(() => {
    const page = globalThis.onlylivePage;
    const isSettings = () => /^\/settings(?:\/|$)/.test(location.pathname);
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'onlylive-settings-button';
    const say = english => page?.say(english) || english;
    button.textContent = say('OnlyLive settings');
    page?.changes.add(() => { button.textContent = say('OnlyLive settings'); });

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

    // The menu behind the gear of Twitch's profile page: OnlyLive's settings take the place of "Open in App".
    const GEAR = ['M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z', 'M10.9 1h2.2v.228a3.362 3.362 0 0 0 5.739 2.378L19 3.444l1.556 1.555-.161.162a3.362 3.362 0 0 0 2.377 5.739H23v2.2h-.228a3.362 3.362 0 0 0-2.377 5.74l.161.16L19 20.557l-.16-.161a3.362 3.362 0 0 0-5.74 2.377V23h-2.2v-.228a3.362 3.362 0 0 0-5.74-2.377l-.16.16L3.444 19l.161-.16a3.362 3.362 0 0 0-2.377-5.74H1v-2.2h.228a3.362 3.362 0 0 0 2.377-5.739L3.445 5 5 3.444l.161.161A3.362 3.362 0 0 0 10.9 1.228V1ZM4.929 12 7 17l5 2.07L17 17l2.071-5L17 7l-5-2.071-5 2.07-2.071 5Z'];
    function syncMenu() {
        const find = part => document.querySelector(`[role="dialog"] ${part}`)?.parentElement;
        const plain = find('a[href="/subscriptions"]');
        const place = find('a[href*="user_menu_open_in_app"]') || plain;
        if (!place || place.parentElement.querySelector('#onlylive-menu-button')) return;
        // A copy of a row of Twitch's looks like one, whatever its styles are called today.
        const row = (plain || place).cloneNode(true);
        const entry = document.createElement('button');
        entry.type = 'button';
        entry.id = 'onlylive-menu-button';
        entry.append(...row.firstElementChild.childNodes);
        row.replaceChildren(entry);
        const words = document.createTreeWalker(entry, NodeFilter.SHOW_TEXT).nextNode();
        if (words) words.data = say('OnlyLive settings');
        else entry.append(say('OnlyLive settings'));
        words?.parentElement.classList.add('onlylive-menu-label');
        entry.querySelector('svg')?.replaceChildren(...GEAR.map(line => {
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', line);
            path.setAttribute('fill-rule', 'evenodd');
            return path;
        }));
        entry.addEventListener('click', event => {
            if (!event.isTrusted) return;
            event.preventDefault();
            event.stopPropagation();
            // The handle on top closes the menu, so that it is gone on the way back.
            const close = entry.closest('[role="dialog"]')?.querySelector('button');
            if (close !== entry) close?.click();
            send('open-settings');
        });
        place.before(row);
    }

    // Twitch's site for computers: a gear at the top, beside the picture of the account. It is the way back to the mobile site,
    // so it is somewhere else when Twitch has no such place.
    let gear = null, looked = 0;
    function syncDesktop() {
        if (!page?.desktop || document.fullscreenElement) return;
        const now = performance.now();
        looked ||= now;
        let place = document.querySelector('[data-a-target="user-menu-toggle"]');
        while (place?.parentElement && place.parentElement.children.length === 1) place = place.parentElement;
        if (!place && now - looked < 5000) { setTimeout(syncDesktop, 1000); return; }
        if (!gear) {
            gear = document.createElement('button');
            gear.type = 'button';
            gear.id = 'onlylive-desktop-button';
            const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            icon.setAttribute('viewBox', '0 0 24 24');
            icon.setAttribute('aria-hidden', 'true');
            icon.append(...GEAR.map(line => {
                const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                path.setAttribute('d', line);
                path.setAttribute('fill-rule', 'evenodd');
                return path;
            }));
            gear.append(icon);
            gear.addEventListener('click', event => {
                if (!event.isTrusted) return;
                event.preventDefault();
                event.stopPropagation();
                send('open-settings');
            });
        }
        gear.setAttribute('aria-label', say('OnlyLive settings'));
        gear.toggleAttribute('data-alone', !place);
        if (place ? place.previousElementSibling !== gear : gear.parentElement !== document.body) { if (place) place.before(gear); else document.body.append(gear); }
    }

    let pending = false;
    function scheduleSettings() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => { pending = false; syncSettings(); syncMenu(); syncDesktop(); });
    }

    new MutationObserver(scheduleSettings).observe(document.documentElement, {
        subtree: true, childList: true
    });
    window.addEventListener('popstate', scheduleSettings);
    syncSettings();
    syncMenu();
    syncDesktop();

    const logo = '[data-a-target="home-link"], [data-a-target="twitch-logo"], '
        + '[aria-label="Go to the Twitch home page"], header a[href="/"], nav a[href="/"]';
    const blocked = 'input,textarea,select,video,[contenteditable="true"],#onlylive-mini,[role="dialog"],[aria-modal="true"]';
    let pull = null;
    let lastRefresh = -Infinity;

    // The circle that comes down with the finger, and turns until the page is there again.
    let circle = null, turned = null;
    function showPull(distance, turning = false) {
        clearTimeout(turned);
        const far = turning ? 1 : Math.min(1, Math.max(0, distance) / 72);
        if (!far) { circle?.remove(); return; }
        if (!circle) {
            circle = document.createElement('div');
            circle.id = 'onlylive-pull';
            circle.setAttribute('aria-hidden', 'true');
            circle.append(document.createElement('i'));
        }
        circle.style.setProperty('--pull', far);
        circle.toggleAttribute('data-ready', far === 1);
        circle.toggleAttribute('data-turning', turning);
        if (!circle.isConnected) document.body.append(circle);
        if (turning) turned = setTimeout(showPull, 6000, 0);
    }
    document.addEventListener('onlylive-refreshed', () => { if (circle?.hasAttribute('data-turning')) { clearTimeout(turned); turned = setTimeout(showPull, 300, 0); } });

    function refresh(action) {
        const now = performance.now();
        if (document.fullscreenElement || now - lastRefresh < 1200) return;
        lastRefresh = now;
        window.scrollTo(0, 0);
        showPull(0, true);
        if (!page?.mini) { send(action); return; }
        // Loading a page would end the stream in the corner.
        if (action === 'refresh-home' && location.pathname !== '/') document.dispatchEvent(new CustomEvent('onlylive-go', { detail: '/' }));
        document.dispatchEvent(new Event('onlylive-refresh'));
    }

    window.addEventListener('click', event => {
        if (!event.isTrusted || document.fullscreenElement || !event.target.closest?.(logo)) return;
        // There it is a link like any other, except on the page it leads to.
        if (page?.desktop && location.pathname !== '/') return;
        event.preventDefault();
        event.stopImmediatePropagation();
        refresh('refresh-home');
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
        // A finger moves the enlarged page of the site for computers.
        if (page?.desktop || !event.isTrusted || event.touches.length !== 1 || document.fullscreenElement
                || event.target.closest?.(blocked) || page?.swiping?.() || !atTop(event.target)) return;
        const touch = event.touches[0];
        pull = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
    }, { capture: true, passive: true });

    window.addEventListener('touchmove', event => {
        if (!pull) return;
        const touch = event.touches[0];
        if (!touch || event.touches.length !== 1 || touch.identifier !== pull.id) {
            pull = null;
            showPull(0);
            return;
        }
        const dy = touch.clientY - pull.y;
        const dx = Math.abs(touch.clientX - pull.x);
        if (dy < -12 || (dx > 16 && dx > dy)) {
            pull = null;
            showPull(0);
        } else if (dy > 12 && dy > dx && event.cancelable) {
            event.preventDefault();
            pull.begun = true;
        }
        if (pull?.begun) {
            // The page does not move below the circle.
            if (event.cancelable) event.preventDefault();
            showPull(dy - 12);
        }
    }, { capture: true, passive: false });

    window.addEventListener('touchend', event => {
        if (!pull) return;
        const start = pull;
        pull = null;
        if (start.begun) showPull(0);
        const touch = Array.from(event.changedTouches).find(point => point.identifier === start.id);
        if (!event.isTrusted || !touch || event.touches.length || !atTop(event.target)) return;
        const dy = touch.clientY - start.y;
        const dx = Math.abs(touch.clientX - start.x);
        if (dy >= 72 && dx < dy * 0.65) refresh('refresh-page');
    }, { capture: true, passive: true });

    window.addEventListener('touchcancel', () => { if (pull?.begun) showPull(0); pull = null; }, true);
})();
