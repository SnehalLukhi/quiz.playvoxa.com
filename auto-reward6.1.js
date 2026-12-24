/**
 * auto-reward.js
 *
 * FLOW:
 *   URL me utm_* ho  -> URL clean -> rewarded ad seedha dikhao (koi popup nahi)
 *   Direct domain    -> kuch nahi
 */
////ye wala script use karna hai
(function () {
  'use strict';

  var rewardEnabled = true;
  if (!rewardEnabled) return;

  var UTM_KEY = 'utm_campign';
  var UTM_VAL = 'allcountry';

  // -- UTM reward pattern config -----------------------------------
  // Reward milega hit #1 pe, fir har +4 ke gap pe: 1, 4, 8, 12, 16, 20...
  var UTM_FIRST_REWARD_HIT = 1;
  var UTM_REWARD_STEP      = 1;
  var UTM_HIT_COUNT_KEY    = 'utmRewardHitCount';

  // -- Debug helper ----------------------------------------------
  function dbg(msg, data, color) {
    if (window._dbg) window._dbg('[auto-reward] ' + msg, data, color);
    else console.log('[auto-reward]', msg, data !== undefined ? data : '');
  }

  // -- UTM check + URL clean karo --------------------------------
  function getSessionType() {
    try {
      var url    = new URL(window.location.href);
      var params = url.searchParams;
      var utmVal = params.get(UTM_KEY);
      var isActive = false;
      params.forEach(function (v, k) {
        if (k.toLowerCase().indexOf('utm_') === 0) isActive = true;
      });

      if (isActive) {
        // UTM params URL se hata do (clean URL, back button me nahi aayega)
        var utmKeys = [
          'utm_campign', 'utm_source', 'utm_medium',
          'utm_campaign', 'utm_term', 'utm_content', 'utm_id'
        ];
        utmKeys.forEach(function(k) { params.delete(k); });
        var cleanUrl = url.pathname + (params.toString() ? '?' + params.toString() : '') + url.hash;
        history.replaceState(null, document.title, cleanUrl);
        dbg('UTM stripped from URL ? ACTIVE user', utmVal, '#88ff88');
        return 'active';
      }

      dbg('No UTM ? INACTIVE user', null, '#ffaa00');
      return 'inactive';

    } catch (e) {
      dbg('URL parse error ? inactive fallback', e.message, '#ff4444');
      return 'inactive';
    }
  }

  // -- UTM user ka hit counter (per browser/device, localStorage) --
  // Har visit pe +1, return karta hai ki ye hit reward-eligible hai ya nahi.
  function bumpUtmHitCountAndCheckReward() {
    var count;
    try {
      count = parseInt(localStorage.getItem(UTM_HIT_COUNT_KEY), 10);
      if (isNaN(count) || count < 0) count = 0;
    } catch (e) {
      count = 0;
    }

    count += 1;

    try {
      localStorage.setItem(UTM_HIT_COUNT_KEY, String(count));
    } catch (e) {
      dbg('localStorage write failed for hit count', e.message, '#ff4444');
    }

    var isEligible;
    if (count < UTM_FIRST_REWARD_HIT) {
      isEligible = false;
    } else if (count === UTM_FIRST_REWARD_HIT) {
      isEligible = true;
    } else {
      isEligible = ((count - UTM_FIRST_REWARD_HIT) % UTM_REWARD_STEP === 0);
    }

    dbg('UTM hit #' + count + (isEligible ? ' ? REWARD ELIGIBLE' : ' ? skip (no reward this hit)'), null, isEligible ? '#88ff88' : '#888888');

    return isEligible;
  }

  // -- GPT Rewarded Slot -----------------------------------------
  function launchRewardedAd() {
    window.googletag = window.googletag || { cmd: [] };

    googletag.cmd.push(function () {
      if (!googletag.enums ||
          !googletag.enums.OutOfPageFormat ||
          !googletag.enums.OutOfPageFormat.REWARDED) {
        dbg('? REWARDED format not supported', null, '#ff4444');
        return;
      }

      var rewardAdUnit = (window.adUnits && window.adUnits.reward)
        ? window.adUnits.reward
        : '/23393188659/playvoxa.com_reward';

      dbg('Defining rewarded slot', rewardAdUnit, '#88ffff');

      var rewardedSlot = googletag.defineOutOfPageSlot(
        rewardAdUnit,
        googletag.enums.OutOfPageFormat.REWARDED
      );

      if (!rewardedSlot) {
        dbg('? defineOutOfPageSlot = null', null, '#ff4444');
        return;
      }

      rewardedSlot.addService(googletag.pubads());

      googletag.pubads().addEventListener('rewardedSlotReady', function (event) {
        if (event.slot !== rewardedSlot) return;
        dbg('rewardedSlotReady', null, '#88ff88');
        event.makeRewardedVisible();
      });

      googletag.pubads().addEventListener('rewardedSlotGranted', function () {
        dbg('?? Reward GRANTED', null, '#ffff00');
      });

      googletag.pubads().addEventListener('rewardedSlotClosed', function (event) {
        if (event.slot !== rewardedSlot) return;
        dbg('Slot closed', null, '#888888');
        googletag.destroySlots([rewardedSlot]);
      });

      googletag.enableServices();
      googletag.display(rewardedSlot);
    });
  }

  // -- Main -----------------------------------------------------
  // Sirf UTM wali URL par reward. UTM strip ho jata hai, to refresh par dobara nahi aata.
  if (getSessionType() !== 'active') return;

  try {
    sessionStorage.setItem('qs_utm_session', '1'); // click-reward-ads.js ke liye
  } catch (e) {}

  setTimeout(launchRewardedAd, 1200);

})();
