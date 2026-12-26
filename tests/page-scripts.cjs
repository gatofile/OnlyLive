// What OnlyLive adds to Twitch's pages, on small made-up pages: node tests/page-scripts.cjs
const { chromium } = require('playwright');
const { readFileSync } = require('fs');
const { join } = require('path');
const assert = require('assert');

const ASSETS = join(__dirname, '../app/src/main/assets');
const read = name => readFileSync(join(ASSETS, name), 'utf8');
const PAGE = body => `<!doctype html><html lang="pt-BR" class="tw-root--theme-dark"><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>html{--color-background-base:#18181b;--color-background-button-primary-default:#9147ff}body{margin:0;background:var(--color-background-base)}#follow{background:var(--color-background-button-primary-default)}</style></head>
<body><div id="root"><header><a href="/" aria-label="Go to the Twitch home page">Twitch</a></header>${body}<button id="follow">Follow</button><p id="text">Chat</p><div style="height:3000px"></div></div></body></html>`;
const VIDEO = (style, more = '') => `<div id="around" style="transform:translateY(0);overflow:hidden"><video loop src="/clip.webm" style="${style}" ${more}></video></div>`;
const PAGES = {
    '/': VIDEO('width:320px;height:180px', 'muted'),
    '/somebody': VIDEO('width:400px;height:225px', 'muted'),
    '/large': VIDEO('position:fixed;inset:0;width:100vw;height:100vh', 'muted').replace('transform:translateY(0);', ''),
    // As on Twitch: the player lies in a scrolling page, below a transparent layer that takes the touches.
    '/nested': `<div role="dialog" style="position:fixed;inset:0;overflow-y:auto">${VIDEO('position:absolute;inset:0;width:100vw;height:100vh', 'muted').replace('transform:translateY(0);', '')}
<div style="position:absolute;inset:0;z-index:2"></div><div id="chat" style="position:absolute;z-index:3;left:0;top:500px;width:200px;height:100px;overflow-y:auto"><p style="height:900px">Chat</p></div><div style="height:3000px"></div></div>`,
    '/settings': '<main>Account</main>',
    // The top of Twitch's site for computers.
    '/computer': `<nav style="display:flex;height:50px"><input id="search"><div id="account"><div><button data-a-target="user-menu-toggle" style="width:32px;height:32px">Me</button></div></div></nav>${VIDEO('width:400px;height:225px', 'muted')}`,
    // Lists and streams that change without loading a page, with a player that is ended when its page goes, as on Twitch.
    '/directory': `<div id="page"></div><a href="/directory" style="position:fixed;bottom:0;left:0;height:56px;width:100%;background:#222">Browse</a><script>
const lists = () => !/^\\/(?:one|two)$/.test(location.pathname), page = document.querySelector('#page');
let player = null;
function draw() {
    const old = player;
    page.replaceChildren();
    if (old) setTimeout(() => old.delete());
    player = null;
    if (lists()) {
        for (const name of ['one', 'two']) { const card = document.createElement('button'); card.id = name; card.innerHTML = '<img style="width:200px;height:112px" src="/previews-ttv/live_user_' + name + '-320x180.jpg">'; card.onclick = () => { history.pushState({ idx: 1 }, '', '/' + name); draw(); }; page.append(card); }
        return;
    }
    const box = document.createElement('div'), video = document.createElement('video');
    box.style.cssText = 'position:relative;height:225px;overflow:hidden';
    video.style.cssText = 'width:400px;height:225px;display:block';
    video.loop = true; video.muted = true; video.src = '/clip.webm';
    const qualities = [{ name: '720p60', group: '720p60', height: 720 }, { name: '160p30', group: '160p30', height: 160 }, { name: 'Audio Only', group: 'audio_only', height: 0 }];
    let quality = qualities[0], auto = true;
    const made = player = { asked: [], getHTMLVideoElement: () => video, play: () => video.play(), pause: () => video.pause(), setMuted() {}, seekTo() {}, delete() { made.ended = true; video.removeAttribute('src'); video.load(); },
        getQualities: () => qualities, getQuality: () => quality, setQuality: q => { quality = q; auto = false; made.asked.push(q.name); }, setAutoQualityMode: on => { auto = on; made.asked.push('auto ' + on); }, isAutoQualityMode: () => auto };
    box['__reactFiber$x'] = { memoizedProps: {}, return: { memoizedProps: { mediaPlayerInstance: made }, return: null } };
    (window.players ||= []).push(made);
    box.append(video);
    page.append(box);
    video.play();
}
addEventListener('popstate', draw);
draw();
</script>`,
    // Pages in one place that change without loading, with a list that is there a moment later, as on Twitch.
    '/following': `<div id="page-main-content-wrapper"></div><a id="next" href="/search" style="position:fixed;bottom:0;left:0">Search</a><script>
const place = document.querySelector('#page-main-content-wrapper');
function draw() {
    const made = document.createElement('div');
    made.id = 'list';
    place.replaceChildren(made);
    if (location.pathname === '/following') setTimeout(() => { for (let i = 0; i < 60; i++) made.insertAdjacentHTML('beforeend', '<article style="height:150px"><a href="/search"><img style="width:200px;height:112px" src="/picture-' + i + '.jpg"></a></article>'); }, 200);
}
history.replaceState({ key: 'first' }, '');
document.addEventListener('click', event => { const link = event.target.closest('a[href="/search"]'); if (!link) return; event.preventDefault(); history.pushState({ key: 'second' }, '', '/search'); draw(); });
addEventListener('popstate', draw);
draw();
</script>`,
    // The profile page, its menu and the tabs, in the shape Twitch gives them.
    '/home': `<main><h1 tabindex="-1">Profile</h1><a id="top" href="https://twitch.tv/home?tt_content=logged_out_profile_page_open_in_app&utm_campaign=mweb_upsell">Open App</a>
<div style="border-radius: 50%;"><button id="gear" aria-label="Open settings"><svg><path d="M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"></path></svg></button></div></main>
<div id="tabs"><a href="/">Home</a><a href="/directory">Browse</a><a href="/activity">Activity</a><a href="/home">Profile</a></div>
<script>document.querySelector('#gear').onclick = () => { const sheet = document.createElement('div'); sheet.setAttribute('role', 'dialog');
sheet.innerHTML = '<button id="handle">-</button><div id="rows"><div><a href="https://twitch.tv/home?tt_content=user_menu_open_in_app"><i><svg><path d="M1 1"/></svg></i><b>Open in App</b></a></div><div><button>Help and Legal</button></div><div><a href="/subscriptions"><i><svg><path d="M2 2"/></svg></i><b>Subscriptions</b><i><svg><path d="M3 3"/></svg></i></a></div></div>';
document.body.append(sheet); document.querySelector('#handle').onclick = () => sheet.remove(); };</script>`
};
const variant = (name, size, url) => `#EXT-X-MEDIA:TYPE=VIDEO,GROUP-ID="${name}",NAME="${name}",AUTOSELECT=YES,DEFAULT=YES
#EXT-X-STREAM-INF:BANDWIDTH=1,${size ? `RESOLUTION=${size},` : ''}CODECS="avc1.4D401F,mp4a.40.2",VIDEO="${name}",FRAME-RATE=60.000
https://video.example.ttvnw.net/${url}.m3u8`;
const MASTER = ['#EXTM3U', '#EXT-X-TWITCH-INFO:SERVER-TIME="1700000000.00"', variant('chunked', '1920x1080', 'source'), variant('720p60', '1280x720', '720'),
    variant('480p30', '852x480', '480'), variant('160p30', '284x160', '160'), variant('audio_only', '', 'audio')].join('\n');
