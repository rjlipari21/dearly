# Happy Wife, Happy Life — Google Play Store Launch Kit

**Package ID:** `com.rjlipari21.dearly`  
**Initial Target Track:** Internal Testing (`internal`)  
**Version:** `1.0.0` (`versionCode: 1`)

---

## 1. Store Listing Copy (Ready to Paste)

### App Name (max 30 chars)
`Happy Wife, Happy Life`

### Short Description (max 80 chars)
`Craft unique, heartfelt texts for your wife using your phone's on-device AI.`

### Full Description (max 4,000 chars)
```text
Happy Wife, Happy Life helps you send thoughtful, genuinely original texts to your wife—powered directly by your phone's built-in on-device AI engine.

Unlike generic quote apps or cloud chatbots that recycle the same clichés, Happy Wife, Happy Life keeps your memories private on your device and guarantees every note feels fresh and unmistakably yours.

WHY HAPPY WIFE, HAPPY LIFE?
• 100% On-Device AI Privacy: Uses Gemini Nano via Android AICore on supported Android devices (with an automatic offline craft engine on every other phone). No accounts, no subscriptions, and zero personal details sent to external servers.
• Personalization Vault: Save her name, pet names, inside jokes, shared memories, favorite foods, and little quirks locally. Happy Wife, Happy Life automatically rotates least-recently-used details into new messages so your texts feel personal—never repetitive.
• Built-In Uniqueness Guard: Every generated message is checked locally against your past history for phrase overlap, similarity, and repeated openings—automatically crafting a fresher angle before you ever see a repeat.
• Occasion & Tone Studio: Choose from 8 everyday moments (Good Morning, Thinking of You, Romantic, Make Her Laugh, Flirty, Support & Hype, Date Night, and Olive Branch), 6 tones, 3 lengths, and an optional "What's happening today?" note.
• One-Tap Delivery: Open a pre-filled text in Messages (SMS) or WhatsApp, share anywhere, or copy to clipboard in a single tap—automatically logging it to your Uniqueness Tracker.
• Gentle Daily Nudges: Schedule optional local reminders on the days and times you choose so busy weeks never get in the way of a quick note.

PRIVATE BY DESIGN
Your vault, profile, and message history stay exclusively on your phone. No ads. No trackers. No cloud storage.
```

### Category & Tags
- **App or game:** App
- **Category:** Lifestyle
- **Free or paid:** Free
- **Tags:** Lifestyle, Relationships, Writing, Productivity

---

## 2. Store Assets (Included in `play-store/assets/`)

| Asset | File | Spec |
| --- | --- | --- |
| App Icon | `play-store/assets/play-store-icon-512.png` | `512 × 512` PNG |
| Feature Graphic | `play-store/assets/feature-graphic-1024x500.png` | `1024 × 500` PNG |
| Phone Screenshots | `play-store/assets/screenshots/*.png` | Portrait mobile screenshots (at least 2 required) |

---

## 3. Policy & Compliance Forms (Google Play Console)

### Privacy Policy URL
Publish `docs/` via GitHub Pages (Settings → Pages → Source: `main` branch, `/docs` folder) and enter:
`https://rjlipari21.github.io/dearly/privacy-policy.html`

### Data Safety Form
- **Does your app collect or share any of the required user data types?** → **No**
- **Is all of the user data collected by your app encrypted in transit?** → N/A (no data collected)
- **Do you provide a way for users to request that their data is deleted?** → Users can delete Vault & History entries directly in-app or uninstall to erase local storage.

### App Content Declarations
- **Ads:** No, my app does not contain ads.
- **App Access:** All functionality is available without special access (no login required).
- **Content Rating (IARC):** General / Teen (no violence, no user-generated public feeds, private local messaging helper).
- **Target Audience:** 18 and over (designed for married adults).
- **AI-Generated Content Policy:** Happy Wife, Happy Life uses Android AICore / Gemini Nano locally for private personal text drafting; it does not host public feeds or generate images/audio. Note: Google's ML Kit GenAI Additional Terms of Service apply when using `com.google.mlkit:genai-prompt`.
- **News / COVID / Government / Financial / Health:** No to all.

