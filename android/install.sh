#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
if [ "$#" != 2 ]; then echo 'Use bash android/install.sh SERIAL customer|runner';exit 2;fi
case "$2" in customer|runner) ;; *) exit 2;; esac
adb="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"
"$adb" -s "$1" reverse tcp:4173 tcp:4173
"$adb" -s "$1" install -r "$2.apk"
"$adb" -s "$1" shell am start -n "local.handhelp.$2/local.handhelp.Main"
