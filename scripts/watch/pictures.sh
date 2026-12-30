#!/usr/bin/env bash
# Opens the built watch app in the simulator on each made-up day (targets/watch/Demo.swift) and takes a picture.
# Sizes: `SIZES="40mm 46mm 49mm"`. Days: `DAYS="both lift"`.
set -uo pipefail
cd "$(dirname "$0")/../.."
out="$PWD/build/watch/out"
app="$PWD/build/watch/products/Debug-watchsimulator/ZealWatch.app"
id=com.kodycountryman.zealplus.watchkitapp
days=${DAYS:-"both lift run walk repeats rest first stale set resting count"}
mkdir -p "$out"
missing=0

for size in ${SIZES:-40mm 46mm 49mm}; do
  watch=$(xcrun simctl list devices available | grep "Apple Watch" | grep "$size" | tail -1 | grep -oE "[0-9A-F-]{36}")
  if [ -z "$watch" ]; then echo "No $size watch here"; missing=1; continue; fi
  xcrun simctl boot "$watch"
  xcrun simctl bootstatus "$watch" -b > /dev/null
  xcrun simctl install "$watch" "$app" || exit 1
  xcrun simctl privacy "$watch" grant location "$id" || true
  for day in $days; do
    xcrun simctl launch --terminate-running-process "$watch" "$id" -demo "$day" || missing=1
    sleep 6
    xcrun simctl io "$watch" screenshot "$out/$size-$day.png" > /dev/null 2>&1 || missing=1
    xcrun simctl spawn "$watch" launchctl list | grep -q "$id" || { echo "$size $day: the app is not running any more"; missing=1; }
  done
  xcrun simctl shutdown "$watch"
done
find ~/Library/Logs/DiagnosticReports -name "ZealWatch*" -exec cp {} "$out/" \; 2>/dev/null
exit $missing
