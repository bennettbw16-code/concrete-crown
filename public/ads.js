// Concrete Crown — rewarded ads. Players choose to watch an ad and get a reward only if they watch it through.
//
// To show REAL ads: sign up for Google's H5 Games Ads (Ad Placement API, https://developers.google.com/ad-placement),
// get approved, and put your publisher ID below (looks like "ca-pub-1234567890123456").
// Until then, a clearly labelled TEST AD with a countdown stands in, so you can try the whole flow.
(function (root) {
  const AD_CLIENT = ""; // ← your AdSense publisher ID, e.g. "ca-pub-1234567890123456"
  const TEST_AD_SECONDS = 15;

  let ready = false;
  if (AD_CLIENT) {
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(AD_CLIENT)}`;
    s.setAttribute("data-ad-client", AD_CLIENT);
    s.setAttribute("data-ad-frequency-hint", "30s");
    // s.setAttribute("data-adbreak-test", "on"); // uncomment while testing with Google's test ads
    s.crossOrigin = "anonymous";
    document.head.appendChild(s);
    root.adsbygoogle = root.adsbygoogle || [];
    root.adBreak = root.adConfig = function (o) { root.adsbygoogle.push(o); };
    root.adConfig({ preloadAdBreaks: "on", sound: "on", onReady: () => { ready = true; } });
  }

  // music should pause while an ad plays
  const pauseAudio = () => root.CCMusic && root.CCMusic.pause && root.CCMusic.pause();
  const resumeAudio = () => root.CCMusic && root.CCMusic.resume && root.CCMusic.resume();

  function realAd(name) {
    return new Promise((resolve) => {
      let viewed = false, shown = false;
      root.adBreak({
        type: "reward",
        name,
        beforeAd: () => { shown = true; pauseAudio(); },
        afterAd: resumeAudio,
        beforeReward: (showAdFn) => showAdFn(),
        adDismissed: () => { viewed = false; },
        adViewed: () => { viewed = true; },
        adBreakDone: () => resolve(shown && viewed ? "viewed" : shown ? "skipped" : "unavailable"),
      });
    });
  }

  function testAd() { // stand-in until an ad network is connected
    return new Promise((resolve) => {
      pauseAudio();
      const wrap = document.createElement("div");
      wrap.className = "ad-modal";
      wrap.innerHTML = `
        <div class="ad-box" role="dialog" aria-modal="true" aria-label="Test ad">
          <span class="ad-tag">TEST AD</span>
          <div class="ad-screen"><div class="ad-ball"></div><p>Your real video ad plays here once the site is connected to an ad network.</p></div>
          <div class="ad-bar"><span></span></div>
          <p class="ad-count"></p>
          <button class="btn btn-ghost btn-small ad-close">Close (no reward)</button>
        </div>`;
      document.body.appendChild(wrap);
      const bar = wrap.querySelector(".ad-bar span"), count = wrap.querySelector(".ad-count"), close = wrap.querySelector(".ad-close");
      const t0 = performance.now(), total = TEST_AD_SECONDS * 1000;
      let done = false;
      const finish = (result) => { if (done) return; done = true; clearInterval(iv); wrap.remove(); resumeAudio(); resolve(result); };
      const iv = setInterval(() => {
        const left = Math.max(0, total - (performance.now() - t0));
        bar.style.width = (100 - (left / total) * 100) + "%";
        if (left > 0) count.textContent = `Reward in ${Math.ceil(left / 1000)}s`;
        else { count.textContent = "Reward earned!"; close.textContent = "Collect reward"; close.classList.remove("btn-ghost"); close.onclick = () => finish("viewed"); clearInterval(iv); }
      }, 100);
      close.onclick = () => finish("skipped");
    });
  }

  // Between-game ad (no reward). Real: Google's "next" ad break; it decides if one is shown.
  function interstitial() {
    if (AD_CLIENT) return new Promise((resolve) => { if (!ready) return resolve(); root.adBreak({ type: "next", name: "between_games", beforeAd: pauseAudio, afterAd: resumeAudio, adBreakDone: () => resolve() }); });
    return new Promise((resolve) => { // test stand-in: skippable after 5 seconds
      pauseAudio();
      const wrap = document.createElement("div");
      wrap.className = "ad-modal";
      wrap.innerHTML = `<div class="ad-box" role="dialog" aria-modal="true" aria-label="Test ad"><span class="ad-tag">TEST AD</span>
        <div class="ad-screen"><div class="ad-ball"></div><p>A between-games ad plays here once the site is connected to an ad network.</p></div>
        <p class="ad-count"></p><button class="btn btn-small ad-close" disabled>Skip</button><p class="ad-upsell">Tired of these? <a href="locker.html#coins">Go ad-free</a></p></div>`;
      document.body.appendChild(wrap);
      const close = wrap.querySelector(".ad-close"), count = wrap.querySelector(".ad-count"), t0 = performance.now();
      const iv = setInterval(() => { const left = Math.ceil(5 - (performance.now() - t0) / 1000); if (left > 0) count.textContent = `You can skip in ${left}s`; else { count.textContent = ""; close.disabled = false; clearInterval(iv); } }, 200);
      close.onclick = () => { clearInterval(iv); wrap.remove(); resumeAudio(); resolve(); };
    });
  }

  // Resolves to "viewed" (give the reward), "skipped", or "unavailable" (no ad to show right now).
  function showRewarded(name = "reward") {
    if (AD_CLIENT) return ready ? realAd(name) : Promise.resolve("unavailable");
    return testAd();
  }

  root.CCAds = { showRewarded, interstitial, isTest: !AD_CLIENT };
})(self);
