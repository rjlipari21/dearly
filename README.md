# Dearly — On-Device AI Text Generator for Your Wife

**Dearly** is a privacy-first cross-platform mobile app built with **React Native / Expo (SDK 58)** that uses your phone's built-in AI engine — **Apple Intelligence (`FoundationModels`)** on iOS and **Gemini Nano (`ML Kit GenAI Prompt API`)** on Android — to craft genuinely unique, heartfelt texts for your wife without sending a single personal detail to the cloud.

## Key Features

- **Native On-Device AI Bridge (`modules/device-ai`)**
  - **iOS (iOS 26+)**: Uses Apple's `FoundationModels` framework (`SystemLanguageModel.default` & `LanguageModelSession`) running locally on Apple Silicon Neural Engine.
  - **Android (API 26+)**: Uses Google's ML Kit GenAI Prompt API (`com.google.mlkit:genai-prompt:1.0.0`) backed by Gemini Nano & Android AICore, including on-device model download progress and warmup.
  - **Smart Offline Fallback**: Automatically detects Chrome Built-in AI on desktop web or falls back to an offline Local Craft Engine in Expo Go, simulators, or older phones.
- **Occasion & Tone Studio**: 8 occasions (*Good Morning, Thinking of You, Romantic, Make Her Laugh, Flirty, Support & Hype, Date Night, Olive Branch*), 6 tones, 3 message lengths, and optional "What's happening today?" context notes.
- **Personalization Vault**: Store her name, pet names, inside jokes, shared memories, favorites, quirks, and milestones strictly on-device. Dearly automatically rotates least-recently-used details into prompts so messages stay fresh.
- **Uniqueness Tracker**: Scores every generated candidate against all past messages using bigram/trigram Jaccard overlap, content-word cosine similarity, and opening-phrase collision checks. If a draft is too close to an earlier note, Dearly automatically retries with higher temperature and a new creative angle.
- **One-Tap Delivery**: Launch pre-filled **Messages (SMS)**, **WhatsApp**, native **Share**, or **Copy to Clipboard** in a single tap — automatically logging sent notes to the Uniqueness Tracker.
- **Daily Nudge Reminders**: Schedule recurring weekly local notifications via `expo-notifications` with customizable times and active days.

## Getting Started

```bash
npm install
npm test          # Run uniqueness, prompt builder, and generator tests
npm run typecheck # Verify TypeScript
npm run web       # Preview mobile UI in browser
```

## Building with Native On-Device AI (Apple Intelligence & Gemini Nano)

Because Expo Go cannot bundle custom Swift/Kotlin native modules, run an Expo Development Build (`expo prebuild` or EAS Build) to activate `modules/device-ai` on physical devices:

```bash
# Generate native iOS & Android projects with the DeviceAI Expo module auto-linked
npx expo prebuild

# Run on iOS 26+ device with Apple Intelligence enabled (requires macOS + Xcode 26.4+)
npx expo run:ios --device

# Run on Gemini Nano-capable Android device (Pixel 9/10/11, Galaxy S25/S26, etc.)
npx expo run:android --device
```
