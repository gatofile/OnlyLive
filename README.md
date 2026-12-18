# OnlyLive

An independent Android browser for the Twitch mobile site with a persistent
browser profile, playback controls, ad filters, and GitHub update prompts.

[Download OnlyLive for Android](https://github.com/gatofile/OnlyLive/releases/latest) · Android 8.0+

- Twitch opens at `m.twitch.tv` with GeckoView's mobile user agent.
- uBlock Origin filters page ads and trackers. The bundled NoAds for Twitch extension
  attempts to filter ads in live streams on the mobile site. Twitch can change ad delivery and
  some breaks may still show ads or briefly buffer.
- Open **Twitch → Settings → OnlyLive settings** to manage extensions, reload
  Twitch, or check for updates. The launcher shortcut is also available.
- Pull down past the top of a page and release to refresh it. Tap the Twitch
  logo to open or refresh Home.
- Checks for updates on launch and downloads verified APKs directly in OnlyLive.
  Optional automatic downloads on unmetered connections are available in OnlyLive settings.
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
