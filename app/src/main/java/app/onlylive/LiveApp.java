package app.onlylive;

import android.app.Application;
import android.content.Intent;
import android.net.Uri;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.graphics.Bitmap;
import java.lang.ref.WeakReference;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.List;
import org.mozilla.geckoview.*;

public final class LiveApp extends Application {
    static final String HOME = "https://m.twitch.tv/";
    String home() { return site(HOME); }
    /** The page on the site that is chosen in the settings. */
    String site(String url) { return TwitchLink.site(url, video.on(VideoChoices.DESKTOP)); }
    GeckoRuntime runtime;
    GeckoSession session;
    org.mozilla.geckoview.MediaSession media;
    private PlaybackController playback;
    boolean playing, ready, loading, pagePainted, closing, navigationStarted;
    private String pendingIncomingLink;
    String title = "Twitch", artist = "", error;
    double position, duration, playbackRate = 1;
    long positionUpdatedAt = SystemClock.elapsedRealtime(), mediaFeatures, artworkGeneration;
    Bitmap artwork;
    boolean canGoBack;
    Uri currentPage = Uri.EMPTY;
    WeakReference<MainActivity> activity = new WeakReference<>(null);
    final Map<String, WebExtension> extensions = new LinkedHashMap<>();
    int pending;
    private int extensionAttempt;
    private boolean extensionsRetried;
    VideoDecoding decoding;
    private String network = "";
    final SleepTimer sleepTimer = new SleepTimer(this);
    final PhoneUiBridge phoneUi = new PhoneUiBridge(this);
    final Handler ui = new Handler(Looper.getMainLooper());

    private SharedPreferences prefs() { return getSharedPreferences("onlylive", MODE_PRIVATE); }
    final VideoChoices video = new VideoChoices(this);
    private volatile boolean mobileData;
    boolean onMobileData() { return mobileData; }
    boolean animations() { return prefs().getBoolean("player_animation", true); }
    void saveAnimations(boolean animate) { prefs().edit().putBoolean("player_animation", animate).apply(); }
    /** The time the sleep timer was last set to, which its menu opens with. */
    int sleepMinutes() {
        int minutes = prefs().getInt("sleep_minutes", 30);
        return SleepTimer.offered(minutes) ? minutes : 30;
    }
    void saveSleepMinutes(int minutes) { prefs().edit().putInt("sleep_minutes", minutes).apply(); }

    @Override public void onCreate() {
        super.onCreate();
        // The browser engine runs in processes of its own, which start this class too.
        if (mainProcess()) { EventLog.start(this); logNetwork(); }
        Theme.load(this);
        Texts.load(this);
    }

    @Override public void onConfigurationChanged(android.content.res.Configuration changed) {
        super.onConfigurationChanged(changed);
        // Until Twitch has said its language, the phone's own is used.
        if (runtime != null && Texts.load(this)) languageChanged();
    }

    /** Everything that is on screen now; the rest asks for its text when it shows. */
    void languageChanged() {
        phoneUi.sendTexts();
        PlaybackService.languageChanged();
        MainActivity phone = activity.get();
        if (phone != null) phone.languageChanged();
    }

    private boolean mainProcess() {
        if (android.os.Build.VERSION.SDK_INT >= 28) return getPackageName().equals(getProcessName());
        try (java.io.BufferedReader reader = new java.io.BufferedReader(new java.io.FileReader("/proc/self/cmdline"))) {
            return getPackageName().equals(reader.readLine().split("\0")[0]);
        } catch (java.io.IOException | RuntimeException error) { return false; }
    }