const names = text => [...text.matchAll(/ttvnw\.net\/(\w+)\.m3u8/g)].map(([, name]) => name).join(' ');

(async () => {
    const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
    const context = await browser.newContext({ viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true });
    context.setDefaultTimeout(5000);
    await context.route('**/*', route => {
        const url = new URL(route.request().url()), open = { 'Access-Control-Allow-Origin': '*' };
        if (url.pathname.endsWith('.webm')) return route.fulfill({ contentType: 'video/webm', body: readFileSync(join(__dirname, 'video.webm')) });
        if (/\/(?:channel\/hls|vod)\//.test(url.pathname)) return route.fulfill({ headers: open, body: MASTER });
        if (url.pathname.endsWith('.jpg')) return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"/>' });
        if (url.pathname.endsWith('.m3u8')) return route.fulfill({ headers: open, body: '#EXTM3U\n#EXTINF:2.000,live\nhttps://video.example.ttvnw.net/a.ts' });
        if (url.pathname === '/worker.js') return route.fulfill({ contentType: 'text/javascript',
            body: 'self.addEventListener("message", async event => { if (event.data.ask) self.postMessage({ text: await (await fetch(event.data.ask)).text() }); });' });
        return route.fulfill({ contentType: 'text/html', body: PAGE(PAGES[url.pathname] || '') });
    });
    // The app's side of the connection.
    await context.addInitScript(() => {
        const heard = [];
        window.app = { asked: [], told: [], send: message => heard.forEach(listener => listener(message)) };
        window.browser = { runtime: {
            sendNativeMessage: (_, message) => { window.app.asked.push(message); return Promise.resolve(); },
            connectNative: () => ({ postMessage: message => window.app.told.push(message), disconnect() {},
                onMessage: { addListener: listener => heard.push(listener) }, onDisconnect: { addListener() {} } })
        } };
    });
    await context.addInitScript(read('twitch-filter/script.js'));
    await context.addInitScript(['player', 'app-link', 'video', 'motion', 'mini', 'audio', 'quality', 'lists'].map(name => read(`onlylive-controls/${name}.js`)).join('\n'));

    const errors = [];
    async function open(path, host = 'm') {
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(path + ': ' + error.message));
        await page.goto(`https://${host}.twitch.tv` + path);
        for (const name of ['controls.css', 'page.css', 'mini.css']) await page.addStyleTag({ content: read('onlylive-controls/' + name) });
        await page.evaluate(read('onlylive-controls/controls.js'));
        return page;
    }
    const send = (page, message) => page.evaluate(message => app.send(message), message);
    const told = (page, name) => page.evaluate(name => app.told.filter(message => name in message).map(message => message[name]), name);
    const color = (page, selector) => page.evaluate(selector => getComputedStyle(document.querySelector(selector)).backgroundColor, selector);
    const play = page => page.evaluate(() => document.querySelector('video').play());
    const touch = async (page, steps, release = true) => {
        const cdp = await context.newCDPSession(page);
        for (const [i, [x, y]] of steps.entries()) await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y }] });
        if (release) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(50);
    };
    /** A stream that was opened from the list and plays. */
    async function stream(page, name = 'one') {
        await page.tap('#' + name);
        await page.waitForFunction(() => { const video = document.querySelector('#page video'); return video && !video.paused && video.currentTime > .1; });
    }
    const corner = page => page.evaluate(() => {
        const box = document.querySelector('#onlylive-mini'), video = box?.querySelector('video'), at = box?.getBoundingClientRect();
        return box && { plays: !video.paused && !!video.src, right: innerWidth - at.right, bottom: innerHeight - at.bottom, width: at.width, ended: players[0].ended === true };
    });
    const settled = page => page.waitForFunction(() => document.querySelector('#onlylive-mini') && !document.querySelector('#onlylive-mini[data-moving]'));
    const gone = page => page.waitForFunction(() => !document.querySelector('#onlylive-mini, .onlylive-ghost, .onlylive-cover'));
    const tests = {
        async 'a stream that is left plays on in the corner until it is closed'() {
            const page = await open('/directory');
            await page.tap('#one');
            assert(await page.evaluate(() => !!document.querySelector('.onlylive-ghost')));
            await page.waitForFunction(() => document.querySelector('#page video')?.currentTime > .1);
            await gone(page);
            await send(page, { type: 'back', asked: true });
            assert.deepEqual(await told(page, 'back'), [true]);
            await settled(page);
            await page.waitForTimeout(100);
            assert.deepEqual(await corner(page), { plays: true, right: 12, bottom: 68, width: 200, ended: false });
            assert.equal(await page.evaluate(() => location.pathname), '/directory');
            await page.tap('#onlylive-mini-play');
            await page.waitForFunction(() => document.querySelector('#onlylive-mini video').paused);
            await page.tap('#onlylive-mini-play');
            await page.waitForFunction(() => !document.querySelector('#onlylive-mini video').paused);
            // Up opens its page again, and the player of that page takes over.
            await touch(page, [[300, 680], [300, 660], [300, 600]]);
            await page.waitForFunction(() => location.pathname === '/one' && document.querySelector('#page video')?.currentTime > .1);
            await gone(page);
            assert(await page.evaluate(() => players[0].ended && !players[1].ended));
            // Down on the video leaves it.
            await touch(page, [[200, 100], [200, 140], [200, 200], [200, 300], [200, 400]]);
            await settled(page);
            assert.equal(await page.evaluate(() => location.pathname), '/directory');
            await page.waitForTimeout(100);
            await touch(page, [[300, 680], [330, 680], [395, 680]]);
            await gone(page);
            await page.waitForFunction(() => players[1].ended);
            assert.equal(await page.evaluate(() => document.querySelector('#page').style.cssText + document.querySelector('#root').getAnimations().length), '0');
        },
        async 'a stream plays on when it is left with a menu open, and stays paused when it was'() {
            // Twitch stops its player when the page goes, and a busy phone may hear of it later.
            for (const [paused, late] of [[false, 0], [false, 900], [true, 0]]) {
                const page = await open('/directory');
                await stream(page);
                await gone(page);
                await page.evaluate(([paused, late]) => {
                    const video = document.querySelector('#page video'), stop = () => video.pause();
                    addEventListener('popstate', () => { if (late) setTimeout(stop, late); else stop(); }, true);
                    if (paused) document.querySelector('#page video').pause();
                    const menu = document.createElement('div');
                    menu.setAttribute('role', 'dialog');
                    document.querySelector('#page').append(menu);
                }, [paused, late]);
                await page.waitForTimeout(100);
                await send(page, { type: 'back', asked: true });
                await settled(page);
                await page.waitForTimeout(1200);
                assert.equal((await corner(page)).plays, !paused, `paused: ${paused}, late: ${late}`);
                if (paused) continue;
                // Its own button still stops it.
                await page.tap('#onlylive-mini-play');
                await page.waitForTimeout(500);
                assert.equal((await corner(page)).plays, false);
            }
        },
        async 'the small player goes straight to its place, and the cover of the old page goes away'() {
            const page = await open('/directory');
            await stream(page);
            await gone(page);
            await page.evaluate(() => {
                window.places = new Set(); window.covered = 0;
                (function look() {
                    const box = document.querySelector('#onlylive-mini');
                    if (box) places.add(box.style.top);
                    if (document.querySelector('.onlylive-veil')) covered++;
                    requestAnimationFrame(look);
                })();
            });
            await send(page, { type: 'back', asked: true });
            await settled(page);
            await page.waitForFunction(() => covered && !document.querySelector('.onlylive-veil'));
            await page.waitForTimeout(400);
            assert.equal(await page.evaluate(() => places.size), 1);
            // Tabs that are gone for good leave their place to it.
            await page.evaluate(() => { document.querySelector('a[href="/directory"]').remove(); });
            await page.evaluate(() => new Promise(done => { let n = 0; const timer = setInterval(() => { document.body.append(document.createElement('i')); if (++n > 12) { clearInterval(timer); done(); } }, 100); }));
            await page.waitForTimeout(400);
            assert.equal((await corner(page)).bottom, 12);
        },
        async 'the site for computers keeps its own ways, with the settings at the top'() {
            const page = await open('/computer', 'www');
            await play(page);
            assert.deepEqual(await page.evaluate(() => { const gear = document.querySelector('#onlylive-desktop-button'); return [gear.nextElementSibling?.id, gear.hasAttribute('data-alone')]; }), ['account', false]);
            await page.tap('#onlylive-desktop-button');
            assert.deepEqual(await page.evaluate(() => app.asked), ['open-settings']);
            await touch(page, [[200, 400], [200, 500], [200, 700]]);
            await touch(page, [[200, 100], [200, 200], [200, 400]]);
            assert.deepEqual(await page.evaluate(() => app.asked), ['open-settings']);
            assert(await page.evaluate(() => !document.querySelector('#onlylive-mini, .onlylive-veil') && !document.querySelector('video').paused));
            await send(page, { type: 'choices', mini: true, audio: true, moves: true });
            assert(await page.evaluate(() => !document.querySelector('.onlylive-cover')));
            // Without Twitch's place for it, it is in the corner: there is no other way to the settings.
            const other = await open('/somebody', 'www');
            await other.waitForSelector('#onlylive-desktop-button[data-alone]', { timeout: 9000 });
            assert.equal(await (await open('/somebody')).evaluate(() => document.querySelector('#onlylive-desktop-button')), null);
        },
        async 'another stream ends the one in the corner'() {
            const page = await open('/directory');
            await stream(page);
            await page.goBack();
            await settled(page);
            await stream(page, 'two');
            await gone(page);
            assert.deepEqual(await page.evaluate(() => players.map(({ ended }) => !!ended)), [true, false]);
        },
        async 'without the mini player a stream ends when it is left'() {
            const page = await open('/directory');
            await send(page, { type: 'choices', mini: false, moves: true });
            await stream(page);
            await send(page, { type: 'back', asked: true });
            await page.waitForFunction(() => location.pathname === '/directory' && players[0].ended);
            await gone(page);
            await send(page, { type: 'choices', mini: false, moves: false });
            await page.tap('#two');
            assert.equal(await page.evaluate(() => document.querySelectorAll('.onlylive-ghost, .onlylive-cover').length), 0);
        },
        async 'audio only covers the video and takes the smallest picture'() {
            const page = await open('/directory');
            await stream(page);
            const look = () => page.evaluate(() => ({ cover: !!document.querySelector('#onlylive-audio-cover'), seen: getComputedStyle(document.querySelector('video')).opacity, quality: players.at(-1).getQuality().name }));
            assert.deepEqual(await look(), { cover: false, seen: '1', quality: '720p60' });
            await send(page, { type: 'choices', audio: true });
            assert.deepEqual(await look(), { cover: true, seen: '0', quality: '160p30' });
            await page.waitForFunction(() => app.told.filter(message => 'video' in message).at(-1).video === null);
            await page.goBack();
            await settled(page);
            assert(await page.evaluate(() => !!document.querySelector('#onlylive-mini > #onlylive-audio-cover')));
            await stream(page, 'two');
            await page.waitForFunction(() => players.at(-1).getQuality().name === '160p30');
            await send(page, { type: 'choices', audio: false });
            assert.equal((await look()).cover, false);
            assert(await page.evaluate(() => players.at(-1).isAutoQualityMode() || players.at(-1).getQuality().height === 720));
            // The row in the player's own sheet.
            await page.evaluate(() => { const sheet = document.createElement('div'); sheet.setAttribute('role', 'dialog'); sheet.innerHTML = '<div><div><div role="radiogroup"><input type="radio" name="player-settings-submenu-quality-option"></div></div><div><div><button><div><i><svg></svg></i><div>Sleep Timer</div></div></button></div></div></div>'; document.body.append(sheet); });
            await page.tap('#onlylive-player-audio button');
            assert.deepEqual(await told(page, 'audio'), [true]);
            assert.equal(await page.textContent('#onlylive-player-audio'), 'Audio onlyOn');
            assert.equal((await look()).cover, true);
        },
        async 'a stream starts in the chosen quality, once, and takes less while nobody looks'() {
            const page = await open('/directory'), quality = name => page.waitForFunction(name => players.at(-1)?.getQuality().name === name && !players.at(-1).isAutoQualityMode(), name);
            await send(page, { type: 'choices', start: 480 });
            await stream(page);
            await quality('160p30');
            // The stream that plays keeps what it has.
            await send(page, { type: 'choices', start: 1080 });
            await page.waitForTimeout(700);
            await quality('160p30');
            await page.goBack();
            await settled(page);
            await stream(page, 'two');
            await quality('720p60');
            await send(page, { type: 'away', enabled: true });
            await quality('160p30');
            await send(page, { type: 'away', enabled: false });
            await quality('720p60');
        },
        async 'the small player can be on the left'() {
            const page = await open('/directory');
            await send(page, { type: 'choices', miniLeft: true });
            await stream(page);
            await page.goBack();
            await settled(page);
            await page.waitForTimeout(100);
            assert.equal((await corner(page)).right, 400 - 200 - 12);
            await touch(page, [[100, 680], [70, 680], [5, 680]]);
            await gone(page);
        },
        async 'a list is where it was after going back, and pages slide in'() {
            const page = await open('/following'), top = i => page.evaluate(i => document.querySelector(`img[src="/picture-${i}.jpg"]`)?.getBoundingClientRect().top, i);
            const slides = () => page.evaluate(() => document.querySelector('#list').getAnimations().map(({ effect }) => effect.getKeyframes()[0].transform));
            await page.waitForFunction(() => document.querySelectorAll('article').length === 60);
            await page.evaluate(() => scrollTo(0, 4000));
            const before = await top(28);
            await page.touchscreen.tap(100, before + 50);
            assert.equal(await page.evaluate(() => location.pathname), '/search');
            assert.deepEqual(await slides(), ['translateX(28px)']);
            await page.evaluate(() => scrollTo(0, 0));
            await page.goBack();
            assert.deepEqual(await slides(), ['translateX(-28px)']);
            await page.waitForFunction(() => scrollY > 3000);
            await page.waitForTimeout(600);
            assert(Math.abs(await top(28) - before) < 3);
            await send(page, { type: 'choices', moves: false });
            await page.tap('#next');
            assert.deepEqual(await slides(), []);
        },
        async 'the words are in the language of the app'() {
            const page = await open('/directory');
            await send(page, { type: 'texts', texts: { 'OnlyLive settings': 'Ajustes de OnlyLive', 'Close stream': 'Cerrar directo' } });
            const other = await open('/settings');
            assert.equal(await other.textContent('#onlylive-settings-button'), 'Ajustes de OnlyLive');
            await page.bringToFront();
            await stream(page);
            await page.goBack();
            await settled(page);
            assert.equal(await page.evaluate(() => document.querySelectorAll('#onlylive-mini [aria-label="Cerrar directo"]').length), 1);
            await send(other, { type: 'texts', texts: {} });
            assert.equal(await other.textContent('#onlylive-settings-button'), 'OnlyLive settings');
            assert.deepEqual(await told(other, 'language'), ['pt-BR']);
        },
        async 'colors of the app reach the page and the next one'() {
            const page = await open('/somebody');
            assert.equal(await color(page, 'body'), 'rgb(24, 24, 27)');
            assert.equal(await color(page, '#follow'), 'rgb(145, 71, 255)');
            await send(page, { type: 'theme', black: true, accent: '#3ddc84', button: '#1f7043' });
            assert.equal(await color(page, 'body'), 'rgb(0, 0, 0)');
            assert.equal(await color(page, '#follow'), 'rgb(31, 112, 67)');
            const next = await open('/settings');
            assert.equal(await color(next, 'body'), 'rgb(0, 0, 0)');
            await send(next, { type: 'theme', black: false, accent: 'url(x)', button: '' });
            assert.equal(await color(next, 'body'), 'rgb(24, 24, 27)');
            assert.equal(await color(next, '#follow'), 'rgb(145, 71, 255)');
        },
        async 'only a video worth a window is told to the app'() {
            const home = await open('/');
            await play(home);
            await home.waitForTimeout(400);
            assert.equal((await told(home, 'video')).at(-1), null);
            const page = await open('/somebody');
            await play(page);
            await page.waitForFunction(() => app.told.some(message => message.video?.width > 0));
            const video = (await told(page, 'video')).at(-1);
            assert(video.right - video.left > 300 && video.bottom > video.top);
            await page.evaluate(() => document.querySelector('#around').remove());
            await page.waitForFunction(() => app.told.at(-1).video === null);
        },
        async 'picture-in-picture shows the video alone and keeps it playing'() {
            const page = await open('/somebody');
            await play(page);
            await page.waitForFunction(() => app.told.some(message => message.video?.width > 0));
            await send(page, { type: 'pip', enabled: true });
            const look = () => page.evaluate(() => {
                const video = document.querySelector('video'), box = video.getBoundingClientRect();
                return { text: getComputedStyle(document.querySelector('#text')).visibility, video: getComputedStyle(video).visibility, fills: box.width === innerWidth && box.height === innerHeight };
            });
            assert.deepEqual(await look(), { text: 'hidden', video: 'visible', fills: true });
            await page.waitForTimeout(700);
            await page.evaluate(() => document.querySelector('video').pause());
            await page.waitForFunction(() => !document.querySelector('video').paused, null, { timeout: 3000 });
            await send(page, { type: 'rest', asked: true });
            await page.evaluate(() => document.querySelector('video').pause());
            await page.waitForTimeout(1000);
            assert(await page.evaluate(() => document.querySelector('video').paused));
            await send(page, { type: 'pip', enabled: false });
            assert.equal((await look()).text, 'visible');
            assert.equal((await look()).fills, false);
        },
        async 'the sleep timer fades the sound and gives it back'() {
            const page = await open('/somebody');
            await page.evaluate(() => { document.querySelector('video').volume = .8; });
            const volume = () => page.evaluate(() => Math.round(document.querySelector('video').volume * 100));
            await send(page, { type: 'volume', level: .5 });
            assert.equal(await volume(), 40);
            await send(page, { type: 'volume', level: 1 });
            assert.equal(await volume(), 80);
        },
        async 'swipes belong to the sides of the large video'() {
            const page = await open('/large');
            await play(page);
            await touch(page, [[80, 300], [80, 340], [80, 420]]);
            assert.deepEqual(await told(page, 'swipe'), []);
            await send(page, { type: 'choices', swipe: true, limit: 0 });
            await touch(page, [[80, 300], [80, 340], [80, 420]]);
            assert.deepEqual(await told(page, 'swipe'), [true]);
            // Reported as a refresh, it would load the page again.
            assert(!(await page.evaluate(() => app.asked)).includes('refresh-page'));
            await page.evaluate(() => { document.querySelector('video').style.height = '200px'; dispatchEvent(new Event('resize')); });
            await page.waitForFunction(() => app.told.some(message => message.swipesOver));
            const nested = await open('/nested');
            await send(nested, { type: 'choices', swipe: true, limit: 0 });
            await touch(nested, [[80, 300], [80, 260], [80, 200]]);
            await touch(nested, [[80, 550], [80, 530]]);
            assert.deepEqual(await told(nested, 'swipe'), [true, false]);
            const small = await open('/somebody');
            await send(small, { type: 'choices', swipe: true, limit: 0 });
            await touch(small, [[80, 150], [80, 200]]);
            assert.deepEqual(await told(small, 'swipe'), []);
        },
        async 'pull, logo and the update dot'() {
            const page = await open('/settings');
            const circle = () => page.evaluate(() => { const made = document.querySelector('#onlylive-pull'); return made && [made.hasAttribute('data-ready'), made.hasAttribute('data-turning')]; });
            // Not far enough: the circle goes away again.
            await touch(page, [[200, 300], [200, 330], [200, 350]], false);
            assert.deepEqual(await circle(), [false, false]);
            await touch(page, [[200, 300], [200, 330], [200, 350], [200, 305]]);
            assert.equal(await circle(), null);
            assert.deepEqual(await page.evaluate(() => app.asked), []);
            await touch(page, [[200, 300], [200, 340], [200, 420]]);
            assert.deepEqual(await page.evaluate(() => app.asked), ['refresh-page']);
            assert.deepEqual(await circle(), [true, true]);
            await page.waitForTimeout(1300);
            await page.tap('header a');
            assert.equal(await page.evaluate(() => app.asked.at(-1)), 'refresh-home');
            await page.click('header a', { button: 'right' });
            assert.equal(await page.evaluate(() => app.asked.at(-1)), 'refresh-home');
            const dot = () => page.evaluate(() => getComputedStyle(document.querySelector('#onlylive-settings-button'), '::after').content);
            assert.equal(await dot(), 'none');
            await send(page, { type: 'update', available: true });
            assert.equal(await dot(), '""');
        },
        async 'the menu of the profile page leads to the settings, and nothing to the other app'() {
            const page = await open('/home');
            assert.equal(await page.evaluate(() => sessionStorage.getItem('twilight.mweb-upsell-dismissed')), 'true');
            const shown = selector => page.evaluate(selector => [...document.querySelectorAll(selector)].filter(part => part.offsetWidth).map(part => part.textContent), selector);
            assert.deepEqual(await shown('#top'), []);
            assert.deepEqual(await shown('#tabs a'), ['Home', 'Browse', 'Profile']);
            const dot = selector => page.evaluate(selector => getComputedStyle(document.querySelector(selector), '::after').content, selector);
            assert.equal(await dot('#gear'), 'none');
            await send(page, { type: 'update', available: true });
            assert.equal(await dot('#gear'), '""');
            for (let time = 1; time <= 2; time++) {
                await page.tap('#gear');
                await page.waitForSelector('#onlylive-menu-button');
                assert.deepEqual(await shown('#rows > div'), ['OnlyLive settings', 'Help and Legal', 'Subscriptions']);
                assert.equal(await dot('.onlylive-menu-label'), '""');
                await page.tap('#onlylive-menu-button');
                assert.deepEqual(await page.evaluate(() => app.asked), Array(time).fill('open-settings'));
                assert.equal(await page.locator('[role="dialog"]').count(), 0);
            }
        },
        async 'the black theme leaves the light one of Twitch readable'() {
            const page = await open('/somebody');
            await send(page, { type: 'theme', black: true, accent: '#3ddc84', button: '#1f7043' });
            const accent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-text-link').trim());
            assert.equal(await color(page, 'body'), 'rgb(0, 0, 0)');
            assert.equal(await accent(), '#3ddc84');
            await page.evaluate(() => { document.documentElement.className = 'tw-root--theme-light'; });
            assert.notEqual(await color(page, 'body'), 'rgb(0, 0, 0)');
            assert.equal(await accent(), '#1f7043');
        },
        async 'the highest quality holds for streams and past broadcasts'() {
            const page = await open('/somebody');
            await page.evaluate(() => {
                window.player = new Worker(URL.createObjectURL(new Blob(['importScripts("https://m.twitch.tv/worker.js")'])));
                window.list = url => new Promise(done => {
                    const hear = event => { if (event.data.text) { player.removeEventListener('message', hear); done(event.data.text); } };
                    player.addEventListener('message', hear);
                    player.postMessage({ ask: url });
                });
            });
            const live = () => page.evaluate(() => list('https://usher.ttvnw.net/api/channel/hls/somebody.m3u8?token=1'));
            const past = () => page.evaluate(() => list('https://usher.ttvnw.net/vod/123.m3u8?token=1'));
            const all = 'source 720 480 160 audio';
            assert.equal(names(await live()), all);
            assert.equal(names(await past()), all);
            await send(page, { type: 'choices', swipe: false, limit: 480 });
            assert.equal(names(await live()), '480 160 audio');
            assert.equal(names(await past()), '480 160 audio');
            const text = await live();
            assert(!text.includes('chunked') && !text.includes('720p60') && text.includes('GROUP-ID="480p30"') && text.startsWith('#EXTM3U'));
            // Nothing that small: the smallest there is.
            await send(page, { type: 'choices', swipe: false, limit: 100 });
            assert.equal(names(await live()), '160 audio');
            await send(page, { type: 'choices', swipe: false, limit: 0 });
            assert.equal(names(await live()), all);
        }
    };
    let failed = 0;
    for (const [name, test] of Object.entries(tests)) {
        try { await test(); console.log('ok   ' + name); }
        catch (error) { failed++; console.log('FAIL ' + name + '\n' + error.stack.split('\n').slice(0, 12).join('\n')); }
        for (const page of context.pages()) await page.close();
    }
    await browser.close();
    if (errors.length) { console.log(errors.join('\n')); failed++; }
    process.exit(failed ? 1 : 0);
})();
