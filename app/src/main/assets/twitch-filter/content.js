// script.js runs in the page itself (a "MAIN" world content script, see manifest.json),
// so it hooks the player worker before Twitch creates it. This script only relays
// statistics and settings between the page and browser.storage.

// Initialize page local storage from authoritative extension storage
window.addEventListener('load', async () => {
    try {
        const result = await browser.storage.local.get(['twitch_total_ads_blocked', 'twitch_show_banner', 'twitch_ads_history']);

        if (result.twitch_total_ads_blocked !== undefined) {
            localStorage.setItem('twitch_total_ads_blocked', result.twitch_total_ads_blocked);
        } else {
            // First run migration for total stats
            const storedStats = localStorage.getItem('twitch_total_ads_blocked');
            if (storedStats) {
                await browser.storage.local.set({ 'twitch_total_ads_blocked': parseInt(storedStats, 10) });
            }
        }

        if (result.twitch_ads_history !== undefined) {
            localStorage.setItem('twitch_ads_history', JSON.stringify(result.twitch_ads_history));
        } else {
            // First run migration for daily history
            const storedHistory = localStorage.getItem('twitch_ads_history');
            if (storedHistory) {
                try {
                    await browser.storage.local.set({ 'twitch_ads_history': JSON.parse(storedHistory) });
                } catch(e) {}
            }
        }

        // Push initial banner preference to the page
        const showBanner = result.twitch_show_banner !== false; // Default true

        const i18nStrings = {
            bannerBlocking: browser.i18n.getMessage("bannerBlocking") || "Blocking",
            bannerMidroll: browser.i18n.getMessage("bannerMidroll") || " midroll",
            bannerAdsTotal: browser.i18n.getMessage("bannerAdsTotal") || " ads. Total Blocked Segments: "
        };
        window.postMessage({ type: 'EXTENSION_SETTINGS_UPDATE', showBanner: showBanner, i18n: i18nStrings }, '*');

    } catch (e) {}
});

// Listen for messages from the injected script
window.addEventListener('message', async function(event) {
    if (event.source !== window) return;

    // Legacy support for older hook
    if (event.data && event.data.type === 'TWITCH_AD_STATS') {
        await browser.storage.local.set({ 'twitch_total_ads_blocked': event.data.total });
    }

    // New Diff-based tracking
    if (event.data && event.data.type === 'TWITCH_AD_STATS_DIFF') {
        const diff = event.data.diff;
        const result = await browser.storage.local.get(['twitch_total_ads_blocked', 'twitch_ads_history']);

        let total = (result.twitch_total_ads_blocked || 0) + diff;
        let history = result.twitch_ads_history || {};

        // Use local date string (YYYY-MM-DD)
        const today = new Date();
        const dateStr = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');

        history[dateStr] = (history[dateStr] || 0) + diff;

        // Keep only last 7 days to avoid unbounded growth
        const keys = Object.keys(history).sort();
        if (keys.length > 7) {
            delete history[keys[0]];
        }

        try {
            await browser.storage.local.set({
                'twitch_total_ads_blocked': total,
                'twitch_ads_history': history
            });
            localStorage.setItem('twitch_ads_history', JSON.stringify(history));
        } catch(e) {}

        // Notify the banner script so it can update its UI instantly
        try { window.postMessage({ type: 'EXTENSION_UPDATE_TOTAL', total: total }, '*'); } catch(e) {}
    }
});

// React to changes made in the popup through storage instead of tab messages, because on
// Firefox for Android the popup opens as its own screen and the Twitch tab is not the "active" one.
// This also keeps every open Twitch tab in sync.
browser.storage.onChanged.addListener((changes, namespace) => {
    if (namespace !== 'local') return;

    // Ad counts only ever go up, so a total of 0 means the stats were reset
    if (changes.twitch_total_ads_blocked && changes.twitch_total_ads_blocked.newValue === 0) {
        localStorage.setItem('twitch_total_ads_blocked', 0);
        localStorage.removeItem('twitch_ads_history');
        window.postMessage({ type: 'EXTENSION_RESET_STATS' }, '*');
    }

    if (changes.twitch_show_banner) {
        const i18nStrings = {
            bannerBlocking: browser.i18n.getMessage("bannerBlocking") || "Blocking",
            bannerMidroll: browser.i18n.getMessage("bannerMidroll") || " midroll",
            bannerAdsTotal: browser.i18n.getMessage("bannerAdsTotal") || " ads. Total Blocked Segments: "
        };
        window.postMessage({ type: 'EXTENSION_SETTINGS_UPDATE', showBanner: changes.twitch_show_banner.newValue, i18n: i18nStrings }, '*');
    }
});
