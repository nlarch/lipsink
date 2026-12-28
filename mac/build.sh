#!/bin/sh
# Builds dist/LipSink.app with the Command Line Tools only (no Xcode project).
set -e
cd "$(dirname "$0")"; V=$(sed -n 's/.*"version": "\(.*\)".*/\1/p' ../ext/manifest.json | head -1); A=../dist/LipSink.app
rm -rf "$A"; mkdir -p "$A/Contents/MacOS" "$A/Contents/Resources/icon.iconset"
B=$(mktemp -d); for a in ${ARCHS:-$(uname -m)}; do swiftc -O -swift-version 5 -target "$a-apple-macosx14.0" Sources/*.swift -o "$B/$a"; done
lipo -create "$B"/* -output "$A/Contents/MacOS/LipSink"; rm -r "$B"
cp Resources/test.mp4 "$A/Contents/Resources/"
for s in 16 32 128 256; do sips -z $s $s Resources/icon.png --out "$A/Contents/Resources/icon.iconset/icon_${s}x${s}.png" >/dev/null; done
iconutil -c icns "$A/Contents/Resources/icon.iconset" -o "$A/Contents/Resources/icon.icns"; rm -r "$A/Contents/Resources/icon.iconset"
cat > "$A/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>io.github.nlarch.lipsink</string><key>CFBundleName</key><string>LipSink</string><key>CFBundleExecutable</key><string>LipSink</string>
<key>CFBundleIconFile</key><string>icon</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>$V</string><key>CFBundleVersion</key><string>$V</string>
<key>LSMinimumSystemVersion</key><string>14.0</string><key>LSUIElement</key><true/>
<key>NSMicrophoneUsageDescription</key><string>LipSink listens to 8 test beeps to measure how late your speaker is. Nothing is recorded or sent.</string>
</dict></plist>
P
codesign --force --sign - "$A" 2>/dev/null; echo "built dist/LipSink.app $V"
