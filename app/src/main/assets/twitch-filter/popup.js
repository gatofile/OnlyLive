document.addEventListener('DOMContentLoaded', async function() {
    const statsDiv = document.getElementById('stats');
    const resetBtn = document.getElementById('resetBtn');
    const showBannerCheckbox = document.getElementById('showBanner');

    // Localize UI
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const msg = browser.i18n.getMessage(el.getAttribute('data-i18n'));
        if (msg) el.textContent = msg;
    });



function renderGraph(historyObj) {
    const chart = document.getElementById('historyChart');
    chart.innerHTML = '';

    if (!historyObj) historyObj = {};

    // Generate last 7 days array
    const last7Days = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const dateStr = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        const shortLabel = String(d.getMonth() + 1) + '/' + String(d.getDate());
        last7Days.push({ date: dateStr, label: shortLabel });
    }

    // Find max value for scaling
    let maxVal = 0;
    last7Days.forEach(day => {
        const val = historyObj[day.date] || 0;
        if (val > maxVal) maxVal = val;
    });

    // Create bars
    last7Days.forEach(day => {
        const val = historyObj[day.date] || 0;
        const heightPct = maxVal > 0 ? (val / maxVal) * 100 : 0;

        const wrapper = document.createElement('div');
        wrapper.className = 'bar-wrapper';

        const valLabel = document.createElement('div');
        valLabel.className = 'bar-value';
        valLabel.textContent = val > 0 ? val : '';

        const bar = document.createElement('div');
        bar.className = 'bar';
        bar.style.height = Math.max(heightPct, 2) + '%';
        if (val === 0) bar.style.backgroundColor = '#3a3a3d';

        const label = document.createElement('div');
        label.className = 'bar-label';
        label.textContent = day.label;

        wrapper.appendChild(valLabel);
        wrapper.appendChild(bar);
        wrapper.appendChild(label);
        chart.appendChild(wrapper);
    });
}

    // Load initial stat & settings
    try {
        const result = await browser.storage.local.get(['twitch_total_ads_blocked', 'twitch_show_banner', 'twitch_ads_history']);
        if (result.twitch_total_ads_blocked !== undefined) {
            statsDiv.textContent = result.twitch_total_ads_blocked;
        }

        if (result.twitch_ads_history) {
            renderGraph(result.twitch_ads_history);
        } else {
            renderGraph({});
        }

        if (result.twitch_show_banner !== undefined) {
            showBannerCheckbox.checked = result.twitch_show_banner;
        } else {
            // Default to true
            await browser.storage.local.set({ 'twitch_show_banner': true });
            showBannerCheckbox.checked = true;
        }
    } catch (e) {}

    // Listen for live updates
    browser.storage.onChanged.addListener(function(changes, namespace) {
        if (namespace === 'local' && changes.twitch_total_ads_blocked) {
            statsDiv.textContent = changes.twitch_total_ads_blocked.newValue;
        }
        if (namespace === 'local' && changes.twitch_ads_history) {
            renderGraph(changes.twitch_ads_history.newValue);
        }

    });

    // Reset button
    resetBtn.addEventListener('click', async () => {
        await browser.storage.local.set({ 'twitch_total_ads_blocked': 0, 'twitch_ads_history': {} });
        statsDiv.textContent = '0';
        renderGraph({});
        // Open Twitch tabs pick up the reset through storage.onChanged in content.js
    });

    // Banner toggle (open Twitch tabs pick it up through storage.onChanged in content.js)
    showBannerCheckbox.addEventListener('change', async (e) => {
        await browser.storage.local.set({ 'twitch_show_banner': e.target.checked });
    });
});