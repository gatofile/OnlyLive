#!/usr/bin/env bash
# On a slow emulator Android may say that its launcher does not answer, above the app. This closes that message, and no
# other: one about OnlyLive has to fail the test. tests/launcher-message.sh DUMP_OF_THE_SCREEN
set -euo pipefail
at=$(python3 - "$1" <<'PY'
import re, sys
import xml.etree.ElementTree as ET
nodes = list(ET.parse(sys.argv[1]).iter("node"))
if any(re.fullmatch(r"(Pixel )?Launcher (isn.t responding|keeps stopping)", n.get("text", "")) for n in nodes):
    for n in nodes:
        if n.get("text", "") in ("Wait", "Close app"):
            a, b, c, d = map(int, re.findall(r"\d+", n.get("bounds")))
            print((a + c) // 2, (b + d) // 2)
            break
PY
)
if [ -n "$at" ]; then
    echo "Closing the message about the launcher"
    adb shell input tap $at
    sleep 1
fi
