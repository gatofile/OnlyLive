# Publishing OnlyLive updates

1. Increase `versionCode` and update `versionName` in `app/build.gradle`. Keep the app ID `app.onlylive`.
   Raise the version in the manifest of every bundled extension that changed.
2. Write `release-notes/<version>.txt` (1 to 1500 characters) and run
   `python3 scripts/update-history.py --stable <version>`. It saves the notes in the app for What's new.
   Leave out `--stable` for a beta, whose version ends in `b`.
3. Rename the latest `.github/workflows/build-release-*.yml` and change the version in it. Pushed to a `claude/` branch it
   builds, signs and tests the app, and so does every later change to the app, its scripts or its tests. Pushed to `main`
   it also publishes the release: the APK the branch tested when the code is exactly the same, so merge without further
   changes. Otherwise it builds and tests again first. A version that is out already is left alone.
   A version that ends in `b` becomes a pre-release. Any other becomes the latest stable release, which the app finds at
   `/releases/latest/download/update.json`.

**Sign OnlyLive release** signs a draft by hand instead: attach the unsigned APK as `OnlyLive-unsigned.apk` to a draft
release with the matching tag, run it on `main`, and publish the draft as the latest stable release after it passes.
