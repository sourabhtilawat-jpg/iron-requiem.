// Google AdMob for the Android app (Capacitor). Does nothing on web or desktop.
// The interstitial still uses Google's TEST unit ID until the real one is added (see README "Ads").
import { Capacitor } from '@capacitor/core';
import {
  AdMob, BannerAdSize, BannerAdPosition,
  InterstitialAdPluginEvents, AdmobConsentStatus
} from '@capacitor-community/admob';

export const AD_IDS = {
  banner: 'ca-app-pub-8777673532212285/2624305973',       // Iron Requiem banner (Android)
  interstitial: 'ca-app-pub-3940256099942544/1033173712'  // TEST interstitial: replace with the real unit ID
};

const MIN_GAP_MS = 4 * 60 * 1000;        // at most one full-screen ad every 4 minutes
const FIRST_AD_DELAY_MS = 2 * 60 * 1000; // no full-screen ad in the first 2 minutes
const START = Date.now();

let ready = false, bannerOn = false, interReady = false, lastInter = 0;
const native = () => Capacitor.isNativePlatform();

async function prepareInterstitial() {
  try { await AdMob.prepareInterstitial({ adId: AD_IDS.interstitial }); }
  catch (e) { interReady = false; setTimeout(prepareInterstitial, 60000); }
}

export async function initAds() {
  if (!native()) return;
  try {
    // EEA/UK/Swiss users must see a consent form before personalised ads; elsewhere it is skipped.
    const info = await AdMob.requestConsentInfo({ tagForUnderAgeOfConsent: false });
    if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) await AdMob.showConsentForm();
    const after = await AdMob.requestConsentInfo({ tagForUnderAgeOfConsent: false });
    if (!after.canRequestAds) return;
    await AdMob.initialize({ initializeForTesting: false });
    ready = true;
    AdMob.addListener(InterstitialAdPluginEvents.Loaded, () => { interReady = true; });
    AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => { interReady = false; prepareInterstitial(); });
    AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, () => { interReady = false; prepareInterstitial(); });
    AdMob.addListener(InterstitialAdPluginEvents.FailedToLoad, () => { interReady = false; });
    prepareInterstitial();
    setInterval(syncBanner, 500);
  } catch (e) { ready = false; } // ads are optional: never let an ad error stop the game
}

// Banner shows on menus and hides while playing or in cutscenes.
async function syncBanner() {
  if (!ready) return;
  const want = !(document.body.classList.contains('play') || document.body.classList.contains('cine'));
  if (want === bannerOn) return;
  bannerOn = want;
  try {
    if (want) await AdMob.showBanner({ adId: AD_IDS.banner, adSize: BannerAdSize.ADAPTIVE_BANNER, position: BannerAdPosition.BOTTOM_CENTER });
    else await AdMob.hideBanner();
  } catch (e) { bannerOn = false; }
}

// Call at a natural break, such as after a mission is complete.
export function adsMissionBreak() {
  if (!ready || !interReady) return;
  const now = Date.now();
  if (now - START < FIRST_AD_DELAY_MS || now - lastInter < MIN_GAP_MS) return;
  lastInter = now; interReady = false;
  AdMob.showInterstitial().catch(() => { prepareInterstitial(); });
}
