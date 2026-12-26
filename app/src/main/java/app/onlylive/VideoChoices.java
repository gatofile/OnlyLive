package app.onlylive;

import android.content.Context;
import android.content.SharedPreferences;

/** The choices about streams and videos in the settings. */
final class VideoChoices {
    static final String SWIPES = "video_swipes", PIP = "picture_in_picture", MINI = "mini_player", AUDIO = "audio_only",
        MINI_LEFT = "mini_player_left", QUALITY = "default_quality", DESKTOP = "desktop_site";
    private static final String WIFI_HEIGHT = "quality_wifi", MOBILE_HEIGHT = "quality_mobile",
        WIFI_START = "start_wifi", MOBILE_START = "start_mobile";
    /** The lines of a picture. 0 leaves it to Twitch. */
    static final int[] HEIGHTS = {0, 1080, 720, 480, 360, 160}, STARTS = {0, 1440, 1080, 720, 480, 360, 160};

    private final Context context;

    VideoChoices(Context context) { this.context = context; }

    private SharedPreferences prefs() { return context.getSharedPreferences("onlylive", Context.MODE_PRIVATE); }

    boolean on(String choice) { return prefs().getBoolean(choice, !java.util.List.of(AUDIO, MINI_LEFT, DESKTOP).contains(choice)); }
    void turn(String choice, boolean on) { prefs().edit().putBoolean(choice, on).apply(); }

    /** The most lines a stream may have, or 0 for no limit. */
    int limit(boolean mobile) { return prefs().getInt(mobile ? MOBILE_HEIGHT : WIFI_HEIGHT, 0); }
    /** The place in HEIGHTS. */
    int quality(boolean mobile) { return place(HEIGHTS, limit(mobile)); }
    void saveQuality(boolean mobile, int which) { prefs().edit().putInt(mobile ? MOBILE_HEIGHT : WIFI_HEIGHT, HEIGHTS[which]).apply(); }
    static String label(int which) { return HEIGHTS[which] == 0 ? Texts.t("No limit") : HEIGHTS[which] + "p"; }

    private int savedStart(boolean mobile) { return prefs().getInt(mobile ? MOBILE_START : WIFI_START, mobile ? 480 : 1080); }
    /** The lines a stream starts with, or 0 to leave it to Twitch. */
    int start(boolean mobile) { return on(QUALITY) ? savedStart(mobile) : 0; }
    /** The place in STARTS. */
    int startQuality(boolean mobile) { return place(STARTS, savedStart(mobile)); }
    void saveStart(boolean mobile, int which) { prefs().edit().putInt(mobile ? MOBILE_START : WIFI_START, STARTS[which]).apply(); }
    static String startLabel(int which) { return STARTS[which] == 0 ? Texts.t("Automatic") : STARTS[which] + "p"; }

    private static int place(int[] heights, int height) {
        for (int i = 0; i < heights.length; i++) if (heights[i] == height) return i;
        return 0;
    }

    /** For a problem report. */
    @Override public String toString() {
        return "Quality at the start: " + (on(QUALITY) ? "Wi-Fi " + start(false) + ", mobile " + start(true) : "off") +
            ", highest: Wi-Fi " + limit(false) + ", mobile " + limit(true) +
            ", swipes: " + state(SWIPES) + ", picture-in-picture: " + state(PIP) +
            ", mini player: " + state(MINI) + (on(MINI_LEFT) ? " on the left" : "") + ", audio only: " + state(AUDIO) + ", desktop site: " + state(DESKTOP);
    }
    private String state(String choice) { return on(choice) ? "on" : "off"; }
}
