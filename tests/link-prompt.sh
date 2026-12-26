#!/usr/bin/env bash
set -euo pipefail

dump_ui() {
    for attempt in $(seq 1 5); do
        if adb shell uiautomator dump /sdcard/onlylive-test.xml >/dev/null 2>&1 &&
           adb pull /sdcard/onlylive-test.xml prompt-ui.xml >/dev/null 2>&1; then
            return 0
        fi
        sleep 2
    done
    echo "Could not capture Android UI" >&2
    return 1
}

# The popup comes with the page. On a slow emulator Android may first say that the launcher, not OnlyLive, does not answer.
for _ in $(seq 1 15); do
    dump_ui
    if grep -qi 'text="Open Twitch links in OnlyLive"' prompt-ui.xml; then break; fi
    bash tests/launcher-message.sh prompt-ui.xml
    sleep 2
done
# Android restarts the screen when the text weight changes. The popup has to come back with the new screen.
adb shell settings put secure font_weight_adjustment 300
sleep 4
adb shell settings put secure font_weight_adjustment 0
sleep 4
echo "Screens started: $(adb logcat -d -b events | grep -cE 'wm_on_create_called.*app.onlylive' || true)"
for _ in $(seq 1 5); do
    dump_ui
    if grep -qi 'text="Open Twitch links in OnlyLive"' prompt-ui.xml; then break; fi
    sleep 2
done
python3 - <<'PY' > prompt-button.txt
import re
import xml.etree.ElementTree as ET
nodes = list(ET.parse("prompt-ui.xml").iter("node"))
assert any(n.get("text", "").lower() == "open twitch links in onlylive" for n in nodes), "First-run link popup is missing"
button = next(n for n in nodes if n.get("text", "").lower() == "enable links")
x1, y1, x2, y2 = map(int, re.findall(r"\d+", button.get("bounds")))
print((x1+x2)//2, (y1+y2)//2)
PY
read -r x y < prompt-button.txt
adb shell input tap "$x" "$y"
sleep 3
adb shell dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity' | tee resumed-settings.txt
grep -F 'com.android.settings' resumed-settings.txt
dump_ui
python3 - <<'PY'
import xml.etree.ElementTree as ET
texts = [n.get("text", "").lower() for n in ET.parse("prompt-ui.xml").iter("node")]
assert any("open by default" in t or "open supported links" in t for t in texts), "Expected Android Open by default screen"
print("PASS: Enable links leads directly to Android link settings")
PY
adb shell input keyevent 4
adb shell am force-stop app.onlylive
adb logcat -c
adb shell am start -W -n app.onlylive/app.onlylive.MainActivity
sleep 3
dump_ui
python3 - <<'PY'
import xml.etree.ElementTree as ET
texts = [n.get("text", "").lower() for n in ET.parse("prompt-ui.xml").iter("node")]
assert "open twitch links in onlylive" not in texts, "Popup repeated after restart"
print("PASS: first-run popup does not repeat")
PY