    private void logNetwork() {
        try {
            getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(new ConnectivityManager.NetworkCallback() {
                @Override public void onCapabilitiesChanged(Network which, NetworkCapabilities can) {
                    boolean mobile = !can.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) && can.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR);
                    if (mobile != mobileData) { mobileData = mobile; ui.post(phoneUi::sendChoices); }
                    now((can.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ? "Wi-Fi" :
                        can.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) ? "mobile data" : "other network") +
                        (can.hasTransport(NetworkCapabilities.TRANSPORT_VPN) ? " with VPN" : "") +
                        (can.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) ? "" : ", no internet yet"));
                }
                @Override public void onLost(Network which) { now("no connection"); }
                private void now(String state) {
                    if (state.equals(network)) return;
                    network = state;
                    EventLog.add("Network", state);
                }
            });
        } catch (RuntimeException error) { EventLog.w("OnlyLive", "Cannot follow the connection", error); }
    }
    /** Every pause that comes from outside the page. The page must not mistake it for one that picture-in-picture caused. */
    void pauseVideo() {
        if (media == null) return;
        phoneUi.sendRest();
        media.pause();
    }

    String network() { return network.isEmpty() ? "unknown" : network; }

    String extensionStates() {
        StringBuilder states = new StringBuilder();
        for (Map.Entry<String, WebExtension> entry : extensions.entrySet()) {
            WebExtension extension = entry.getValue();
            boolean on = extension.metaData != null && extension.metaData.disabledFlags == 0;
            states.append(states.length() == 0 ? "" : ", ").append(entry.getKey()).append(on ? " on" : " off");
        }
        return states.length() == 0 ? "not started" : states.toString();
    }

    @androidx.annotation.OptIn(markerClass = org.mozilla.geckoview.ExperimentalGeckoViewApi.class)
    void initialize() {
        if (runtime != null) return;
        runtime = GeckoRuntime.create(this, new GeckoRuntimeSettings.Builder()
            .preferredColorScheme(GeckoRuntimeSettings.COLOR_SCHEME_DARK)
            .webManifest(false).remoteDebuggingEnabled(false).consoleOutput(false).build());
        // Videos may always start. Otherwise the engine asks the app for every page, and a video that starts before
        // the answer is there, as on a slow first start, stays paused.
        GeckoPreferenceController.setGeckoPref("media.autoplay.default", 0, GeckoPreferenceController.PREF_BRANCH_USER)
            .accept(done -> {}, error -> EventLog.w("OnlyLive", "Videos could not be allowed to start", error));
        GeckoPreferenceController.setGeckoPref("media.geckoview.autoplay.request", false, GeckoPreferenceController.PREF_BRANCH_USER)
            .accept(done -> {}, error -> EventLog.w("OnlyLive", "Videos could not be allowed to start", error));
        // The color scheme above does not always reach the pages, and Twitch then draws black text for a white page.
        GeckoPreferenceController.setGeckoPref("layout.css.prefers-color-scheme.content-override", 0, GeckoPreferenceController.PREF_BRANCH_USER)
            .accept(done -> {}, error -> EventLog.w("OnlyLive", "Cannot ask Twitch for its dark colors", error));
        VideoDecoding.choose(this);
        runtime.warmUp();
        GeckoWebExecutor network = new GeckoWebExecutor(runtime);
        network.speculativeConnect(home());
        network.speculativeConnect("https://gql.twitch.tv/");
        network.speculativeConnect("https://static-cdn.jtvnw.net/");
        boolean desktop = video.on(VideoChoices.DESKTOP);
        session = new GeckoSession(new GeckoSessionSettings.Builder()
            .usePrivateMode(false).suspendMediaWhenInactive(false)
            .userAgentMode(desktop ? GeckoSessionSettings.USER_AGENT_MODE_DESKTOP : GeckoSessionSettings.USER_AGENT_MODE_MOBILE)
            .viewportMode(desktop ? GeckoSessionSettings.VIEWPORT_MODE_DESKTOP : GeckoSessionSettings.VIEWPORT_MODE_MOBILE).build());
        session.setMediaSessionDelegate(new org.mozilla.geckoview.MediaSession.Delegate() {
            @Override public void onActivated(GeckoSession s, org.mozilla.geckoview.MediaSession m) { media = m; EventLog.add("Player", "ready"); }
            @Override public void onDeactivated(GeckoSession s, org.mozilla.geckoview.MediaSession m) {
                playing = false; media = null; if (playback != null) playback.stop();
                EventLog.add("Player", "closed");
                PlaybackService.ended();
                session.setPriorityHint(GeckoSession.PRIORITY_DEFAULT);
                sleepTimer.playbackChanged();
            }
            @Override public void onPlay(GeckoSession s, org.mozilla.geckoview.MediaSession m) {
                if (closing) return;
                if (!playing) EventLog.add("Player", "plays");
                media = m; playing = true; positionUpdatedAt = SystemClock.elapsedRealtime();
                PlaybackService.playing(LiveApp.this);
                session.setPriorityHint(GeckoSession.PRIORITY_HIGH);
                sleepTimer.playbackChanged();
            }
            @Override public void onPause(GeckoSession s, org.mozilla.geckoview.MediaSession m) {
                position = currentPosition(); positionUpdatedAt = SystemClock.elapsedRealtime();
                if (playing) EventLog.add("Player", "paused");
                playing = false; if (playback != null) playback.pause();
                PlaybackService.refresh();
                session.setPriorityHint(GeckoSession.PRIORITY_DEFAULT);
                sleepTimer.playbackChanged();
            }
            @Override public void onStop(GeckoSession s, org.mozilla.geckoview.MediaSession m) {
                playing = false; if (playback != null) playback.stop();
                PlaybackService.ended();
                session.setPriorityHint(GeckoSession.PRIORITY_DEFAULT);
                sleepTimer.playbackChanged();
            }
            @Override public void onMetadata(GeckoSession s, org.mozilla.geckoview.MediaSession m, org.mozilla.geckoview.MediaSession.Metadata data) {
                String nextTitle = data.title == null ? "Twitch" : data.title;
                if (!title.equals(nextTitle)) artwork = null;
                title = nextTitle;
                artist = data.artist == null ? "" : data.artist;
                PlaybackService.refresh();
                sleepTimer.playbackChanged();
                long request = ++artworkGeneration;
                if (data.artwork != null) data.artwork.getBitmap(384).accept(bitmap -> ui.post(() -> {
                    if (!closing && request == artworkGeneration) { artwork = bitmap; PlaybackService.refresh(); }
                }), error -> { /* Metadata and controls still work without artwork. */ });
            }
            @Override public void onPositionState(GeckoSession s, org.mozilla.geckoview.MediaSession m, org.mozilla.geckoview.MediaSession.PositionState state) {
                position = Double.isFinite(state.position) ? Math.max(0, state.position) : 0;
                duration = state.duration;
                playbackRate = Double.isFinite(state.playbackRate) && state.playbackRate > 0 ? state.playbackRate : 1;
                positionUpdatedAt = SystemClock.elapsedRealtime();
                PlaybackService.refresh();
                sleepTimer.playbackChanged();
            }
            @Override public void onFeatures(GeckoSession s, org.mozilla.geckoview.MediaSession m, long features) {
                mediaFeatures = features; PlaybackService.refresh();
            }
        });
        session.open(runtime);
        session.setPriorityHint(GeckoSession.PRIORITY_HIGH);
        StorageMaintenance.start(this);
        installExtensions();
    }

    void installExtensions() {
        if (loading) return;
        error = null; loading = true; pending = 3;
        int attempt = ++extensionAttempt;
        ui.postDelayed(() -> {
            if (closing || !loading || extensionAttempt != attempt) return;
            loading = false; extensionAttempt++;
            EventLog.w("OnlyLive", "The extensions did not start in time");
            if (!extensionsRetried) { extensionsRetried = true; installExtensions(); return; }
            // A page that already opened must not be covered again.
            if (navigationStarted) return;
            error = Texts.t("Startup is taking longer than expected.");
            MainActivity a = activity.get(); if (a != null) a.showStartupState();
        }, 18_000L);
        runtime.getWebExtensionController().list().accept(installed -> ui.post(() -> useInstalled(installed, attempt)),
            exception -> ui.post(() -> useInstalled(java.util.Collections.emptyList(), attempt)));
    }

    private void useInstalled(List<WebExtension> installed, int attempt) {
        if (attempt != extensionAttempt) return;
        reuseOrInstall(installed, "ublock", "uBlock0@raymondhill.net", attempt);
        reuseOrInstall(installed, "twitch-filter", "noads-for-twitch@weltenaichaos", attempt);
        reuseOrInstall(installed, "onlylive-controls", "controls@onlylive.app", attempt);
    }

    /** The version that comes with the app. An older installed copy is never used again. */
    private String bundledVersion(String folder) {
        try (java.io.InputStream input = getAssets().open(folder + "/manifest.json");
             java.io.ByteArrayOutputStream bytes = new java.io.ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            for (int count; (count = input.read(buffer)) != -1;) bytes.write(buffer, 0, count);
            return new org.json.JSONObject(bytes.toString("UTF-8")).getString("version");
        } catch (java.io.IOException | org.json.JSONException unreadable) {
            EventLog.e("OnlyLive", "Cannot read the manifest of " + folder, unreadable);
            return null;
        }
    }

    private void reuseOrInstall(List<WebExtension> installed, String folder, String id, int attempt) {
        String version = bundledVersion(folder);
        for (WebExtension extension : installed) {
            if (id.equals(extension.id) && extension.metaData != null &&
                version != null && version.equals(extension.metaData.version)) {
                register(folder, extension);
                return;
            }
        }
        install(folder, id, attempt);
    }

    private void register(String folder, WebExtension extension) {
        if (closing) return;
        extensions.put(folder, extension);
        if ("onlylive-controls".equals(folder)) {
            registerControls(extension);
            session.getWebExtensionController().setMessageDelegate(extension, phoneUi, "onlylive_phone");
        }
        EventLog.i("OnlyLive", "Started extension: " + folder);
        startPageWhenProtected();
        completeInstall();
    }

    private void registerControls(WebExtension extension) {
        session.getWebExtensionController().setMessageDelegate(extension, new WebExtension.MessageDelegate() {
            @Override public GeckoResult<Object> onMessage(String nativeApp, Object message, WebExtension.MessageSender sender) {
                if (sender.session != session || !sender.isTopLevel() || !TwitchLink.page(sender.url)) return GeckoResult.fromValue(null);
                ui.post(() -> {
                    MainActivity phone = activity.get();
                    if (closing || phone == null || phone.isFinishing() || phone.isDestroyed()) return;
                    if ("open-settings".equals(message)) phone.showSettings();
                    else if ("refresh-page".equals(message)) session.reload(GeckoSession.LOAD_FLAGS_BYPASS_CACHE);
                    else if ("refresh-home".equals(message)) {
                        if ("/".equals(currentPage.getPath()) && Uri.parse(home()).getHost().equals(currentPage.getHost()))
                            session.reload(GeckoSession.LOAD_FLAGS_BYPASS_CACHE);
                        else session.load(new GeckoSession.Loader().uri(home()).flags(GeckoSession.LOAD_FLAGS_BYPASS_CACHE));
                    }
                });
                return GeckoResult.fromValue(null);
            }
        }, "onlylive_controls");
    }

    void setExtensionEnabled(String key, boolean enabled, Runnable success, Runnable failure) {
        WebExtension extension = extensions.get(key);
        if (extension == null || closing) { failure.run(); return; }
        WebExtensionController controller = runtime.getWebExtensionController();
        GeckoResult<WebExtension> result = enabled
                ? controller.enable(extension, WebExtensionController.EnableSource.USER)
                : controller.disable(extension, WebExtensionController.EnableSource.USER);
        result.accept(updated -> ui.post(() -> {
            if (closing) return;
            extensions.put(key, updated);
            session.reload();
            success.run();
        }), error -> ui.post(() -> {
            EventLog.e("OnlyLive", "Could not change extension: " + key, error);
            if (!closing) failure.run();
        }));
    }

    void openIncomingLink(String target) {
        if (closing || target == null) return;
        if (!navigationStarted) {
            pendingIncomingLink = target;
            return;
        }
        loadIncomingLink(target);
    }

    private void loadIncomingLink(String target) {
        openSession();
        session.loadUri(site(target));
        // Never log the URL or its identifying query parameters.
        EventLog.i("OnlyLive", "Opened incoming Twitch link");
    }

    /** Twitch's site for phones or the one for computers, as chosen. The page that is open opens again on the other one. */
    void useChosenSite() {
        if (session == null || closing) return;
        boolean desktop = video.on(VideoChoices.DESKTOP);
        GeckoSessionSettings settings = session.getSettings();
        int agent = desktop ? GeckoSessionSettings.USER_AGENT_MODE_DESKTOP : GeckoSessionSettings.USER_AGENT_MODE_MOBILE;
        if (settings.getUserAgentMode() == agent) return;
        settings.setUserAgentMode(agent);
        settings.setViewportMode(desktop ? GeckoSessionSettings.VIEWPORT_MODE_DESKTOP : GeckoSessionSettings.VIEWPORT_MODE_MOBILE);
        EventLog.i("OnlyLive", desktop ? "Uses the desktop site" : "Uses the mobile site");
        if (!navigationStarted || !session.isOpen()) return;
        String now = currentPage.toString(), next = TwitchLink.page(now) ? site(now) : home();
        // Back would lead to the other site.
        session.purgeHistory();
        session.load(new GeckoSession.Loader().uri(next).flags(GeckoSession.LOAD_FLAGS_REPLACE_HISTORY));
    }

    /** The browser engine can stop by itself, or be stopped by Android. The same session opens again. */
    void openSession() {
        if (session.isOpen()) return;
        session.open(runtime);
        runtime.getWebExtensionController().setTabActive(session, true);
    }

    private void startPageWhenProtected() {
        // Not before the ad filter is there: it has to be in the page before Twitch makes its player.
        if (!navigationStarted && error == null && extensions.containsKey("ublock") &&
                extensions.containsKey("twitch-filter") && extensions.containsKey("onlylive-controls")) {
            navigationStarted = true;
            runtime.getWebExtensionController().setTabActive(session, true);
            if (pendingIncomingLink != null) {
                String target = pendingIncomingLink;
                pendingIncomingLink = null;
                loadIncomingLink(target);
            } else session.loadUri(home());
        }
    }

    private void install(String folder, String id, int attempt) {
        runtime.getWebExtensionController().ensureBuiltIn("resource://android/assets/" + folder + "/", id).accept(extension -> ui.post(() -> {
            if (attempt == extensionAttempt) register(folder, extension);
        }), exception -> ui.post(() -> {
            if (attempt != extensionAttempt) return;
            EventLog.e("OnlyLive", "Extension installation failed: " + folder, exception);
            error = Texts.t("Could not start %s.", folder);
            completeInstall();
        }));
    }

    private void completeInstall() {
        if (closing) return;
        if (--pending > 0) return;
        loading = false;
        if (error == null) {
            ready = true;
            startPageWhenProtected();
        }
        MainActivity a = activity.get(); if (a != null) a.showStartupState();
    }

    void browserProcessStopped() {
        playing = false; media = null; mediaFeatures = 0; artworkGeneration++;
        if (playback != null) playback.stop();
        PlaybackService.ended();
        sleepTimer.playbackChanged();
    }

    boolean resumesAfterFocus() { return playback != null && playback.resumes(); }
    void stayAwake(long milliseconds) { if (playback != null) playback.stayAwake(milliseconds); }
    boolean onScreen() { MainActivity phone = activity.get(); return phone != null && phone.onScreen(); }

    void cancelFocusResume() { if (playback != null) playback.cancelResume(); }

    void holdPlaybackFocus() {
        if (closing || !playing) return;
        if (playback == null) playback = new PlaybackController(this);
        playback.play();
    }

    double currentPosition() {
        double value = position + (playing ? (SystemClock.elapsedRealtime() - positionUpdatedAt) * playbackRate / 1000.0 : 0);
        return Double.isFinite(duration) && duration > 0 ? Math.min(duration, value) : value;
    }

    void closeApp() {
        if (closing) return;
        closing = true;
        playing = false;
        if (media != null) media.stop();
        if (playback != null) { playback.dispose(); playback = null; }
        stopService(new Intent(this, TaskLifecycleService.class));
        stopService(new Intent(this, PlaybackService.class));
        if (runtime == null) { android.os.Process.killProcess(android.os.Process.myPid()); return; }
        // Let Gecko close its profile and cookie database before terminating this process.
        runtime.setDelegate(new GeckoRuntime.Delegate() {
            @Override public void onShutdown() {
                android.os.Process.killProcess(android.os.Process.myPid());
            }
        });
        session.close();
        runtime.shutdown();
        ui.postDelayed(() -> android.os.Process.killProcess(android.os.Process.myPid()), 5_000L);
    }
}
