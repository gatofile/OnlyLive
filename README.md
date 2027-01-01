# OnlyLive

An independent Android browser for Twitch with a persistent browser profile,
a mini player, playback controls, ad filters, and GitHub update prompts.

[Download OnlyLive for Android](https://github.com/gatofile/OnlyLive/releases/latest) · Android 8.0+

### Watching

- Mini player: go back or pull the video down, and the stream plays on small in the corner. Tap it or
  swipe it up to open it again, swipe it to the side to close it. It can be in the left corner too.
- Picture-in-picture: a stream or video goes on when you leave the app, or with the screen off.
- Audio only: a cover in place of the video, with the smallest picture Twitch offers behind it, to save data.
- Quality: choose the one streams start in and the highest one, for Wi-Fi and for mobile data. In the
  background or with the screen off a stream takes less data.
- Swipe up or down on a fullscreen video: brightness on the left, volume on the right.
- Sleep timer that fades the sound out.
- uBlock Origin filters page ads and trackers. The bundled NoAds for Twitch extension attempts to filter
  ads in live streams. Twitch can change ad delivery and some breaks may still show ads or briefly buffer.

### Browsing

- Twitch opens at `m.twitch.tv`, without its prompts to open the official app.
- Desktop site (More settings): Twitch as on a computer, for what the mobile site lacks. OnlyLive's mini
  player, audio only, default quality and pull to refresh belong to the mobile site.
- Pull down past the top of a page and release to refresh it; a circle shows when to let go. Tap the Twitch
  logo to open or refresh Home.
- Lists stay where you were when you come back from a stream.
- Black theme and accent colors, and 32 languages: the one Twitch uses, or another one from the settings.
- Open Twitch streams, VODs and clips from messages directly in OnlyLive. The first-launch
  popup takes you straight to Android's Open by default settings. Enable supported links
  and select all four domains; disable the official Twitch app's link ownership if needed.
  You can revisit this from OnlyLive settings or share Twitch URLs into the app.

### Settings and updates

- Open **Profile → the gear in the upper right corner → OnlyLive settings**. On the desktop site it is the
  gear at the top, beside your account. You can also hold the app icon and choose Settings.
- OnlyLive checks for updates on launch, unless you turn that off, and downloads verified APKs directly.
  Automatic downloads on unmetered connections and beta versions are optional.
  Android confirms installation; your login and browser profile are preserved.
- What's new shows what every version added.

### Report a problem

**OnlyLive settings → Report a problem** collects the app version, phone model, settings, recent crashes and
a log of what OnlyLive did. Tap **What is in the report** to read all of it. The log stays on your phone and
holds no names of videos or lists, searches, links or accounts. Nothing is sent until you choose where:

- **Save to Downloads** puts the report with the whole log in a `.txt` file in the Downloads folder.
  On Android 8 and 9 you choose the folder.
- **Share** sends the report with another app. Very long logs are cut to the newest part.
- **Open GitHub** starts a public issue, for which you need a free GitHub account.

## Build

Use JDK 17 or newer, Android SDK Platform 37.2, and Android Build Tools
36.0.0. Run `./gradlew :app:assembleDebug` to build a debug APK. For stable
updates, see [Publishing releases](RELEASING.md).

## License

OnlyLive is based on [OnlyTube](https://github.com/gatofile/OnlyTube) and is
licensed under the [GNU GPL v3](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.txt)
for GeckoView, uBlock Origin, and NoAds for Twitch.
