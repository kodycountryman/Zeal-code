#!/usr/bin/env bash
# Builds the watch app and its watch face piece for the simulator, without the iPhone app. Run after
# `npx expo prebuild -p ios --no-install`. Errors end up in build/watch/out/errors.txt.
set -uo pipefail
cd "$(dirname "$0")/../.."
out="$PWD/build/watch/out"
mkdir -p "$out"

project=$(ls -d ios/*.xcodeproj | head -1)
xcodebuild -project "$project" -list | tee "$out/targets.txt"

xcodebuild -project "$project" -target ZealWatch -configuration Debug \
  -sdk watchsimulator ARCHS="$(uname -m)" ONLY_ACTIVE_ARCH=NO \
  SYMROOT="$PWD/build/watch/products" OBJROOT="$PWD/build/watch/objects" \
  CODE_SIGN_IDENTITY=- CODE_SIGNING_REQUIRED=NO DEVELOPMENT_TEAM= \
  build > "$out/build.log" 2>&1
result=$?

grep -E "(error|warning): " "$out/build.log" | sed "s#$PWD/##g" | sort -u > "$out/problems.txt"
grep "error: " "$out/problems.txt" | tee "$out/errors.txt"
echo "--- warnings in our own files"
grep "warning: " "$out/problems.txt" | grep "targets/watch" | head -60
if [ $result -ne 0 ]; then
  echo "--- end of the log"
  tail -60 "$out/build.log"
fi
exit $result
