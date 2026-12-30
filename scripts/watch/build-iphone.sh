#!/usr/bin/env bash
# Builds the iPhone app for the simulator with the watch app inside it. Run after `npx expo prebuild -p ios`.
# A release build, so it also covers the code the watch app only has outside debug builds.
set -uo pipefail
cd "$(dirname "$0")/../.."
out="$PWD/build/iphone/out"
mkdir -p "$out"

workspace=$(ls -d ios/*.xcworkspace | head -1)
scheme=$(basename "$workspace" .xcworkspace)
# Fun Mode has a few long sums that Swift gives up on when a machine is slow or busy. More room, same code.
room='-Xfrontend -solver-expression-time-threshold=1800 -Xfrontend -solver-scope-threshold=50000000 -Xfrontend -solver-memory-threshold -Xfrontend 3000000000'

# A minute's check first: the settings are ones this Swift knows, and those sums get through with them.
own=$(grep -L ExpoModulesCore modules/zeal-fun/ios/*.swift)
date +%T
xcrun --sdk iphonesimulator swiftc -typecheck -swift-version 5 -target "$(uname -m)-apple-ios16.2-simulator" $room $own 2>&1 | grep -E "error|unknown" | tee "$out/errors.txt"
date +%T
if [ -s "$out/errors.txt" ]; then exit 1; fi

xcodebuild -workspace "$workspace" -scheme "$scheme" -configuration Release \
  -destination 'generic/platform=iOS Simulator' ARCHS="$(uname -m)" ONLY_ACTIVE_ARCH=NO \
  -derivedDataPath "$PWD/build/iphone/data" \
  -IDEBuildingContinueBuildingAfterErrors=YES OTHER_SWIFT_FLAGS="\$(inherited) $room" \
  CODE_SIGN_IDENTITY=- CODE_SIGNING_REQUIRED=NO DEVELOPMENT_TEAM= \
  build > "$out/build.log" 2>&1
result=$?

grep -E "error: " "$out/build.log" | sed "s#$PWD/##g" | sort -u | tee "$out/errors.txt"
echo "--- warnings in our own files"
grep "warning: " "$out/build.log" | grep -E "targets/watch|zeal-watch-link" | sed "s#$PWD/##g" | sort -u | head -60
if [ $result -ne 0 ]; then
  echo "--- end of the log"
  tail -60 "$out/build.log"
else
  find build/iphone/data/Build/Products -maxdepth 5 -name "*.app" -o -maxdepth 5 -name "*.appex"
fi
exit $result
