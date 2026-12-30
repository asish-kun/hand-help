#!/bin/bash
set -eu
cd "$(dirname "$0")"
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export JAVA_HOME="${JAVA_HOME:-$sdk/jdk-17.0.2.jdk/Contents/Home}"
export PATH="$JAVA_HOME/bin:$sdk/build-tools/36.0.0:$PATH"
jar="$sdk/platforms/android-36/android.jar"
mkdir -p build/classes build/dex
javac --release 11 -cp "$jar" -d build/classes android/Main.java
d8 --min-api 30 --lib "$jar" --output build/dex build/classes/local/handhelp/*.class
if [ ! -f build/demo.jks ]; then
 keytool -genkeypair -keystore build/demo.jks -storepass android -keypass android -alias localdemo -keyalg RSA -validity 365 -dname CN=HandHelpLocal
fi
case "${1:-all}" in
 all) roles="customer runner" ;;
 customer|runner) roles="$1" ;;
 *) echo "Expected customer, runner or all"; exit 2 ;;
esac
for role in $roles; do
 aapt package -f -M "apps/$role/AndroidManifest.xml" -I "$jar" -F build/base.apk
 (cd build/dex && aapt add ../base.apk classes.dex)
 zipalign -f 4 build/base.apk build/aligned.apk
 apksigner sign --ks build/demo.jks --ks-pass pass:android --out "$role.apk" build/aligned.apk
 apksigner verify --verbose "$role.apk"
 aapt dump permissions "$role.apk"
done
if [[ -f customer.apk && -f runner.apk ]]; then shasum -a 256 customer.apk runner.apk > SHA256SUMS; fi
