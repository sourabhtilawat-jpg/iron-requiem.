# Iron Requiem — WWII FPS

A World War II first-person shooter for **Android**, **Windows** and the **web**. It's built with Three.js and packaged with Capacitor (Android) and Electron (Windows).

## Mission 1: Dawn at Omaha
Storm Omaha Beach, clear the trench line and destroy the MG42 bunker.

## How builds work (no PC needed)
Every push to `main` triggers GitHub Actions (the **Actions** tab), which builds:
- **IronRequiem-Android**: an installable `.apk` for testing on your phone (plus an `.aab` for Google Play once signing is set up)
- **IronRequiem-Windows**: a Windows installer `.exe` and a portable `.exe`
- **Web version**: deployed to GitHub Pages

Download the files from the latest workflow run → **Artifacts**.

## Realistic characters
Put rigged GLB character models in `public/models/`:
- `us_soldier.glb`: American soldier
- `axis_soldier.glb`: German soldier

Include animations named `Idle` and `Run` (Walk is optional). The game loads them automatically. Without them it falls back to simple placeholder soldiers.

## Publishing on Google Play
1. Create a Google Play developer account ($25 one-time).
2. Add these repository secrets (Settings → Secrets → Actions): `KEYSTORE_B64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`.
3. Upload the generated `.aab` in the Play Console.

## Local development (optional)
```
npm install
npm run dev
```

## Ads (Google AdMob, Android only)
- Code: `src/ads.js`. Does nothing on web or Electron. On Android: a bottom banner on menu screens (hidden while playing) and an interstitial after a completed mission (at most one every 4 minutes, none in the first 2 minutes).
- App ID `ca-app-pub-8777673532212285~2720829694` is written into `AndroidManifest.xml` by `tools/android-fullscreen.cjs` (override with the `ADMOB_APP_ID` env var). Banner unit is live; the interstitial unit is still Google's test ID until the real one is added in `src/ads.js`.
- Before publishing with ads: Play Console "Contains ads" = yes, update the data safety form (advertising ID), keep the privacy policy in sync. A "Privacy options" button for EEA users is still to be added.
