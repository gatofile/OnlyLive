#!/usr/bin/env bash
# Tests on a connected emulator, after an update from the previous release.
# tests/device.sh PREVIOUS_APK PREVIOUS_VERSION APK VERSION
set -euo pipefail
previous=$1 previous_version=$2 apk=$3 version=$4
main=app.onlylive/app.onlylive.MainActivity
mkdir -p device-results

# A step that never answers is named, instead of using up the time of the whole job.
adb() {
    local status=0
    timeout "${ADB_LIMIT:-120}" adb "$@" || status=$?
    if [ "$status" = 124 ]; then echo "::error::No answer from: adb $*" >&2; fi
    return "$status"
}
picture() { adb exec-out screencap -p > "device-results/$1.png" || true; }
finish() {
    status=$?
    ADB_LIMIT=20
    kill "$logger" 2>/dev/null || true
    if [ "$status" -ne 0 ]; then
        picture at-failure
        echo "::error::Device test failed: ${step:-start}"
        adb shell df -h /data || true
        grep -aE "AndroidRuntime|OnlyLive|Kill .app.onlylive|ANR in|GeckoConsole.*rror" device-results/logcat.txt | tail -120 || true
        echo "Last lines:"; tail -n 25 device-results/logcat.txt || true
    fi
}
command adb logcat -v time > device-results/logcat.txt 2>&1 &
logger=$!
trap finish EXIT

