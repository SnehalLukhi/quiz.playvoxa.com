/**
 * adconfig.js - Central Ad Units Config
 * Har domain ki apni config file hogi, bas values change karo.
 * Yeh file <head> mein SABSE PEHLE load karo (baaki ad scripts se pehle).
 *
 * Usage:  <script src="/adconfig.js"></script>
 */

window.adUnits = {
  // --- Display Ads ---
  slot1: '/23393188659/playvoxa.com_d1',   // Top banner
  slot2: '/23393188659/playvoxa.com_d2',   // Mid banner (question ke neeche)
  slot3: '/23393188659/playvoxa.com_d3',
  // --- Rewarded Ad ---
  reward: '/23393188659/playvoxa.com_reward',

  // --- Interstitial (CUSTOM implementation, js/21-interstitial-ads.js) ---
  // Google ka built-in OutOfPageFormat.INTERSTITIAL hamesha 1x1 request karta hai.
  // Isliye ab normal defineSlot() use hota hai, neeche wale multiple sizes ke saath,
  // aur ad apne full-screen overlay mein dikhta hai.
  interstitial: '/23393188659/playvoxa.com_inter',

  // Sizes jo interstitial request mein pass hote hain:
  // 300x50,300x100,300x250,336x280,320x180,300x600,320x480,480x320,360x300,360x120,250x250,fluid
  // NOTE: "out-of-page" GPT defineSlot() mein size ke roop mein pass NAHI ho sakta
  // (woh sirf 1x1 out-of-page slot ka naam hai), isliye list mein nahi hai.
  interstitialSizes: [
    [300, 50],
    [300, 100],
    [300, 250],
    [336, 280],
    [320, 180],
    [300, 600],
    [320, 480],
    [480, 320],
    [360, 300],
    [360, 120],
    [250, 250],
    'fluid'
  ],

  // --- Slot Sizes (common) ---
  //bannerSizes: [[300, 250], [320, 300], [250, 250], [300, 280], [300, 100]],
};

/**
 * =====================================================
 * DUSRE DOMAIN KE LIYE EXAMPLE (copy karo, values badlo):
 * =====================================================
 *
 * window.adUnits = {
 *   slot1:             '/23393188659/otherdomain.com_d1',
 *   slot2:             '/23393188659/otherdomain.com_d2',
 *   reward:            '/23393188659/otherdomain.com_reward',
 *   interstitial:      '/23393188659/otherdomain.com_inter',
 *   interstitialSizes: [[300, 250], [336, 280], [320, 480], 'fluid'],
 *   bannerSizes:       [[300, 250], [320, 300], [250, 250], [300, 280], [300, 100]],
 * };
 */
