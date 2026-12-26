// Sound alone: the smallest picture there is, behind a cover. player.js asks Twitch's player for it.
(() => {
    'use strict';
    const page = globalThis.onlylivePage, motion = page?.motion;
    if (!motion) return;
    const AUDIO = 'data-onlylive-audio', SILENT = 'data-onlylive-silent-picture', KNOWN = 'data-onlylive-player';
    const ask = (video, what) => video.dispatchEvent(new CustomEvent('onlylive-ask', { detail: what }));
    let cover = null, on = false;
    function make() {
        const made = document.createElement('div'), words = document.createElement('span');
        made.id = 'onlylive-audio-cover';
        words.textContent = 'Audio only';
        made.append(document.createElement('i'), words);
        return made;
    }
    function sync() {
        const root = document.documentElement;
        if (!root) return;
        const mini = page.mini, found = mini?.video || motion.pageVideo(), video = page.choices.audio && found?.hasAttribute(KNOWN) ? found : null;
        root.toggleAttribute(AUDIO, page.choices.audio === true);
        for (const other of document.querySelectorAll(`video[${SILENT}]`)) if (other !== video) other.removeAttribute(SILENT);
        if (!video) { cover?.remove(); cover = null; return; }
        video.setAttribute(SILENT, '');
        cover ||= make();
        if (cover.previousElementSibling !== video) video.after(cover);
        const channel = /^\/(\w+)\/?$/.exec(mini?.path || location.pathname)?.[1]?.toLowerCase() || '';
        if (cover.dataset.channel !== channel) {
            cover.dataset.channel = channel;
            cover.firstChild.style.backgroundImage = channel ? `url("https://static-cdn.jtvnw.net/previews-ttv/live_user_${channel}-640x360.jpg")` : '';
        }
    }
    function choose() {
        const now = page.choices.audio === true;
        sync();
        if (on !== now) for (const video of document.querySelectorAll(`video[${KNOWN}]`)) ask(video, now ? 'spare' : 'spare-no-more');
        on = now;
    }
    // The same choice in the sheet behind the player's gear, below the qualities. Its look is that of the rows around it.
    const SHAPE = 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5.5A1.5 1.5 0 0 1 4 18.5ZM20 14h-3v6h1.5a1.5 1.5 0 0 0 1.5-1.5Z', ROW = 'onlylive-player-audio';
    const value = () => page.choices.audio ? 'On' : 'Off';
    function row() {
        const old = document.getElementById(ROW);
        if (old) { const words = old.querySelector('b'); if (words && words.textContent !== value()) words.textContent = value(); return; }
        const sheet = motion.watching() ? [...document.querySelectorAll('[role="dialog"]')].find(part => part.querySelector('input[name="player-settings-submenu-quality-option"]')) : null;
        const section = sheet?.querySelector('input[name="player-settings-submenu-quality-option"]').closest('[role="radiogroup"]')?.parentElement;
        const pattern = [...sheet?.querySelectorAll('button') || []].find(button => button.querySelector('svg') && /^\S/.test(button.textContent) && section?.parentElement.contains(button) && !section.contains(button));
        if (!section || !pattern) return;
        const made = document.createElement('div'), item = pattern.parentElement.cloneNode(true), button = item.querySelector('button');
        const [picture, label] = button.firstElementChild.children;
        const svg = picture?.querySelector('svg');
        if (!label || !svg) return;
        made.id = ROW;
        button.removeAttribute('aria-live');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.innerHTML = `<path d="${SHAPE}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
        label.textContent = 'Audio only';
        while (label.nextSibling) label.nextSibling.remove();
        const words = document.createElement('b');
        words.textContent = value();
        label.after(words);
        made.append(item);
        button.addEventListener('click', event => {
            event.stopPropagation();
            page.choices.audio = !page.choices.audio;
            page.keepChoices();
            page.tell({ audio: page.choices.audio });
            for (const change of page.changes) change();
            row();
        });
        section.after(made);
    }
    let pending = false;
    const later = () => { if (!pending) { pending = true; requestAnimationFrame(() => { pending = false; sync(); row(); }); } };
    new MutationObserver(later).observe(document, { childList: true, subtree: true });
    window.addEventListener('playing', later, true);
    page.changes.add(choose);
    choose();
})();
