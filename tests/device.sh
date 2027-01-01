#!/usr/bin/env bash
# Tests on a connected emulator. The parts run on an emulator each, at the same time:
#   app     the update from the previous release, the first-run popup, the settings and links
#   twitch  the colors, and what OnlyLive does on Twitch's own pages
#   mini    the mini player, audio only, and movement when a stream opens and closes
# tests/device.sh PART PREVIOUS_APK PREVIOUS_VERSION APK VERSION
set -euo pipefail
part=$1 previous=$2 previous_version=$3 apk=$4 version=$5
case "$part" in app | twitch | mini) ;; *) echo "Unknown part: $part" >&2; exit 2 ;; esac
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
        echo "Screens started:"; adb logcat -d -b events | grep -aE "wm_(on_create|on_destroy|relaunch).*onlylive" | tail -20 || true
        grep -aE "AndroidRuntime|OnlyLive|app.onlylive/|onfig changes|Kill .app.onlylive|ANR in|GeckoConsole.*rror" device-results/logcat.txt | tail -120 || true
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
# Starts OnlyLive with an empty log, so that what is read there is about this start.
start() { adb logcat -c; adb shell am start -W "$@"; }
# Goes on as soon as the log says so, and after that many tries in any case.
ready() {
    for _ in $(seq 1 "$2"); do
        if adb logcat -d -s OnlyLive:I | grep -F "$1" >/dev/null; then return 0; fi
        sleep 1
    done
    echo "::warning::Not in the log after $2 tries: $1"
}
# Twitch draws the page first and fills it after that.
page() { ready "Page drawn" 30; sleep "${1:-5}"; }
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
see() { for _ in 1 2 3 4 5 6; do if find_text "$1" >/dev/null; then echo "Shown: $1"; return 0; fi; if [ -s ui.xml ]; then bash tests/launcher-message.sh ui.xml; fi; sleep 2; done; return 1; }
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

settings() { adb shell am start -W -a app.onlylive.SETTINGS -n "$main"; see "Done"; }

app_part() {
    step="install $previous_version"
    adb install --no-streaming "$previous"
    installed "$previous_version"
    start -n "$main"
    page 1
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
    page; picture 01-home

    step="settings"
    settings; picture 02-settings
    adb shell input swipe 540 1700 540 500 400; sleep 1; picture 03-settings-below
    step="loading screen"
    adb shell am force-stop app.onlylive
    adb shell "am start -n $main; for n in 1 2 3 4 5; do screencap -p /sdcard/loading-\$n.png; done"
    for n in 1 2 3 4 5; do adb pull "/sdcard/loading-$n.png" "device-results/01a-loading-$n.png" >/dev/null; done
    settings
    adb shell input swipe 540 1700 540 500 400; sleep 1
    step="what's new"
    tap "What's new"; see "Save to Downloads puts the report"; picture 04-whats-new
    adb shell input keyevent 4; sleep 1
    adb shell am force-stop app.onlylive
    step="problem report"
    adb shell 'rm -f /sdcard/Download/OnlyLive-report-*'
    settings; tap "Report a problem"; see "Save to Downloads"; picture 04a-report
    # The long text starts closed.
    if find_text "Log, newest last" >/dev/null; then echo "The report is open already"; return 1; fi
    tap "What is in the report"; see "Log, newest last"; picture 04b-report-open
    adb shell am force-stop app.onlylive
    settings; tap "Report a problem"; see "What went wrong"
    tap "What went wrong"; adb shell input text "TypedByTheTest"; sleep 1; picture 04c-report-typed
    tap "Save to Downloads"; sleep 2; picture 04d-report-saved
    adb shell 'cat /sdcard/Download/OnlyLive-report-*.txt' | tr -d '\r' > report.txt
    head -12 report.txt
    grep -F "TypedByTheTest" report.txt; grep -F "OnlyLive $version" report.txt; grep -F "Log, newest last:" report.txt
    test "$(sed '1,/Log, newest last:/d' report.txt | grep -c .)" -gt 3
    adb shell 'rm -f /sdcard/Download/OnlyLive-report-*'
    adb shell am force-stop app.onlylive
    step="sleep timer"
    adb shell am start -W -a app.onlylive.SLEEP -n "$main"; see "Sleep timer"; picture 05-sleep-timer
    adb shell am force-stop app.onlylive

    step="language"
    settings; tap "More settings"; tap "Language"; picture 05a-languages; tap "Português (Portugal)"
    see "Mais definições"; picture 05b-portuguese
    tap "Same as Twitch" || tap "Idioma"; tap "العربية"; sleep 1; picture 05c-arabic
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
}

