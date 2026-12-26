package app.onlylive;

import android.content.Context;
import android.content.SharedPreferences;

/** The choices about streams and videos in the settings. */
final class VideoChoices {
    static final String SWIPES = "video_swipes", PIP = "picture_in_picture", MINI = "mini_player", AUDIO = "audio_only";
    private static final String WIFI_HEIGHT = "quality_wifi", MOBILE_HEIGHT = "quality_mobile";
    /** The lines of a picture. 0 leaves it to Twitch. */
    static final int[] HEIGHTS = {0, 1080, 720, 480, 360, 160};

    private final Context context;

    VideoChoices(Context context) { this.context = context; }

    private SharedPreferences prefs() { return context.getSharedPreferences("onlylive", Context.MODE_PRIVATE); }

    boolean on(String choice) { return prefs().getBoolean(choice, !AUDIO.equals(choice)); }
    void turn(String choice, boolean on) { prefs().edit().putBoolean(choice, on).apply(); }

    /** The most lines a stream may have, or 0 for no limit. */
    int limit(boolean mobile) { return prefs().getInt(mobile ? MOBILE_HEIGHT : WIFI_HEIGHT, 0); }
    /** The place in HEIGHTS. */
    int quality(boolean mobile) {
        for (int i = 0; i < HEIGHTS.length; i++) if (HEIGHTS[i] == limit(mobile)) return i;
        return 0;
    }
    void saveQuality(boolean mobile, int which) { prefs().edit().putInt(mobile ? MOBILE_HEIGHT : WIFI_HEIGHT, HEIGHTS[which]).apply(); }
    static String label(int which) { return HEIGHTS[which] == 0 ? "No limit" : HEIGHTS[which] + "p"; }

    /** For a problem report. */
    @Override public String toString() {
        return "Highest quality: Wi-Fi " + label(quality(false)) + ", mobile " + label(quality(true)) +
            ", swipes: " + state(SWIPES) + ", picture-in-picture: " + state(PIP) +
            ", mini player: " + state(MINI) + ", audio only: " + state(AUDIO);
    }
    private String state(String choice) { return on(choice) ? "on" : "off"; }
}
