# E.L.L.A. Native App — Setup Guide

Tony Stark's AI, now on your phone.

---

## What You Need

| Tool | Install |
|---|---|
| Node.js 18+ | https://nodejs.org |
| Expo CLI | `npm install -g expo-cli eas-cli` |
| Android Studio | For Android builds |
| Xcode (Mac only) | For iOS builds |
| Gemini API Key | https://aistudio.google.com |

---

## Step 1 — Install dependencies

```bash
cd ella-native
npm install
```

---

## Step 2 — Add your Gemini API key

Open `src/geminiService.js` and paste your key:

```js
const API_KEY = 'YOUR_GEMINI_API_KEY_HERE';
```

---

## Step 3 — Prebuild (required once for native modules)

```bash
npx expo prebuild
```

This generates the native `android/` and `ios/` folders.

---

## Step 4 — Run on your device

**Android** (connect phone via USB with Developer Mode on):
```bash
npx expo run:android
```

**iOS** (Mac + Xcode required):
```bash
npx expo run:ios
```

---

## Build a standalone APK (Android, no USB needed)

1. Create a free account at https://expo.dev
2. Log in: `eas login`
3. Configure: `eas build:configure`
4. Build APK: `eas build --platform android --profile preview`
5. Download the `.apk` from your Expo dashboard and install it on your phone

---

## What ELLA Can Do

| Capability | How to ask |
|---|---|
| ✅ Voice commands | Hold 🎤, speak, release |
| ✅ ELLA speaks responses | Automatic |
| ✅ Read your contacts | "Show me my contacts" |
| ✅ Search a contact | "Find John in my contacts" |
| ✅ Make a phone call | "Call Mom" |
| ✅ Send SMS | "Text John: I'm on my way" |
| ✅ WhatsApp message | "WhatsApp Sarah: running late" |
| ✅ WhatsApp call | "WhatsApp call Dad" |
| ✅ Your location | "Where am I?" |
| ✅ Open Maps | "Navigate to the nearest pharmacy" |
| ✅ Battery status | "What's my battery level?" |
| ✅ Device info | "System vitals" |
| ✅ View calendar | "What's on my calendar?" |
| ✅ Add calendar event | "Schedule a meeting tomorrow at 2pm" |
| ✅ Web search | "Search for latest news" |
| ✅ Send email | "Email boss@work.com about the report" |
| ✅ Open any URL | "Open youtube.com" |

---

## What ELLA Cannot Do (and why)

| Feature | Reason |
|---|---|
| ❌ Read WhatsApp chats | End-to-end encrypted. No API exists. Even Google can't do this. |
| ❌ Read other apps' data | OS sandboxing — all apps are isolated by Android/iOS |
| ❌ Read Instagram / Telegram DMs | Same — private, sandboxed, no official API |

These are **operating system hard limits** — not code limitations.  
No app on any platform can bypass them.

---

## Permissions Requested

| Permission | Used for |
|---|---|
| Contacts | Calling and messaging people by name |
| Microphone | Voice commands |
| Location | "Where am I", navigation |
| SMS | Sending text messages |
| Phone | Making calls |
| Calendar | Viewing and adding events |

All permissions are requested in-app when first needed.  
You can deny any permission — ELLA will gracefully report it.

---

## Troubleshooting

**"expo prebuild" fails** — Make sure you ran `npm install` first.

**Android build errors** — Open Android Studio, sync Gradle, rebuild.

**iOS build errors** — Open Xcode, sign with your Apple ID under Signing & Capabilities.

**Voice not working** — Make sure microphone permission was granted in phone Settings.

**ELLA not responding** — Check your Gemini API key in `src/geminiService.js`.

---

*E.L.L.A. v8.0.0 — Serving Emmy Wrld*
