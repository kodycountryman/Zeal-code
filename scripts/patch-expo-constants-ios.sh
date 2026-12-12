#!/usr/bin/env bash
# Quotes $PROJECT_DIR in expo-constants' iOS script so a project path with a
# space ("zeal+ Code") builds. Runs on every install via "postinstall".
set -euo pipefail

SCRIPT_PATH="node_modules/expo-constants/scripts/get-app-config-ios.sh"

if [[ ! -f "$SCRIPT_PATH" ]]; then
  exit 0
fi

perl -pi -e 's/^PROJECT_DIR_BASENAME=.*/PROJECT_DIR_BASENAME=\$(basename "\$PROJECT_DIR")/' "$SCRIPT_PATH"
