# Publishing OnlyLive updates

1. Increase `versionCode` and update `versionName` in `app/build.gradle`.
   Keep the app ID `app.onlylive`.
2. Run `./gradlew :app:assembleRelease` without local signing credentials.
   Create a draft release with the matching tag, such as `v1.0.1`, and
   attach the unsigned APK as `OnlyLive-unsigned.apk`.
3. Run **Sign OnlyLive release** in GitHub Actions on `main` and enter the
   draft tag. The workflow uses the signing key in encrypted Actions secrets
   to sign the APK, checks the certificate, and attaches `update.json`.
4. Publish the draft as the latest stable release after the workflow passes.
   The app reads `/releases/latest/download/update.json`.
