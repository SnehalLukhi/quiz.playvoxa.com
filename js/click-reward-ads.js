/**
 * click-reward-ads.js
 *
 * UTM: pehle 4 clicks → reward SIRF upar overlay
 * Peeche screen (mobile ya desktop) FIX rehti hai — left/move NAHI
 * Non-UTM: interstitial pehle jaisa
 */
(function () {
  "use strict";

  if (window.__clickRewardAdsLoaded) return;
  window.__clickRewardAdsLoaded = true;

  var CONFIG = {
    enabled: true,
    maxRewardClicks: 4,
    storageKey: "qs_utm_btn_click_count",
    onloadStorageKey: "qs_utm_onload_reward",
    onloadReward: false, // onload par ab auto-reward6.1.js ka Watch Ad popup aave chhe
    onloadDelayMs: 1200,
    utmFlagKey: "qs_utm_session",
    utmKey: "utm_campign",
    utmVal: "allcountry",
    cooldownMs: 2000,
    mobileOnly: true,
    mobileMaxWidth: 768,
    ignoreSelectors: [
      "input",
      "textarea",
      "select",
      "[data-no-ad]",
      "#custom-reward-popup",
      ".popup_model",
      ".popup-overlay"
    ],
    debug: true
  };

  window.googletag = window.googletag || { cmd: [] };

  var lastShownAt = 0;
  var isShowing = false;
  var isUtmUser = false;
  var observer = null;
  var pollTimer = null;

  function log() {
    if (!CONFIG.debug || !window.console) return;
    var args = ["%c[ClickReward]", "color:#ff9800;font-weight:bold"].concat(
      [].slice.call(arguments)
    );
    console.log.apply(console, args);
  }

  function detectAndPersistUtm() {
    try {
      // Pehle se flag (auto-reward ne UTM strip kiya ho to bhi)
      if (sessionStorage.getItem(CONFIG.utmFlagKey) === "1") {
        log("UTM via session flag");
        return true;
      }

      var url = new URL(window.location.href);
      var params = url.searchParams;
      var hasAnyUtm = false;
      params.forEach(function (v, k) {
        if (k.toLowerCase().indexOf("utm_") === 0) hasAnyUtm = true;
      });

      if (hasAnyUtm) {
        // Saare utm_* params hata do
        Array.from(params.keys()).forEach(function (k) {
          if (k.toLowerCase().indexOf("utm_") === 0) params.delete(k);
        });
        sessionStorage.setItem(CONFIG.utmFlagKey, "1");
        [
          "utm_campign",
          "utm_source",
          "utm_medium",
          "utm_campaign",
          "utm_term",
          "utm_content",
          "utm_id"
        ].forEach(function (k) {
          params.delete(k);
        });
        history.replaceState(
          null,
          document.title,
          url.pathname + (params.toString() ? "?" + params.toString() : "")
        );
        log("UTM detected in URL → session ACTIVE");
        return true;
      }

      if (window.__sessionActive === true) {
        sessionStorage.setItem(CONFIG.utmFlagKey, "1");
        log("UTM via __sessionActive");
        return true;
      }
    } catch (e) {
      log("UTM detect error", e && e.message);
    }
    return false;
  }

  function getClickCount() {
    try {
      var n = parseInt(sessionStorage.getItem(CONFIG.storageKey), 10);
      return isNaN(n) || n < 0 ? 0 : n;
    } catch (e) {
      return 0;
    }
  }

  function setClickCount(n) {
    try {
      sessionStorage.setItem(CONFIG.storageKey, String(n));
    } catch (e) {}
  }

  function shouldIgnore(target) {
    if (!target || !target.closest) return false;
    for (var i = 0; i < CONFIG.ignoreSelectors.length; i++) {
      try {
        if (target.closest(CONFIG.ignoreSelectors[i])) return true;
      } catch (e) {}
    }
    return false;
  }

  function isMobileView() {
    if (!CONFIG.mobileOnly) return true;
    var w = window.innerWidth || document.documentElement.clientWidth;
    var coarse =
      window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    return w <= CONFIG.mobileMaxWidth || coarse;
  }

  function getRewardUnit() {
    if (window.adUnits && window.adUnits.reward) return window.adUnits.reward;
    return "/23393188659/playvoxa.com_reward";
  }

  function isRewardSupported() {
    return !!(
      window.googletag &&
      googletag.enums &&
      googletag.enums.OutOfPageFormat &&
      googletag.enums.OutOfPageFormat.REWARDED
    );
  }

  /**
   * Sirf Google reward layer ko fixed overlay banao.
   * .mobile / body / peeche content — KUCH MAT CHHEDO (left shift band).
   */
  function overlayOnlyFix() {
    if (!isShowing) return;

    var nodes = document.body.querySelectorAll("ins");
    for (var i = 0; i < nodes.length; i++) {
      var ins = nodes[i];
      if (ins.closest && (ins.closest(".mobile") || ins.closest(".ads-box"))) {
        continue;
      }

      ins.style.setProperty("position", "fixed", "important");
      ins.style.setProperty("left", "0", "important");
      ins.style.setProperty("top", "0", "important");
      ins.style.setProperty("right", "0", "important");
      ins.style.setProperty("bottom", "0", "important");
      ins.style.setProperty("width", "100vw", "important");
      ins.style.setProperty("height", "100vh", "important");
      ins.style.setProperty("max-width", "none", "important");
      ins.style.setProperty("max-height", "none", "important");
      ins.style.setProperty("margin", "0", "important");
      ins.style.setProperty("transform", "none", "important");
      ins.style.setProperty("z-index", "2147483646", "important");
      ins.style.setProperty("display", "flex", "important");
      ins.style.setProperty("align-items", "center", "important");
      ins.style.setProperty("justify-content", "center", "important");
      ins.style.setProperty("background", "rgba(0,0,0,0.7)", "important");
      ins.setAttribute("data-qs-reward-ins", "1");

      var frames = ins.querySelectorAll("iframe");
      for (var j = 0; j < frames.length; j++) {
        var f = frames[j];
        f.style.setProperty("position", "relative", "important");
        f.style.setProperty("left", "auto", "important");
        f.style.setProperty("top", "auto", "important");
        f.style.setProperty("transform", "none", "important");
        f.style.setProperty("max-width", "96vw", "important");
        f.style.setProperty("max-height", "92vh", "important");
        f.style.setProperty("z-index", "1", "important");
        f.style.setProperty("border", "none", "important");
        f.setAttribute("data-qs-reward-frame", "1");
      }
    }

    var kids = document.body.children;
    for (var k = 0; k < kids.length; k++) {
      var el = kids[k];
      if ((el.tagName || "").toLowerCase() !== "iframe") continue;
      if (el.getAttribute("data-qs-reward-frame")) continue;
      el.style.setProperty("position", "fixed", "important");
      el.style.setProperty("left", "50%", "important");
      el.style.setProperty("top", "50%", "important");
      el.style.setProperty("transform", "translate(-50%, -50%)", "important");
      el.style.setProperty("z-index", "2147483647", "important");
      el.style.setProperty("max-width", "96vw", "important");
      el.style.setProperty("max-height", "92vh", "important");
      el.setAttribute("data-qs-reward-frame", "1");
    }
  }

  function startOverlayWatch() {
    stopOverlayWatch();
    overlayOnlyFix();
    observer = new MutationObserver(function () {
      overlayOnlyFix();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["style", "class"]
    });
    pollTimer = setInterval(overlayOnlyFix, 400);
  }

  function stopOverlayWatch() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function cleanupMarks() {
    stopOverlayWatch();
    try {
      document.documentElement.classList.remove(
        "qs-reward-showing",
        "qs-reward-active",
        "reward-ad-open"
      );
      document.body.classList.remove(
        "qs-reward-showing",
        "qs-reward-active",
        "reward-ad-open"
      );

      var marked = document.querySelectorAll(
        "[data-qs-reward-ins], [data-qs-reward-frame], [data-qs-fs]"
      );
      for (var i = 0; i < marked.length; i++) {
        marked[i].removeAttribute("data-qs-reward-ins");
        marked[i].removeAttribute("data-qs-reward-frame");
        marked[i].removeAttribute("data-qs-fs");
      }

      var shell = document.getElementById("qs-reward-shell");
      if (shell && shell.parentNode) shell.parentNode.removeChild(shell);

      if (/goog_?rewarded/i.test(location.hash)) {
        history.replaceState(
          null,
          document.title,
          location.pathname + location.search
        );
      }
    } catch (e) {}
  }

  function showRewardedAd(clickNum) {
    if (isShowing) return;
    var now = Date.now();
    if (now - lastShownAt < CONFIG.cooldownMs) return;

    googletag.cmd.push(function () {
      if (!isRewardSupported()) {
        window.__skipNextInterstitial = false;
        return;
      }

      var unit = getRewardUnit();
      log("UTM reward overlay #" + clickNum, unit);

      var rewardedSlot;
      try {
        rewardedSlot = googletag.defineOutOfPageSlot(
          unit,
          googletag.enums.OutOfPageFormat.REWARDED
        );
      } catch (e) {
        window.__skipNextInterstitial = false;
        return;
      }
      if (!rewardedSlot) {
        window.__skipNextInterstitial = false;
        return;
      }

      isShowing = true;
      window.__clickRewardShowing = true;
      lastShownAt = Date.now();

      // Sirf overlay class — peeche .mobile / body layout touch NAHI
      document.documentElement.classList.add("qs-reward-showing");
      document.body.classList.add("qs-reward-showing");
      startOverlayWatch();

      rewardedSlot.addService(googletag.pubads());

      function onReady(event) {
        if (event.slot !== rewardedSlot) return;
        try {
          event.makeRewardedVisible();
          overlayOnlyFix();
          setTimeout(overlayOnlyFix, 100);
          setTimeout(overlayOnlyFix, 500);
        } catch (e) {
          finish();
        }
      }

      function onGranted(event) {
        if (event.slot !== rewardedSlot) return;
        try {
          var coins = parseInt(localStorage.getItem("totalcoin"), 10) || 0;
          localStorage.setItem("totalcoin", String(coins + 100));
          var el = document.getElementById("total_coins");
          if (el) el.innerText = String(coins + 100);
        } catch (e) {}
      }

      function onClosed(event) {
        if (event.slot !== rewardedSlot) return;
        finish();
        try {
          googletag.destroySlots([rewardedSlot]);
        } catch (e) {}
      }

      function finish() {
        isShowing = false;
        window.__clickRewardShowing = false;
        cleanupMarks();
        try {
          googletag.pubads().removeEventListener("rewardedSlotReady", onReady);
          googletag.pubads().removeEventListener("rewardedSlotGranted", onGranted);
          googletag.pubads().removeEventListener("rewardedSlotClosed", onClosed);
        } catch (e) {}
      }

      googletag.pubads().addEventListener("rewardedSlotReady", onReady);
      googletag.pubads().addEventListener("rewardedSlotGranted", onGranted);
      googletag.pubads().addEventListener("rewardedSlotClosed", onClosed);

      try {
        if (!window.__gptServicesEnabled) {
          googletag.enableServices();
          window.__gptServicesEnabled = true;
        }
      } catch (e) {}

      googletag.display(rewardedSlot);
    });
  }
  
  function showOnloadReward() {
  if (!CONFIG.onloadReward) return;
  try {
    if (sessionStorage.getItem(CONFIG.onloadStorageKey) === "1") {
      log("UTM onload reward already shown this session");
      return;
    }
    sessionStorage.setItem(CONFIG.onloadStorageKey, "1");
  } catch (e) {}

  window.__skipNextInterstitial = true;
  log("UTM mobile first page load → reward overlay");
  showRewardedAd("onload");
}

  function onUserClick(ev) {
    if (!isUtmUser || !CONFIG.enabled) return;
    if (!isMobileView()) {
      log("Desktop/system → UTM click reward skip");
      return;
    }
    if (shouldIgnore(ev.target)) return;
    if (isShowing || window.__clickRewardShowing) return;

    var count = getClickCount() + 1;
    setClickCount(count);
    log("UTM click #" + count);

    if (count <= CONFIG.maxRewardClicks) {
      window.__skipNextInterstitial = true;
      showRewardedAd(count);
    }
  }

  function init() {
    cleanupMarks();
    isUtmUser = detectAndPersistUtm();

    window.ClickRewardAds = {
      config: CONFIG,
      isUtm: function () {
        return isUtmUser;
      },
      getCount: getClickCount,
      isMobile: isMobileView,
      reset: function () {
        setClickCount(0);
      }
    };

    if (!isUtmUser) {
      log("Non-UTM → interstitial only");
      return;
    }

    if (!isMobileView()) {
      log("UTM desktop/system → click reward OFF (mobile only)");
      return;
    }

    document.addEventListener("click", onUserClick, true);
log("UTM mobile → onload reward + pehle 4 clicks");
setTimeout(showOnloadReward, CONFIG.onloadDelayMs);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