---

## 4. Publishing Steps (Internal Testing → Closed Testing → Production)

### Option A: Direct Manual Upload (Fastest — Uses the Local `.aab`)
1. Open [Google Play Console](https://play.google.com/console) → **Create app** → enter **Happy Wife, Happy Life — Notes for Your Wife**, Default language **English (United States)**, **App**, **Free**.
2. Go to **Test and release → Testing → Internal testing → Create new release**.
3. Under **App signing**, accept **Google Play App Signing** (recommended—Google secures your final distribution key while your local upload keystore signs uploads).
4. Upload the signed bundle generated at:
   `play-store/release/dearly-v1.0.0-release.aab`
5. Add release notes (`Initial internal testing release with on-device Gemini Nano bridge, Personalization Vault, Uniqueness Tracker, and Daily Reminders.`), click **Next → Save → Publish to internal testing**.
6. Under the **Testers** tab, create an email list with your own Google account, copy the **Opt-in URL**, open it on your Android phone, and install Happy Wife, Happy Life directly from Google Play!

### Option B: One-Click Build & Publish from GitHub Actions (No Local Tools Needed)
A ready-to-run workflow is included at `.github/workflows/android-play-release.yml`:

1. Open **`https://github.com/rjlipari21/dearly/actions`** → select **Build & Publish Android (Google Play)** → click **Run workflow**.
2. **Download-only mode (`publish_to_play: false`):** Runs on GitHub's cloud runner, verifies TypeScript + unit tests, compiles the signed `.aab` with our native Gemini Nano bridge, and attaches **`dearly-android-release-aab`** right under **Artifacts** so you can download it in your browser and upload to Google Play Console.
3. **Full Auto-Publish mode (`publish_to_play: true`):** Add these 5 Repository Secrets under **Settings → Secrets and variables → Actions**:
   - `ANDROID_KEYSTORE_BASE64` — base64-encoded `.keystore` file (`base64 -w0 dearly-upload.keystore`)
   - `ANDROID_KEYSTORE_PASSWORD` — keystore password
   - `ANDROID_KEY_ALIAS` — key alias (e.g., `dearly-upload`)
   - `ANDROID_KEY_PASSWORD` — key password
   - `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` — JSON key for your Google Play Console Service Account (with Release Manager permission)
   Then run the workflow with `publish_to_play: true` and `track: internal` (or `alpha` / `production`) to upload directly to Google Play!

### Option C: Automated Cloud Build & Submit via Expo EAS (`eas.json` Already Configured)
1. Install & log into EAS CLI:
   ```bash
   npm install -g eas-cli
   eas login
   eas init
   ```
2. Create a Google Cloud Service Account linked to Google Play Console (API access → Release Manager permissions) and save its JSON key locally as `./google-play-service-account.json` (git-ignored).
3. Build & submit directly to the **Internal Testing** track:
   ```bash
   eas build --platform android --profile production
   eas submit --platform android --profile production
   ```

> **Note for New Personal Play Console Accounts:** Before promoting from Internal Testing to public **Production**, Google Play requires completing a **Closed Testing** track with at least 12 opted-in testers for 14 continuous days. Internal Testing has **no tester minimum or waiting period** and is available within minutes.

---

## 5. Upload Keystore Backup (Important!)
The local upload keystore used to sign `dearly-v1.0.0-release.aab` is stored outside git (`android/app/dearly-upload.keystore` and `android/keystore.properties`, both listed in `.gitignore`). **Back up your upload keystore and credentials to a password manager before uploading to Play Console**, as future updates uploaded manually must be signed with the same upload key (or reset through Google Play Console).
