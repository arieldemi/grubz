# GRUBZ Console for iOS

A lightweight SwiftUI container for the production GRUBZ Console. It deliberately reuses the existing responsive web console and Firebase session so web and iOS always expose the same operational features.

## Requirements

- Xcode 16 or later
- iOS 17 or later
- An Apple Development team selected in **Signing & Capabilities**

## Run

1. Open `GRUBZConsole.xcodeproj` in Xcode.
2. Select the `GRUBZConsole` target and choose your Development Team.
3. Choose an iPhone simulator or connected iPhone and press Run.

The app loads `https://www.grubz.gr/console/`. Authentication is handled by the existing Firebase email/password form and remains stored in the app's persistent WebKit data store.

## Release checklist

- Replace the placeholder bundle identifier if the Apple Developer account uses another identifier.
- Confirm the production console URL and Firebase authorized domains.
- Complete App Store privacy answers based on all data handled by the web console; the bundled privacy manifest only declares native app behavior.
- Add screenshots, support URL, privacy-policy URL, and App Store metadata.
- Test login, file/image uploads, downloads, external links, Google Sheets authorization, and courier flows on a physical device.
