/* ============================================================
 *  CUSTOM INTERSTITIAL ADS  (Mobile view only)
 *
 *  Google ka built-in OutOfPageFormat.INTERSTITIAL hamesha 1x1 size
 *  request karta hai. Yeh CUSTOM implementation hai:
 *    - normal googletag.defineSlot() + multiple sizes
 *      (300x50,300x100,300x250,336x280,320x180,300x600,320x480,
 *       480x320,360x300,360x120,250x250,fluid)
 *    - ad apne full-screen overlay mein dikhta hai (close button ke saath)
 *
 *  Ad unit / sizes adconfig.js (window.adUnits) se aate hain.
 *  Debug: console logs only. URL ?adDebug=1 for extra logs.
 *  Test: InterstitialAds.show()
 * ============================================================ */
(function () {
  "use strict";

  var DEFAULT_SIZES = [
    [300, 50], [300, 100], [300, 250], [336, 280], [320, 180], [300, 600],
    [320, 480], [480, 320], [360, 300], [360, 120], [250, 250], "fluid"
  ];

  var CONFIG = {
    enabled: true,
    mobileOnly: true,
    mobileMaxWidth: 768,
    adUnitPath: (window.adUnits && window.adUnits.interstitial) || "/23393188659/playvoxa.com_inter",
    sizes: (window.adUnits && window.adUnits.interstitialSizes) || DEFAULT_SIZES,
    // Viewport se bade sizes request se hata do (480x320 ko 360px phone par koi jagah nahi).
    // false karo to poori list hamesha jaayegi.
    fitSizesToViewport: true,
    containerId: "custom-interstitial-slot",
    overlayId: "custom-interstitial-overlay",
    triggerOnEveryClick: true,
    // Do interstitial ke beech minimum gap (ms).
    clickCooldownMs: 3000,
    // Close button itne second baad active hota hai (0 = turant)
    closeDelaySeconds: 3,
    // Itne ms mein ad render na ho to overlay band (no-fill / slow network)
    renderTimeoutMs: 8000,
    ignoreSelectors: ["input", "textarea", "select", "[data-no-ad]"],
    loadGptIfMissing: true,
    showOnLoad: false,
    debug: true,
    gptWaitTimeoutMs: 20000,
    gptPollIntervalMs: 200
  };

  if (window.__interstitialAdsLoaded) return;
  window.__interstitialAdsLoaded = true;

  window.googletag = window.googletag || { cmd: [] };

  var interstitialSlot = null;
  var slotDefined = false;
  var slotDisplayedOnce = false;
  var isOpen = false;
  var lastShownAt = 0;
  var gptReady = false;
  var clickListenerAttached = false;
  var eventsRegistered = false;
  var renderTimer = null;
  var closeTimer = null;
  var overlayEl, slotEl, closeBtn, statusEl;

  /* ---------------- logging ---------------- */
  function isDebugOn() {
    if (CONFIG.debug) return true;
    try {
      if (/[?&]adDebug=1/.test(window.location.search)) return true;
      if (window.localStorage && localStorage.getItem("interstitialDebug") === "1") return true;
    } catch (e) {}
    return false;
  }

  function log() {
    if (!isDebugOn() || !window.console) return;
    var args = ["%c[InterstitialAds]", "color:#00bcd4;font-weight:bold"].concat([].slice.call(arguments));
    console.log.apply(console, args);
  }

  function logError() {
    if (!window.console) return;
    var args = ["%c[InterstitialAds ERROR]", "color:#f44336;font-weight:bold"].concat([].slice.call(arguments));
    console.error.apply(console, args);
  }

  /* ---------------- helpers ---------------- */
  function isMobileView() {
    if (!CONFIG.mobileOnly) return true;
    var w = window.innerWidth || document.documentElement.clientWidth;
    var coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    return w <= CONFIG.mobileMaxWidth || coarse;
  }

  function shouldIgnore(target) {
    if (!target || !target.closest) return false;
    // Overlay ke andar click (close button / ad) par naya interstitial mat chalao
    try { if (target.closest("#" + CONFIG.overlayId)) return true; } catch (e) {}
    for (var i = 0; i < CONFIG.ignoreSelectors.length; i++) {
      try {
        if (target.closest(CONFIG.ignoreSelectors[i])) return true;
      } catch (e) {}
    }
    return false;
  }

  function isGptReady() {
    return !!(window.googletag && typeof googletag.defineSlot === "function" && googletag.pubads);
  }

  function injectGptScript() {
    var existing = document.querySelector('script[src*="securepubads.g.doubleclick.net/tag/js/gpt.js"]');
    if (existing) return;
    if (!CONFIG.loadGptIfMissing) return;
    log("gpt.js inject ho raha hai...");
    var s = document.createElement("script");
    s.src = "https://securepubads.g.doubleclick.net/tag/js/gpt.js";
    s.async = true;
    s.crossOrigin = "anonymous";
    document.head.appendChild(s);
  }

  function waitForGpt() {
    return new Promise(function (resolve, reject) {
      injectGptScript();
      var start = Date.now();
      function tick() {
        if (isGptReady()) {
          gptReady = true;
          log("GPT ready");
          resolve();
          return;
        }
        if (Date.now() - start >= CONFIG.gptWaitTimeoutMs) {
          reject(new Error("GPT load timeout"));
          return;
        }
        setTimeout(tick, CONFIG.gptPollIntervalMs);
      }
      tick();
    });
  }

  // Request ke liye final size list (viewport fit)
  function getRequestSizes() {
    var all = CONFIG.sizes || DEFAULT_SIZES;
    var vw = window.innerWidth || document.documentElement.clientWidth || 0;
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;
    var out = [];
    for (var i = 0; i < all.length; i++) {
      var s = all[i];
      if (s === "fluid") { out.push("fluid"); continue; }
      if (!s || s.length !== 2) continue;
      if (CONFIG.fitSizesToViewport && vw && vh) {
        // 16px side gutter, ~56px header (close button) ke liye jagah
        if (s[0] > vw - 16 || s[1] > vh - 56) continue;
      }
      out.push([s[0], s[1]]);
    }
    if (!out.length) out = [[300, 250], "fluid"];
    return out;
  }

  /* ---------------- overlay UI ---------------- */
  function injectStyles() {
    if (document.getElementById("custom-interstitial-style")) return;
    var ov = "#" + CONFIG.overlayId;
    var ct = "#" + CONFIG.containerId;
    var css = "" +
      ov + "{position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483000;background:rgba(0,0,0,.94);" +
        "display:none;flex-direction:column;align-items:center;justify-content:center;" +
        "-webkit-overflow-scrolling:touch;overscroll-behavior:contain}" +
      ov + ".is-open{display:flex}" +
      ov + " .ci-bar{position:absolute;top:0;left:0;right:0;height:48px;display:flex;" +
        "align-items:center;justify-content:space-between;padding:0 12px;color:#ddd;font:13px/1 Arial,sans-serif}" +
      ov + " .ci-close{min-width:40px;height:32px;padding:0 12px;border:1px solid #888;border-radius:16px;" +
        "background:#222;color:#fff;font:600 14px/1 Arial,sans-serif;cursor:pointer;opacity:.5;pointer-events:none}" +
      ov + " .ci-close.is-ready{opacity:1;pointer-events:auto}" +
      ov + " .ci-body{width:100%;display:flex;align-items:center;justify-content:center;" +
        "padding:56px 8px 16px;box-sizing:border-box;overflow:auto;max-height:100vh}" +
      ct + "{width:100%;max-width:480px;min-height:50px;display:flex;align-items:center;justify-content:center}" +
      ct + " iframe{max-width:100%}" +
      ov + " .ci-status{color:#aaa;font:13px/1.4 Arial,sans-serif;text-align:center}" +
      "body.ci-lock{overflow:hidden!important}";
    var st = document.createElement("style");
    st.id = "custom-interstitial-style";
    st.textContent = css;
    document.head.appendChild(st);
  }

  function buildOverlay() {
    if (overlayEl) return overlayEl;
    injectStyles();

    overlayEl = document.createElement("div");
    overlayEl.id = CONFIG.overlayId;
    overlayEl.setAttribute("role", "dialog");
    overlayEl.setAttribute("aria-label", "Advertisement");
    overlayEl.setAttribute("data-no-ad", "1");

    var bar = document.createElement("div");
    bar.className = "ci-bar";
    var label = document.createElement("span");
    label.textContent = "Advertisement";
    closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ci-close";
    closeBtn.setAttribute("aria-label", "Close ad");
    closeBtn.textContent = "✕";
    closeBtn.addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      closeInterstitial("close-button");
    });
    bar.appendChild(label);
    bar.appendChild(closeBtn);

    var body = document.createElement("div");
    body.className = "ci-body";
    slotEl = document.createElement("div");
    slotEl.id = CONFIG.containerId;
    statusEl = document.createElement("div");
    statusEl.className = "ci-status";
    statusEl.textContent = "Loading ad…";
    slotEl.appendChild(statusEl);
    body.appendChild(slotEl);

    overlayEl.appendChild(bar);
    overlayEl.appendChild(body);
    (document.body || document.documentElement).appendChild(overlayEl);

    document.addEventListener("keydown", function (ev) {
      if (isOpen && ev.key === "Escape" && closeBtn.classList.contains("is-ready")) {
        closeInterstitial("escape");
      }
    });

    return overlayEl;
  }

  function openOverlay() {
    buildOverlay();
    isOpen = true;
    overlayEl.classList.add("is-open");
    document.body.classList.add("ci-lock");
    setStatus("Loading ad…");
    startCloseCountdown();
  }

  function setStatus(text) {
    if (!statusEl) return;
    if (!text) {
      if (statusEl.parentNode) statusEl.parentNode.removeChild(statusEl);
      return;
    }
    statusEl.textContent = text;
    if (!statusEl.parentNode && slotEl) slotEl.appendChild(statusEl);
  }

  function startCloseCountdown() {
    if (closeTimer) { clearInterval(closeTimer); closeTimer = null; }
    closeBtn.classList.remove("is-ready");
    var left = Math.max(0, Math.floor(CONFIG.closeDelaySeconds || 0));
    function tickLabel() {
      if (left <= 0) {
        closeBtn.textContent = "✕";
        closeBtn.classList.add("is-ready");
        if (closeTimer) { clearInterval(closeTimer); closeTimer = null; }
        return;
      }
      closeBtn.textContent = left + "s";
    }
    tickLabel();
    if (left > 0) {
      closeTimer = setInterval(function () { left--; tickLabel(); }, 1000);
    }
  }

  function closeInterstitial(reason) {
    if (!isOpen) return;
    isOpen = false;
    if (renderTimer) { clearTimeout(renderTimer); renderTimer = null; }
    if (closeTimer) { clearInterval(closeTimer); closeTimer = null; }
    overlayEl.classList.remove("is-open");
    document.body.classList.remove("ci-lock");
    log("Closed --", reason);
  }

  /* ---------------- GPT slot ---------------- */
  function registerAdEvents() {
    if (eventsRegistered) return;
    eventsRegistered = true;

    googletag.cmd.push(function () {
      googletag.pubads().addEventListener("slotRenderEnded", function (ev) {
        if (ev.slot.getSlotElementId() !== CONFIG.containerId) return;
        if (renderTimer) { clearTimeout(renderTimer); renderTimer = null; }
        if (ev.isEmpty) {
          logError("Ad EMPTY -- GAM ne fill nahi diya. Sizes:", JSON.stringify(getRequestSizes()));
          closeInterstitial("no-fill");
        } else {
          log("Ad FILLED -- size:", ev.size ? ev.size.join("x") : "fluid", "lineItem:", ev.lineItemId);
          setStatus("");
        }
      });

      googletag.pubads().addEventListener("slotOnload", function (ev) {
        if (ev.slot.getSlotElementId() === CONFIG.containerId) log("Ad slot onload");
      });
    });
  }

  function enableServicesOnce() {
    if (window.__gptServicesEnabled) return;
    googletag.cmd.push(function () {
      if (window.__gptServicesEnabled) return;
      googletag.pubads().enableSingleRequest();
      googletag.enableServices();
      window.__gptServicesEnabled = true;
      log("enableServices() called");
    });
  }

  // Slot pehli show par define hota hai (page load par nahi), taaki SRA ke
  // first request mein hidden overlay wala ad fetch/impression na ho.
  function defineSlotOnce(callback) {
    if (slotDefined && interstitialSlot) {
      if (callback) callback();
      return;
    }

    googletag.cmd.push(function () {
      try {
        if (slotDefined && interstitialSlot) {
          if (callback) callback();
          return;
        }

        var sizes = getRequestSizes();
        interstitialSlot = googletag.defineSlot(CONFIG.adUnitPath, sizes, CONFIG.containerId);

        if (!interstitialSlot) {
          logError("defineSlot fail -- shayad '" + CONFIG.containerId + "' pehle se defined hai");
          if (callback) callback();
          return;
        }

        interstitialSlot.setTargeting("ad_pos", "interstitial");
        interstitialSlot.addService(googletag.pubads());
        window.__interstitialSlot = interstitialSlot;
        slotDefined = true;
        enableServicesOnce();
        log("Slot defined:", CONFIG.adUnitPath, "sizes:", JSON.stringify(sizes));
        if (callback) callback();
      } catch (e) {
        logError(e.message || e);
      }
    });
  }

  function requestAd(reason) {
    googletag.cmd.push(function () {
      try {
        if (!slotDisplayedOnce) {
          googletag.display(CONFIG.containerId);
          slotDisplayedOnce = true;
          log("display() -- reason:", reason);
        } else {
          googletag.pubads().refresh([interstitialSlot]);
          log("refresh() -- reason:", reason);
        }
      } catch (e) {
        logError("Request fail:", e.message || e);
        closeInterstitial("error");
      }
    });

    if (renderTimer) clearTimeout(renderTimer);
    renderTimer = setTimeout(function () {
      renderTimer = null;
      if (isOpen) {
        logError("Render timeout (" + CONFIG.renderTimeoutMs + "ms) -- overlay band");
        closeInterstitial("timeout");
      }
    }, CONFIG.renderTimeoutMs);
  }

  /* ---------------- public flow ---------------- */
  function showInterstitial(reason) {
    if (!CONFIG.enabled) return;
    if (!isMobileView()) {
      log("Desktop -- skip");
      return;
    }
    if (isOpen) {
      log("Already open -- skip");
      return;
    }

    var now = Date.now();
    if (CONFIG.clickCooldownMs > 0 && now - lastShownAt < CONFIG.clickCooldownMs) {
      log("Cooldown (" + reason + ") -- skip");
      return;
    }

    if (!gptReady) {
      waitForGpt().then(function () { showInterstitial(reason); }).catch(function (e) { logError(e.message); });
      return;
    }

    lastShownAt = now;
    openOverlay();

    defineSlotOnce(function () {
      if (!interstitialSlot) {
        logError("Slot nahi bana");
        closeInterstitial("no-slot");
        return;
      }
      requestAd(reason);
    });
  }

  function attachClickListener() {
    if (clickListenerAttached) return;
    clickListenerAttached = true;

    document.addEventListener(
      "click",
      function (ev) {
        if (!CONFIG.enabled || !CONFIG.triggerOnEveryClick) return;
        if (!isMobileView()) return;
        if (shouldIgnore(ev.target)) return;
        // Pehle 3-4 clicks par click-reward chal raha ho to interstitial skip
        if (window.__skipNextInterstitial || window.__clickRewardShowing) {
          window.__skipNextInterstitial = false;
          log("Click reward active -- interstitial skip");
          return;
        }
        showInterstitial("click");
      },
      false // bubble phase -- pehle page ka kaam ho, phir ad
    );

    log("Click listener attached");
  }

  function init() {
    if (!CONFIG.enabled) return;

    registerAdEvents();
    attachClickListener();
    buildOverlay();

    waitForGpt()
      .then(function () {
        log("Ready -- custom interstitial, sizes:", JSON.stringify(getRequestSizes()));
        if (CONFIG.showOnLoad && isMobileView()) showInterstitial("page-load");
      })
      .catch(function (e) { logError(e.message); });

    window.InterstitialAds = {
      config: CONFIG,
      show: function () { showInterstitial("manual"); },
      close: function () { closeInterstitial("manual"); },
      enable: function () { CONFIG.enabled = true; },
      disable: function () { CONFIG.enabled = false; },
      sizes: getRequestSizes
    };

    log("Init complete. Test: InterstitialAds.show()");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