# Twitch decides what it shows, so these are only looked at.
stream() {
    start -a app.onlylive.HOME -n "$main"
    page 8; picture 08-home
    # The circle under the finger, and until the page is there again.
    adb shell "input swipe 540 700 540 1500 1500 & sleep 1.3; screencap -p /sdcard/pull.png; wait; sleep 0.3; screencap -p /sdcard/turning.png"
    adb pull /sdcard/pull.png device-results/08e-pull.png >/dev/null; adb pull /sdcard/turning.png device-results/08f-turning.png >/dev/null
    page 8; picture 08g-refreshed
    adb shell input tap 240 630
    ready "Video of" 25; sleep 4; picture 09-stream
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
# Leaving a stream and coming back to it. Also only looked at.
# Pictures one after the other, as fast as the emulator can.
moving() {
    adb shell "$2 & for n in \$(seq 1 16); do screencap -p /sdcard/$1-\$n.png; done; wait"
    for n in $(seq 1 16); do adb pull "/sdcard/$1-$n.png" "device-results/$1-$n.png" >/dev/null; done
}
sound() { echo "$1: $(adb shell dumpsys audio | grep -c 'state:started') sounds started"; }
playing() { adb shell dumpsys audio | grep 'state:started' >/dev/null; }
mini() {
    # Nothing here means anything without a stream. Twitch's page sometimes never fills after a first start.
    for try in 1 2 3; do
        start -a app.onlylive.HOME -n "$main"
        page 15
        moving 17-opening "input tap 240 630"
        ready "Video of" 25
        if adb logcat -d -s OnlyLive:I | grep -F "Video of"; then break; fi
        picture "17-no-stream-$try"
        if [ "$try" = 3 ]; then echo "No stream opened"; return 1; fi
        adb shell am force-stop app.onlylive
    done
    sleep 4; sound "Stream"
    moving 17-closing "input keyevent 4"; sleep 4; picture 18-mini-after-back; sound "Mini player"
    sleep 6; picture 19-mini-later
    # The middle of the small player.
    adb shell input tap 780 1950; sleep 14; picture 20-opened-again; sound "Opened again"
    adb shell input swipe 540 350 540 1300 500; sleep 4; picture 21-mini-after-pull; sound "Mini player"
    moving 22-swipe "input swipe 700 1950 1060 1950 200"; sleep 3; picture 22-mini-closed; sound "Closed"
    if playing; then
        # Sixteen pictures at the same time can slow the finger down. Alone it has to work.
        echo "::warning::The small player stayed after a swipe while pictures were taken"
        adb shell input swipe 700 1950 1060 1950 200; sleep 4; picture 22-mini-closed-again
        if playing; then echo "The small player does not close with a swipe"; return 1; fi
    fi
    step="less data in the background"
    adb shell input tap 240 630; sleep 12; adb shell input keyevent 4; sleep 4
    # Not with the home button: in the small window the picture is still looked at.
    adb logcat -c; adb shell input keyevent 223; sleep 5; sound "Screen off"
    wait_for_log "In the background, streams take less data"; sleep 3; sound "With less data"
    adb shell input keyevent 224; adb shell wm dismiss-keyguard; sleep 1
    adb shell am start -W -n "$main"; sleep 4; picture 22a-back-in-app
    adb shell am force-stop app.onlylive
    step="mini player on the left"
    settings; tap "More settings"; tap "Mini player on the left"; picture 22b-left-setting
    adb shell am force-stop app.onlylive
    start -a app.onlylive.HOME -n "$main"
    page 8
    adb shell input tap 240 630; sleep 15; adb shell input keyevent 4; sleep 4; picture 22c-mini-left
    adb shell am force-stop app.onlylive
    step="audio only"
    settings; tap "More settings"; tap "Audio only"; picture 23-audio-setting
    adb shell am force-stop app.onlylive
    start -a app.onlylive.HOME -n "$main"
    page 8
    adb shell input tap 240 630; sleep 15; picture 24-audio-only; sound "Audio only"
    # The first tap shows the controls.
    sleep 5; adb shell "input tap 1015 350; sleep 1; input tap 1015 350"; sleep 4; picture 25-player-options
    adb shell input keyevent 4; sleep 3; picture 26-audio-mini; sound "Audio only, mini player"
    sleep 4; playing || { picture 26-audio-mini-silent; echo "The small player stopped after a menu was open"; return 1; }
    adb logcat -d -s OnlyLive | grep -vF "Started extension" || true
}
# The way to the settings through Twitch's own profile page.
profile() {
    start -a app.onlylive.HOME -n "$main"; page
    adb shell input tap 890 2240; sleep 5; picture 08a-profile
    if find_text "Open App" >/dev/null; then echo "::warning::Twitch still shows Open App"; fi
    tap "Open settings"; picture 08b-profile-menu
    find_text "OnlyLive settings" || { echo "Not readable, but on the screen there is:"; grep -oE '(text|content-desc)="[^"]+"' ui.xml | sort -u; } || true
    # The first row below the switch of the menu.
    adb shell input tap 300 1780; sleep 3; picture 08c-from-profile
    see "Done"
}

first_start() {
    step="install $version"
    adb install --no-streaming "$apk"
    installed "$version"
    adb shell am start -W -n "$main"
    step="first-run popup"
    # It comes with the first page, which can take a slow emulator most of a minute.
    ready "Page drawn" 90
    see "Enable links"; tap "Later"
    adb shell am force-stop app.onlylive
}
mini_part() {
    # The emulator starts with movement switched off, and pages respect that.
    for scale in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global "$scale" 1; done
    first_start
    step="mini player and audio only"
    mini
    adb shell am force-stop app.onlylive
}
# Twitch's site for computers and the way back.
desktop() {
    settings; tap "More settings"; adb logcat -c; tap "Desktop site"; wait_for_log "Uses the desktop site"; picture 30-desktop-setting
    adb shell am force-stop app.onlylive
    start -a app.onlylive.HOME -n "$main"; page 12; picture 31-desktop-home
    # The gear, left of the picture of the account: below Twitch's message about cookies, or at the top without it.
    adb shell input tap 1009 354; sleep 4
    if ! find_text "More settings" >/dev/null; then adb shell input tap 1009 165; sleep 4; fi
    picture 32-desktop-gear; see "More settings"
    adb shell am force-stop app.onlylive
    start -a android.intent.action.VIEW -d "https://m.twitch.tv/monstercat" -p app.onlylive; page 15; picture 33-desktop-stream
    settings; tap "More settings"; adb logcat -c; tap "Desktop site"; wait_for_log "Uses the mobile site"
    adb shell input keyevent 4; sleep 1; adb shell input keyevent 4; sleep 12; picture 34-mobile-again
}
twitch_part() {
    first_start
    step="colors and quality"
    settings; tap "More settings"; tap "Highest quality on Wi-Fi"; tap "480p"; sleep 1
    tap "Black theme"; tap "Accent color"; picture 06-colors; tap "Green"; sleep 1
    picture 07-more-settings
    adb shell am force-stop app.onlylive

    step="settings from the profile page"
    profile
    adb shell am force-stop app.onlylive
    step="search"
    start -a android.intent.action.VIEW -d "https://m.twitch.tv/search?term=chess" -p app.onlylive; page 6; picture 08d-search
    adb shell am force-stop app.onlylive
    step="stream"
    stream
    adb shell am force-stop app.onlylive
    step="desktop site"
    desktop
    adb shell am force-stop app.onlylive
}

"${part}_part"

step="no crash or freeze of OnlyLive"
sleep 2
if grep -aE "ANR in (Window\{[^}]* )?(ActivityRecord\{[^}]* )?app\.onlylive|Process: app\.onlylive" device-results/logcat.txt; then exit 1; fi
grep -aE "OnlyLive|GeckoConsole.*onlylive" device-results/logcat.txt | tail -60 || true
echo "PASS: the $part part on a device"
