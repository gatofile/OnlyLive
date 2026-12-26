package app.onlylive;

import java.net.URI;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Only URLs on declared Twitch domains can enter through external intents. */
final class TwitchLink {
    private static final Pattern TEXT_LINK = Pattern.compile("https?://[^\\s<>\"']+", Pattern.CASE_INSENSITIVE);

    /** Pages that may talk to the app through the controls extension. */
    static boolean page(String url) {
        try {
            URI uri = new URI(url);
            return "https".equals(uri.getScheme()) && uri.getHost() != null &&
                java.util.List.of("m.twitch.tv", "www.twitch.tv", "clips.twitch.tv").contains(uri.getHost());
        } catch (Exception malformed) { return false; }
    }

    /** Pages that may show a stream: Android's back gesture asks them first, and they know for sure. */
    static boolean stream(String url) {
        try {
            URI uri = new URI(url);
            return "m.twitch.tv".equals(uri.getHost()) && !uri.getPath().matches("/?|/(?:home|directory|search|settings|activity|login|signup)(?:/.*)?");
        } catch (Exception malformed) { return false; }
    }

    /** The same page on Twitch's site for phones, or on the one for computers. Any other page stays as it is. */
    static String site(String url, boolean desktop) {
        try {
            URI uri = new URI(url);
            if (!"https".equals(uri.getScheme()) || uri.getRawAuthority() == null ||
                !java.util.List.of("m.twitch.tv", "www.twitch.tv", "twitch.tv").contains(uri.getRawAuthority())) return url;
            String path = uri.getRawPath();
            // The profile and the notifications are pages of the mobile site alone.
            if (path.isEmpty() || desktop && path.matches("/(?:home|activity)/?")) path = "/";
            return "https://" + (desktop ? "www" : "m") + ".twitch.tv" + path +
                (uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery()) + (uri.getRawFragment() == null ? "" : "#" + uri.getRawFragment());
        } catch (Exception malformed) { return url; }
    }

    static String normalize(String value) {
        if (value == null || value.length() > 8192) return null;
        try {
            URI uri = new URI(value.trim());
            String scheme = uri.getScheme(), host = uri.getHost();
            if (scheme == null || host == null || uri.getRawUserInfo() != null || uri.getPort() != -1) return null;
            if (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme)) return null;
            host = host.toLowerCase(Locale.ROOT);
            if ("twitch.tv".equals(host) || "www.twitch.tv".equals(host)) host = "m.twitch.tv";
            if (!"m.twitch.tv".equals(host) && !"clips.twitch.tv".equals(host)) return null;
            String path = uri.getRawPath();
            if (path == null || path.isEmpty()) path = "/";
            if (path.startsWith("//")) return null;
            String result = "https://" + host + path;
            if (uri.getRawQuery() != null) result += "?" + uri.getRawQuery();
            if (uri.getRawFragment() != null) result += "#" + uri.getRawFragment();
            return result;
        } catch (Exception malformed) {
            return null;
        }
    }

    static String fromSharedText(CharSequence text) {
        if (text == null) return null;
        String direct = normalize(text.toString());
        if (direct != null) return direct;
        Matcher links = TEXT_LINK.matcher(text);
        while (links.find()) {
            String result = normalize(links.group().replaceFirst("[)\\]}.!,;]+$", ""));
            if (result != null) return result;
        }
        return null;
    }
}
