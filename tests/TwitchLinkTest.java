package app.onlylive;
public final class TwitchLinkTest {
    private static void match(String in, String expected) {
        if (!expected.equals(TwitchLink.normalize(in))) throw new AssertionError(in);
    }
    public static void main(String[] args) {
        match("https://www.twitch.tv/example", "https://m.twitch.tv/example");
        match("http://twitch.tv/videos/123?t=1h2m", "https://m.twitch.tv/videos/123?t=1h2m");
        match("https://m.twitch.tv/example/clip/ExampleClip?ref=share", "https://m.twitch.tv/example/clip/ExampleClip?ref=share");
        match("https://clips.twitch.tv/ExampleClip", "https://clips.twitch.tv/ExampleClip");
        match("https://TWITCH.TV", "https://m.twitch.tv/");
        for (String invalid : new String[]{"https://twitch.tv.evil.test/a","https://twitch.tv@evil.test/a","https://evil@twitch.tv/a","https://twitch.tv:443/a","https://twitch.tv//evil.test","javascript:alert(1)","https://example.com","https://player.twitch.tv/"}) {
            if (TwitchLink.normalize(invalid) != null) throw new AssertionError(invalid);
        }
        for (String stream : new String[]{"https://m.twitch.tv/example", "https://m.twitch.tv/videos/123?t=5s", "https://m.twitch.tv/homely"}) {
            if (!TwitchLink.stream(stream)) throw new AssertionError(stream);
        }
        for (String list : new String[]{"https://m.twitch.tv/", "https://m.twitch.tv/home", "https://m.twitch.tv/directory/category/chess", "https://example.com/example", ""}) {
            if (TwitchLink.stream(list)) throw new AssertionError(list);
        }
        for (String[] pair : new String[][]{{"https://m.twitch.tv/", "https://www.twitch.tv/"}, {"https://m.twitch.tv/example?a=1#b", "https://www.twitch.tv/example?a=1#b"}, {"https://m.twitch.tv/directory", "https://www.twitch.tv/directory"}}) {
            if (!pair[1].equals(TwitchLink.site(pair[0], true)) || !pair[1].equals(TwitchLink.site(pair[1], true)) || !pair[0].equals(TwitchLink.site(pair[1], false))) throw new AssertionError(pair[0]);
        }
        if (!"https://www.twitch.tv/".equals(TwitchLink.site("https://m.twitch.tv/home", true))) throw new AssertionError("Profile");
        for (String other : new String[]{"https://clips.twitch.tv/ExampleClip", "https://player.twitch.tv/?a=1", "https://twitch.tv.evil.test/a", "https://m.twitch.tv:444/a", "about:blank", ""}) {
            if (!other.equals(TwitchLink.site(other, true)) || !other.equals(TwitchLink.site(other, false))) throw new AssertionError(other);
        }
        if (!"https://clips.twitch.tv/ExampleClip".equals(TwitchLink.fromSharedText("Watch this! (https://clips.twitch.tv/ExampleClip)"))) throw new AssertionError("Share");
        System.out.println("PASS: Twitch stream, VOD, clip, shared text and unsafe URL checks");
    }
}
