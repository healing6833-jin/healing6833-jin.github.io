/* 훼이맵 대표 주제가 배경음악 버튼
   - 곡: 「향으로 그리는 나의 지도」 잔잔한 듀엣 (audio/fatemap-theme.mp3)
   - 브라우저 규칙상 소리가 저절로 나오게 할 수는 없어서, 왼쪽 아래 ♪ 버튼으로 켜고 끔
   - 한 번 켠 방문자는 다음 방문 때 화면을 처음 누르는 순간 이어서 재생(끄면 다시 안 나옴)
   - 다른 탭으로 가면 잠시 멈추고, 돌아오면 다시 재생 */
(function () {
  var SRC = 'audio/fatemap-theme.mp3';
  var TITLE = '향으로 그리는 나의 지도';
  var KEY = 'fm-bgm';
  var VOL = 0.55;

  var css = '' +
    '.bgm{position:fixed;left:20px;bottom:20px;z-index:45;display:flex;align-items:center;gap:10px;font-family:"Noto Sans KR",sans-serif}' +
    '.bgm-btn{position:relative;width:50px;height:50px;border-radius:50%;border:0;cursor:pointer;display:grid;place-items:center;' +
      'background:#1D2147;color:#DEC184;box-shadow:0 8px 24px rgba(29,33,71,.35);transition:transform .2s}' +
    '.bgm-btn:hover{transform:scale(1.06)}' +
    '.bgm-btn:focus-visible{outline:3px solid #DEC184;outline-offset:3px}' +
    '.bgm-btn svg{width:22px;height:22px}' +
    '.bgm-eq{display:none;gap:3px;align-items:flex-end;height:18px}' +
    '.bgm-eq i{display:block;width:3px;border-radius:2px;background:#DEC184;animation:bgmEq 1s ease-in-out infinite}' +
    '.bgm-eq i:nth-child(2){animation-delay:.2s}.bgm-eq i:nth-child(3){animation-delay:.4s}.bgm-eq i:nth-child(4){animation-delay:.1s}' +
    '@keyframes bgmEq{0%,100%{height:5px}50%{height:18px}}' +
    '.bgm.on .bgm-eq{display:flex}.bgm.on .bgm-note{display:none}' +
    '.bgm.on .bgm-btn::after{content:"";position:absolute;inset:-5px;border-radius:50%;border:2px solid rgba(222,193,132,.6);animation:bgmRing 2.4s ease-out infinite}' +
    '@keyframes bgmRing{from{transform:scale(.9);opacity:1}to{transform:scale(1.35);opacity:0}}' +
    '.bgm-tip{background:#fff;color:#1D2147;border-radius:999px;padding:9px 16px;font-size:13.5px;line-height:1.35;box-shadow:0 8px 24px rgba(29,33,71,.18);' +
      'white-space:nowrap;opacity:0;transform:translateX(-8px);pointer-events:none;transition:opacity .35s,transform .35s}' +
    '.bgm-tip b{color:#A9843F}' +
    '.bgm-tip.show{opacity:1;transform:none;pointer-events:auto;cursor:pointer}' +
    '[data-theme="dark"] .bgm-tip{background:#2B3062;color:#F5EEE2}[data-theme="dark"] .bgm-tip b{color:#DEC184}' +
    '@media (max-width:480px){.bgm{left:14px;bottom:14px}.bgm-btn{width:46px;height:46px}.bgm-tip{font-size:12.5px;padding:8px 13px}}' +
    '@media (prefers-reduced-motion:reduce){.bgm-eq i,.bgm.on .bgm-btn::after{animation:none}.bgm-eq i{height:12px}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var box = document.createElement('div');
  box.className = 'bgm';
  box.innerHTML =
    '<button class="bgm-btn" type="button" aria-pressed="false" aria-label="훼이맵 주제가 듣기">' +
      '<svg class="bgm-note" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 18.5a3 3 0 1 1-2-2.83V5.2l12-2.4v12.7a3 3 0 1 1-2-2.83V7.24l-8 1.6v9.66z"/></svg>' +
      '<span class="bgm-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
    '</button>' +
    '<span class="bgm-tip" role="status"></span>';
  document.body.appendChild(box);
  var btn = box.querySelector('.bgm-btn'), tip = box.querySelector('.bgm-tip');

  var audio = new Audio();
  audio.src = SRC; audio.preload = 'none'; audio.loop = true; audio.volume = 0;
  var playing = false, fadeT = 0, tipT = 0, pausedByHide = false;

  function say(html, ms) {
    tip.innerHTML = html; tip.classList.add('show');
    clearTimeout(tipT); tipT = setTimeout(function () { tip.classList.remove('show'); }, ms || 4000);
  }
  function fadeTo(v, done) {
    clearInterval(fadeT);
    fadeT = setInterval(function () {
      var d = v - audio.volume, s = d > 0 ? 0.04 : -0.06;
      if (Math.abs(d) <= Math.abs(s)) { audio.volume = v; clearInterval(fadeT); if (done) done(); }
      else audio.volume = Math.min(1, Math.max(0, audio.volume + s));
    }, 50);
  }
  function setUi(on) {
    playing = on; box.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? '주제가 끄기' : '훼이맵 주제가 듣기');
  }
  function play(showTip) {
    audio.volume = 0;
    var p = audio.play();
    setUi(true); fadeTo(VOL);
    try { localStorage.setItem(KEY, 'on'); } catch (e) {}
    if (showTip) say('♪ <b>' + TITLE + '</b> · 훼이맵 주제가', 4500);
    if (p && p.catch) p.catch(function () { setUi(false); });
    if (window.gtag) try { gtag('event', 'bgm_play'); } catch (e) {}
  }
  function stop() {
    setUi(false);
    fadeTo(0, function () { audio.pause(); });
    try { localStorage.setItem(KEY, 'off'); } catch (e) {}
    say('주제가를 껐어요', 1800);
  }

  btn.addEventListener('click', function () { playing ? stop() : play(true); });
  tip.addEventListener('click', function () { if (!playing) play(true); });

  // 다른 탭에 가면 잠시 멈춤
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && playing) { pausedByHide = true; audio.pause(); }
    else if (!document.hidden && pausedByHide) { pausedByHide = false; if (playing) audio.play().catch(function () {}); }
  });

  var pref = null; try { pref = localStorage.getItem(KEY); } catch (e) {}
  if (pref === 'on') {
    // 지난번에 켜 둔 방문자: 화면을 처음 누르면 이어서 재생
    var resume = function (e) {
      if (box.contains(e.target)) return;
      off(); if (!playing) play(false);
    };
    var off = function () { ['pointerdown', 'keydown'].forEach(function (t) { document.removeEventListener(t, resume, true); }); };
    ['pointerdown', 'keydown'].forEach(function (t) { document.addEventListener(t, resume, true); });
  } else if (pref !== 'off') {
    // 처음 온 방문자: 잠시 뒤 말풍선으로 안내
    var shown = false; try { shown = sessionStorage.getItem('fm-bgm-tip'); } catch (e) {}
    if (!shown) setTimeout(function () {
      if (playing) return;
      say('♪ 훼이맵 주제가 <b>들어 보기</b>', 6000);
      try { sessionStorage.setItem('fm-bgm-tip', '1'); } catch (e) {}
    }, 3500);
  }
})();
