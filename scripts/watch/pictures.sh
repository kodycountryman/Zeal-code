#!/usr/bin/env bash
# Opens the built watch app in the simulator on each made-up day (targets/watch/Demo.swift) and takes a picture.
#   SIZES="40mm 46mm 49mm"   which watches
#   DAYS="both lift"         which moments, all of them when left out
#   CORNERS=1                one see-through picture per watch, cut to the shape of its glass, for measuring the ring
#   TEXT=1                   also prints the pictures into the log, for reading them where the artifact can't be downloaded
set -uo pipefail
cd "$(dirname "$0")/../.."
out="$PWD/build/watch/out"
app="$PWD/build/watch/products/Debug-watchsimulator/ZealWatch.app"
id=com.kodycountryman.zealplus.watchkitapp
days=${DAYS:-"both lift run walk repeats rest first stale liftready runready health set count resting mid hold last list controls liftdone gps going miles heart mile running walking rep runcontrols paused treadmill rundone"}
mkdir -p "$out"
missing=0

shoot() { # watch, file name, extra
  xcrun simctl io "$1" screenshot ${3:-} "$out/$2.png" > /dev/null 2>&1 || { missing=1; return; }
  if [ "${TEXT:-}" = 1 ]; then
    echo "PICTURE $2.png"
    base64 -b 4000 -i "$out/$2.png"
    echo "PICTURE END"
  fi
}

for size in ${SIZES:-40mm 46mm 49mm}; do
  watch=$(xcrun simctl list devices available | grep "Apple Watch" | grep "$size" | tail -1 | grep -oE "[0-9A-F-]{36}")
  if [ -z "$watch" ]; then
    # An older watch: made here.
    kind=$(xcrun simctl list devicetypes | grep "Apple Watch" | grep "$size" | tail -1 | grep -oE "com\.apple[^)]*")
    system=$(xcrun simctl list runtimes available | grep watchOS | tail -1 | grep -oE "com\.apple[^ ]*")
    watch=$(xcrun simctl create "Zeal $size" "$kind" "$system")
  fi
  if [ -z "$watch" ]; then echo "No $size watch here"; missing=1; continue; fi
  xcrun simctl boot "$watch"
  xcrun simctl bootstatus "$watch" -b > /dev/null
  if [ "${CORNERS:-}" = 1 ]; then
    shoot "$watch" "$size-corners" --mask=alpha
  fi
  if [ "$days" != none ]; then
    xcrun simctl install "$watch" "$app" || exit 1
    xcrun simctl privacy "$watch" grant location "$id" || true
    # The first opening is slow, so it isn't one of the pictures.
    xcrun simctl launch "$watch" "$id" -demo both > /dev/null; sleep 12
    for day in $days; do
      xcrun simctl launch --terminate-running-process "$watch" "$id" -demo "$day" > /dev/null || missing=1
      case $day in
        mile) sleep 14 ;;
        going|miles|heart|running|walking|rep|runcontrols|paused|treadmill|rundone) sleep 12 ;;
        count) sleep 9 ;;
        set|resting|mid|hold|last|list|controls|liftdone) sleep 7 ;;
        *) sleep 3 ;;
      esac
      shoot "$watch" "$size-$day"
      running=$(xcrun simctl spawn "$watch" launchctl list)
      case "$running" in *"$id"*) ;; *) echo "$size $day: the app is not running any more"; missing=1 ;; esac
    done
  fi
  xcrun simctl shutdown "$watch"
done
find ~/Library/Logs/DiagnosticReports -name "ZealWatch*" -exec cp {} "$out/" \; 2>/dev/null

exit $missing
