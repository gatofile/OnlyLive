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
    python3 - <<'PY' > launcher-button.txt
import re
import xml.etree.ElementTree as ET
nodes = list(ET.parse("prompt-ui.xml").iter("node"))
says = " ".join(n.get("text", "") for n in nodes)
if re.search(r"launcher\b.{0,20}(isn.t responding|keeps stopping)", says, re.I):
    for n in nodes:
        if n.get("text", "").lower() in ("wait", "close app"):
            a, b, c, d = map(int, re.findall(r"\d+", n.get("bounds")))
            print((a + c) // 2, (b + d) // 2)
            break
PY
    if read -r x y < launcher-button.txt; then echo "Closing the message about the launcher"; adb shell input tap "$x" "$y"; fi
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
