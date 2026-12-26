# OnlyLive

An independent Android browser for the Twitch mobile site with a persistent
browser profile, playback controls, ad filters, and GitHub update prompts.

[Download OnlyLive for Android](https://github.com/gatofile/OnlyLive/releases/latest) · Android 8.0+

- Twitch opens at `m.twitch.tv` with GeckoView's mobile user agent.
- uBlock Origin filters page ads and trackers. The bundled NoAds for Twitch extension
  attempts to filter ads in live streams on the mobile site. Twitch can change ad delivery and
  some breaks may still show ads or briefly buffer.
- Open **Profile → the gear in the upper right corner → OnlyLive settings** to manage extensions, reload
  Twitch, or check for updates. The launcher shortcut is also available.
- Pull down past the top of a page and release to refresh it; a circle shows when to let go. Tap the Twitch
  logo to open or refresh Home.
- A stream or video goes on in picture-in-picture when you leave the app, or with the screen off.
- Mini player: go back or pull the video down, and the stream plays on small in the corner. Tap it or
  swipe it up to open it again, swipe it to the side to close it. It can be in the left corner too.
- Desktop site (More settings): Twitch as on a computer, for what the mobile site lacks. The gear at the top opens
  OnlyLive settings there. The mini player, audio only, default quality and pull to refresh belong to the mobile site.
- Audio only: a cover in place of the video, with the smallest picture Twitch offers behind it, to save data.
- Swipe up or down on a fullscreen video: brightness on the left, volume on the right.
- Sleep timer, black theme, accent colors, and the quality streams start in and the highest one,
  for Wi-Fi and for mobile data. In the background or with the screen off a stream takes less data.
- In 32 languages: the one Twitch uses, or another one from the settings.
- Lists stay where you were when you come back from a stream.
- Checks for updates on launch, unless you turn that off, and downloads verified APKs directly in OnlyLive.
  Automatic downloads on unmetered connections and beta versions are optional.
  Android confirms installation; your login and browser profile are preserved.
- Open Twitch streams, VODs and clips from messages directly in OnlyLive. The first-launch
  popup takes you straight to Android's Open by default settings. Enable supported links
  and select all four domains; disable the official Twitch app's link ownership if needed.
  You can revisit this from OnlyLive settings or share Twitch URLs into the app.

## Build

Use JDK 17 or newer, Android SDK Platform 37.2, and Android Build Tools
36.0.0. Run `./gradlew :app:assembleDebug` to build a debug APK. For stable
updates, see [Publishing releases](RELEASING.md).

## License

OnlyLive is based on [OnlyTube](https://github.com/gatofile/OnlyTube) and is
licensed under the [GNU GPL v3](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.txt)
for GeckoView, uBlock Origin, and NoAds for Twitch.