wait_for_log() {
    for _ in $(seq 1 50); do
        if adb logcat -d -s OnlyLive:I | grep -F "$1"; then return 0; fi
        sleep 2
    done
    return 1
}
installed() { adb shell dumpsys package app.onlylive | grep -F "versionName=$1"; }
# Prints the middle of the first thing on the screen with that text.
find_text() {
    adb shell uiautomator dump /sdcard/onlylive-ui.xml >/dev/null 2>&1 && adb pull /sdcard/onlylive-ui.xml ui.xml >/dev/null 2>&1 || return 1
    python3 - "$1" <<'PY'
import re, sys
import xml.etree.ElementTree as ET
for node in ET.parse("ui.xml").iter("node"):
    if sys.argv[1].lower() in (node.get("text") or node.get("content-desc") or "").lower():
        a, b, c, d = map(int, re.findall(r"\d+", node.get("bounds")))
        print((a + c) // 2, (b + d) // 2)
        sys.exit()
sys.exit(1)
PY
}
see() { for _ in 1 2 3 4 5 6; do if find_text "$1" >/dev/null; then echo "Shown: $1"; return 0; fi; sleep 2; done; return 1; }
# Goes down a list until the text is there, then taps it.
tap() {
    local at
    for _ in $(seq 1 8); do
        if at=$(find_text "$1"); then adb shell input tap $at; sleep 2; return 0; fi
        adb shell input swipe 540 1500 540 900 400; sleep 1
    done
    return 1
}

# Android's own messages about the emulator's launcher would cover the app. OnlyLive's own are checked for below.
adb shell settings put global hide_error_dialogs 1
adb shell settings put secure immersive_mode_confirmations confirmed

step="install $previous_version"
adb install --no-streaming "$previous"
installed "$previous_version"
adb shell am start -W -n "$main"
sleep 8
adb shell am force-stop app.onlylive
adb shell sync

step="upgrade to $version"
adb push "$apk" /data/local/tmp/OnlyLive-update.apk
adb shell pm install -r /data/local/tmp/OnlyLive-update.apk | tee upgrade-result.txt
grep -Fx Success upgrade-result.txt
adb shell rm -f /data/local/tmp/OnlyLive-update.apk
installed "$version"
adb logcat -c
adb shell am start -W -n "$main"
for extension in ublock twitch-filter onlylive-controls; do
    step="start extension $extension"
    wait_for_log "Started extension: $extension"
done
adb shell pidof app.onlylive

step="first-run popup"
adb shell pm clear app.onlylive
adb shell am start -W -n "$main"
bash tests/link-prompt.sh
sleep 15
picture 01-home

step="settings"
settings() { adb shell am start -W -a app.onlylive.SETTINGS -n "$main"; see "Done"; }
settings; picture 02-settings
adb shell input swipe 540 1700 540 500 400; sleep 1; picture 03-settings-below
step="what's new"
tap "What's new"; see "Swipe up or down on the video"; picture 04-whats-new
adb shell input keyevent 4; sleep 1
adb shell am force-stop app.onlylive
step="sleep timer"
adb shell am start -W -a app.onlylive.SLEEP -n "$main"; see "Sleep timer"; picture 05-sleep-timer
adb shell am force-stop app.onlylive

step="colors and quality"
settings; tap "More settings"; tap "Highest quality on Wi-Fi"; tap "480p"; sleep 1
tap "Black theme"; tap "Accent color"; picture 06-colors; tap "Green"; sleep 1
picture 07-more-settings
adb shell am force-stop app.onlylive

# Twitch decides what it shows, so these are only looked at.
stream() {
    adb logcat -c
    adb shell am start -W -a app.onlylive.HOME -n "$main"
    sleep 25; picture 08-home
    adb shell input tap 240 630
    sleep 25; picture 09-stream
    adb logcat -d -s OnlyLive:I | grep -F "Video of" || echo "No video"
    # Twitch asks a visitor for an account over the video.
    for _ in 1 2 3; do find_text "Continue watching" >/dev/null && tap "Continue watching"; sleep 1; done
    # The page never rests, so its buttons cannot be read. Fullscreen is in the lower right corner of the video.
    adb shell "input tap 540 450; sleep 0.7; screencap -p /sdcard/player.png; sleep 5; input tap 540 450; sleep 0.7; input tap 1035 860"
    adb pull /sdcard/player.png device-results/10-player.png >/dev/null
    sleep 6; picture 11-fullscreen
    local wide=1080 tall=2400
    if adb shell dumpsys window displays | grep -qE "cur=2400x1080"; then wide=2400 tall=1080; fi
    echo "Screen $wide x $tall"
    levels() { echo "$1: $(adb shell dumpsys audio | grep -A8 "STREAM_MUSIC:" | grep -oE "streamVolume:[0-9]+" | head -1) $(adb shell dumpsys window | grep -oE "(sbrt|screenBrightness)=[0-9.]+" | sort -u | tr "\n" " ")"; }
    levels "Before the swipes"
    adb shell input swipe $((wide * 8 / 10)) $((tall * 8 / 10)) $((wide * 8 / 10)) $((tall * 3 / 10)) 1200 & sleep 0.7; picture 12-volume; wait $! || true
    adb shell input swipe $((wide * 2 / 10)) $((tall * 8 / 10)) $((wide * 2 / 10)) $((tall * 3 / 10)) 1200 & sleep 0.7; picture 13-brightness; wait $! || true
    levels "After the swipes"
    adb shell input keyevent 3; sleep 6; picture 14-small-window
    adb shell dumpsys activity activities | grep -m2 -iE "mode=pinned|mInPictureInPictureMode=true" || echo "Not in picture-in-picture"
    sleep 10; picture 15-small-window-later
    adb shell am start -W -n "$main"; sleep 5; picture 16-back
    adb logcat -d -s OnlyLive | grep -vF "Started extension" || true
}
# The way to the settings through Twitch's own profile page.
profile() {
    adb shell am start -W -a app.onlylive.HOME -n "$main"; sleep 15
    adb shell input tap 890 2240; sleep 8; picture 08a-profile
    if find_text "Open App" >/dev/null; then echo "::warning::Twitch still shows Open App"; fi
    tap "Open settings"; picture 08b-profile-menu
    find_text "OnlyLive settings" || { echo "Not readable, but on the screen there is:"; grep -oE '(text|content-desc)="[^"]+"' ui.xml | sort -u; } || true
    # The first row below the switch of the menu.
    adb shell input tap 300 1780; sleep 3; picture 08c-from-profile
    see "Done"
}
step="settings from the profile page"
profile
adb shell am force-stop app.onlylive
step="search"
adb shell am start -W -a android.intent.action.VIEW -d "https://m.twitch.tv/search?term=chess" -p app.onlylive; sleep 15; picture 08d-search
adb shell am force-stop app.onlylive
step="stream"
stream
adb shell am force-stop app.onlylive

step="link settings"
if adb shell pm path tv.twitch.android.app | grep -q "^package:"; then
    adb shell pm set-app-links-allowed --user 0 --package tv.twitch.android.app false
fi
adb shell pm set-app-links-allowed --user 0 --package app.onlylive true
adb shell pm set-app-links-user-selection --user 0 --package app.onlylive true twitch.tv www.twitch.tv m.twitch.tv clips.twitch.tv
adb shell pm get-app-link-owners --user 0 twitch.tv www.twitch.tv m.twitch.tv clips.twitch.tv | tee owners.txt
test "$(grep -c USER_SELECTION owners.txt)" -eq 4
test "$(grep -c app.onlylive owners.txt)" -eq 4

view=(-a android.intent.action.VIEW -c android.intent.category.DEFAULT -c android.intent.category.BROWSABLE)
step="link while closed"
adb logcat -c
adb shell am start -W "${view[@]}" -d https://clips.twitch.tv/ExampleClip -p app.onlylive
wait_for_log "Opened incoming Twitch link"
step="link while open"
adb logcat -c
adb shell am start -W "${view[@]}" -d https://www.twitch.tv/monstercat -p app.onlylive
wait_for_log "Opened incoming Twitch link"
step="shared link"
adb logcat -c
adb shell am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT https://www.twitch.tv/example -p app.onlylive
wait_for_log "Opened incoming Twitch link"
adb shell pidof app.onlylive

step="no crash or freeze of OnlyLive"
sleep 2
if grep -aE "ANR in (Window\{[^}]* )?(ActivityRecord\{[^}]* )?app\.onlylive|Process: app\.onlylive" device-results/logcat.txt; then exit 1; fi
grep -aE "OnlyLive|GeckoConsole.*onlylive" device-results/logcat.txt | tail -60 || true
echo "PASS: update, popup, settings and links on a device"
