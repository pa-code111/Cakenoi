(() => {
  "use strict";
  const cfg = window.CAKE_CONFIG;
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // ใส่ข้อความจาก config
  $$('[data-text]').forEach(el => {
    const key = el.dataset.text;
    if (Object.prototype.hasOwnProperty.call(cfg.text, key)) el.textContent = cfg.text[key];
  });
  const wishBox = $('#wishParagraphs');
  cfg.wishParagraphs.forEach(text => {
    const p = document.createElement('p');
    p.textContent = text;
    wishBox.appendChild(p);
  });

  const couponModal = $('#couponModal');
  const capsuleResultModal = $('#capsuleResultModal');
  const gachaDome = $('#gachaDome');
  const gachaDialBtn = $('#gachaDialBtn');
  const droppedCapsuleBtn = $('#droppedCapsuleBtn');
  const closeCouponBtn = $('#closeCouponBtn');
  const spinAgainBtn = $('#spinAgainBtn');
  const openCapsuleModalBtn = $('#openCapsuleModalBtn');
  const closeCapsuleResultBtn = $('#closeCapsuleResultBtn');

  let currentScreen = 'scanScreen';
  let started = false;
  let envelopeOpened = false;
  let visited = { gacha: false, game: false };
  let flowSession = 0;
  const flowTimers = new Set();
  const reducedMotionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const CAKE_STATES = Object.freeze({
    UNLIT: 'unlit',
    LIGHTING: 'lighting',
    WISH: 'wish',
    COUNTDOWN: 'countdown',
    BLOWN: 'blown',
    NOTIFIED: 'notified'
  });
  let cakeState = CAKE_STATES.UNLIT;
  let tunnelMorphStart = 0;
  let gachaBusy = false;
  let gameInitialized = false;
  let scanProgress = 0;

  const finalCardOverlay = $('#finalCardOverlay');
  const heartHeader = $('.heart-header');
  const orbit = $('#orbit');
  let showingFinalCard = false;

  function showFinalCardOnHeart() {
    showingFinalCard = true;
    if (heartHeader) heartHeader.hidden = true;
    if (orbit) orbit.hidden = true;
    const cakeUnlock = $('#cakeUnlockBtn');
    if (cakeUnlock) cakeUnlock.hidden = true;
    if (finalCardOverlay) finalCardOverlay.hidden = false;
  }

  function hideFinalCard() {
    showingFinalCard = false;
    if (finalCardOverlay) finalCardOverlay.hidden = true;
    if (heartHeader) heartHeader.hidden = false;
    if (orbit) orbit.hidden = false;
  }

  function scheduleFlow(callback, delay) {
    const session = flowSession;
    const timer = setTimeout(() => {
      flowTimers.delete(timer);
      if (session === flowSession) callback();
    }, delay);
    flowTimers.add(timer);
    return timer;
  }

  function clearFlowTimers() {
    flowTimers.forEach(clearTimeout);
    flowTimers.clear();
  }

  function showScreen(id, options = {}) {
    if (id === currentScreen && !options.force) return;
    const current = $('#' + currentScreen);
    const next = $('#' + id);
    if (!next) return;
    if (currentScreen === 'endingScreen' && id !== 'endingScreen') stopEndingTransition();
    if (current) {
      current.classList.remove('active');
      current.classList.add('leaving');
      current.style.pointerEvents = 'none';
      scheduleFlow(() => {
        current.classList.remove('leaving');
        current.style.pointerEvents = '';
      }, 450);
    }
    next.classList.remove('leaving');
    next.style.pointerEvents = '';
    next.classList.add('active');
    currentScreen = id;
    
    // Track feature visits for completion gate
    if (id === 'gachaScreen') visited.gacha = true;
    if (id === 'gameScreen') visited.game = true;
    
    setMode(id === 'tunnelScreen' || id === 'endingScreen' ? 'tunnel' : id === 'heartScreen' ? 'heart-bg' : id === 'finalScreen' ? 'final-bg' : 'ambient');
    if (id === 'heartScreen') {
      if (!showingFinalCard) hideFinalCard();
      resetOrbitState();
      initHeart();
      startOrbitAnimation();
      // preload รูปเกมล่วงหน้าเพื่อไม่ให้โหลดช้าตอนเปิดเกม
      cfg.photos.forEach(src => { const img = new Image(); img.src = src; });
      // Show completion button if all features visited
      const cakeUnlock = $('#cakeUnlockBtn');
      cakeUnlock.hidden = true;
      if (visited.gacha && visited.game && !showingFinalCard) scheduleFlow(() => { cakeUnlock.hidden = false; }, 600);
    } else {
      stopHeart();
      resetOrbitState();
      const cakeUnlock = $('#cakeUnlockBtn');
      if (cakeUnlock) cakeUnlock.hidden = true;
    }
    if (id === 'gameScreen') initGame();
    if (id === 'letterScreen') resetLetter();
    if (id === 'gachaScreen') {
      if (droppedCapsuleBtn) droppedCapsuleBtn.hidden = true;
      couponModal.hidden = true;
      if (capsuleResultModal) capsuleResultModal.hidden = true;
    }
    if (id === 'cakeScreen') enterCakeScreen();
    if (id !== 'tunnelScreen') tunnelMorphStart = 0;
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-go]');
    if (!btn) return;
    e.preventDefault();
    if (couponModal) couponModal.hidden = true;
    if (capsuleResultModal) capsuleResultModal.hidden = true;
    showScreen(btn.dataset.go);
  });
  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest('[data-go], .back-button, .round-control, button')) {
      e.preventDefault();
    }
  });

  // เสียง
  const audio = $('#bgMusic');
  audio.src = cfg.musicSrc;
  audio.volume = cfg.musicVolume;
  const postBlowCue = new Audio('assets/audio/post-blow-hit.m4a');
  postBlowCue.preload = 'auto';
  postBlowCue.volume = 0.25;
  const soundBtn = $('#soundBtn');
  const restartBtn = $('#restartBtn');
  let userMuted = false; // ผู้ใช้กดปิดเสียงเอง — ป้องกัน unlockAudioOnGesture เปิดกลับ
  soundBtn.addEventListener('click', async () => {
    ensureAudioContext();
    if (audio.paused) {
      userMuted = false;
      try {
        await audio.play();
        soundBtn.classList.remove('is-muted');
      } catch (_) {}
    } else {
      userMuted = true;
      audio.pause();
      soundBtn.classList.add('is-muted');
    }
  });
  audio.addEventListener('play', () => { soundBtn.classList.remove('is-muted'); soundBtn.setAttribute('aria-pressed', 'true'); });
  audio.addEventListener('pause', () => { soundBtn.classList.add('is-muted'); soundBtn.setAttribute('aria-pressed', 'false'); });
  restartBtn.addEventListener('click', resetAll);
  // againBtn listener is at the bottom of IIFE (handles hideFinalCard + resetAll)

  function unlockAudioOnGesture() {
    ensureAudioContext();
    // Force preload on iOS by playing and pausing immediately if not started yet
    if (audio.readyState === 0) {
      audio.play().then(() => {
        if (!started || currentScreen === 'cakeScreen') audio.pause();
      }).catch(() => {});
    }
    if (audio.paused && started && !userMuted && currentScreen !== 'cakeScreen') {
      audio.play().then(() => {
        soundBtn.classList.remove('is-muted');
      }).catch(() => {});
    }
  }
  window.addEventListener('pointerdown', unlockAudioOnGesture, { passive: true });
  window.addEventListener('touchstart', unlockAudioOnGesture, { passive: true });
  window.addEventListener('click', unlockAudioOnGesture, { passive: true });

  let audioContext = null;
  let birthdayNodes = [];
  let birthdayLoopTimer = 0;
  let audioFadeRAF = 0;

  function ensureAudioContext() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      if (!audioContext) audioContext = new AudioContextClass();
      if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
      return audioContext;
    } catch (_) {
      return null;
    }
  }

  function createTone(frequency, startAt, duration, volume = .05, type = 'sine') {
    const context = ensureAudioContext();
    if (!context) return null;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, startAt);
    gain.gain.setValueAtTime(.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(volume, startAt + .015);
    gain.gain.exponentialRampToValueAtTime(.0001, startAt + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + .03);
    return oscillator;
  }

  function playLighterSfx() {
    try {
      const context = ensureAudioContext();
      if (!context) return;
      const now = context.currentTime;

      // เสียงล้อหินเหล็กไฟ: noise สั้นคม ตามด้วยเสียงกลไกแกร๊ก
      const strikeDuration = .075;
      const strikeBuffer = context.createBuffer(1, Math.ceil(context.sampleRate * strikeDuration), context.sampleRate);
      const strikeData = strikeBuffer.getChannelData(0);
      for (let i = 0; i < strikeData.length; i++) {
        const envelope = Math.pow(1 - i / strikeData.length, 2.8);
        strikeData[i] = (Math.random() * 2 - 1) * envelope;
      }
      const strikeSource = context.createBufferSource();
      const strikeFilter = context.createBiquadFilter();
      const strikeGain = context.createGain();
      strikeSource.buffer = strikeBuffer;
      strikeFilter.type = 'highpass';
      strikeFilter.frequency.setValueAtTime(1900, now);
      strikeGain.gain.setValueAtTime(.1, now);
      strikeGain.gain.exponentialRampToValueAtTime(.0001, now + strikeDuration);
      strikeSource.connect(strikeFilter).connect(strikeGain).connect(context.destination);
      strikeSource.start(now);
      strikeSource.stop(now + strikeDuration);
      createTone(1280, now + .008, .055, .026, 'square');
      createTone(310, now + .025, .075, .028, 'triangle');

      // เสียงแก๊สติดไฟ: ลมหายใจสั้น ๆ ที่นุ่มกว่า noise เป่าเทียน
      const ignitionStart = now + .065;
      const ignitionDuration = .21;
      const ignitionBuffer = context.createBuffer(1, Math.ceil(context.sampleRate * ignitionDuration), context.sampleRate);
      const ignitionData = ignitionBuffer.getChannelData(0);
      for (let i = 0; i < ignitionData.length; i++) {
        const progress = i / ignitionData.length;
        const envelope = Math.sin(Math.PI * progress) * (1 - progress * .35);
        ignitionData[i] = (Math.random() * 2 - 1) * envelope;
      }
      const ignitionSource = context.createBufferSource();
      const ignitionFilter = context.createBiquadFilter();
      const ignitionGain = context.createGain();
      ignitionSource.buffer = ignitionBuffer;
      ignitionFilter.type = 'bandpass';
      ignitionFilter.frequency.setValueAtTime(720, ignitionStart);
      ignitionFilter.Q.setValueAtTime(.72, ignitionStart);
      ignitionGain.gain.setValueAtTime(.0001, ignitionStart);
      ignitionGain.gain.exponentialRampToValueAtTime(.052, ignitionStart + .035);
      ignitionGain.gain.exponentialRampToValueAtTime(.0001, ignitionStart + ignitionDuration);
      ignitionSource.connect(ignitionFilter).connect(ignitionGain).connect(context.destination);
      ignitionSource.start(ignitionStart);
      ignitionSource.stop(ignitionStart + ignitionDuration);
      createTone(112, ignitionStart, .18, .018, 'sine');
    } catch (_) {}
  }

  function playCountdownTick() {
    try {
      const context = ensureAudioContext();
      if (context) createTone(660, context.currentTime, .18, .045, 'sine');
    } catch (_) {}
  }

  function playNotificationSfx() {
    try {
      const context = ensureAudioContext();
      if (!context) return;
      createTone(880, context.currentTime, .22, .04, 'sine');
      createTone(1175, context.currentTime + .16, .32, .035, 'sine');
    } catch (_) {}
  }

  function playBlowSfx() {
    try {
      const context = ensureAudioContext();
      if (!context) return;
      const duration = .65;
      const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const envelope = Math.sin(Math.PI * (i / data.length));
        data[i] = (Math.random() * 2 - 1) * envelope;
      }
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      source.buffer = buffer;
      filter.type = 'lowpass';
      filter.frequency.value = 1350;
      gain.gain.value = .12;
      source.connect(filter).connect(gain).connect(context.destination);
      source.start();
    } catch (_) {}
  }

  function stopBirthdayMelody() {
    if (birthdayLoopTimer) {
      clearTimeout(birthdayLoopTimer);
      flowTimers.delete(birthdayLoopTimer);
      birthdayLoopTimer = 0;
    }
    birthdayNodes.forEach(node => { try { node.stop(); } catch (_) {} });
    birthdayNodes = [];
  }

  function playBirthdayMelodyCycle() {
    try {
      if (cakeState !== CAKE_STATES.WISH) return;
      const context = ensureAudioContext();
      if (!context) return;
      birthdayNodes = [];
      const notes = [
        [392,.28],[392,.18],[440,.48],[392,.48],[523,.48],[494,.86],
        [392,.28],[392,.18],[440,.48],[392,.48],[587,.48],[523,.86],
        [392,.28],[392,.18],[784,.48],[659,.48],[523,.48],[494,.48],[440,.82],
        [698,.28],[698,.18],[659,.48],[523,.48],[587,.48],[523,.9]
      ];
      let cursor = context.currentTime + .04;
      notes.forEach(([frequency, duration]) => {
        const node = createTone(frequency, cursor, duration, .1, 'sine');
        if (node) birthdayNodes.push(node);
        cursor += duration + .045;
      });
      const nextCycleDelay = Math.max(0, (cursor - context.currentTime + .14) * 1000);
      birthdayLoopTimer = scheduleFlow(() => {
        birthdayLoopTimer = 0;
        playBirthdayMelodyCycle();
      }, nextCycleDelay);
    } catch (_) {}
  }

  function playBirthdayMelody() {
    stopBirthdayMelody();
    playBirthdayMelodyCycle();
  }

  function fadeOutBackgroundMusic(duration = 1400) {
    cancelAnimationFrame(audioFadeRAF);
    if (audio.paused) return;
    const startVolume = audio.volume;
    const startTime = performance.now();
    const step = now => {
      const t = clamp((now - startTime) / duration, 0, 1);
      const progress = 1 - Math.pow(1 - t, 3);
      audio.volume = startVolume * (1 - progress);
      if (progress < 1) audioFadeRAF = requestAnimationFrame(step);
      else {
        audio.pause();
        audio.volume = cfg.musicVolume;
        audioFadeRAF = 0;
      }
    };
    audioFadeRAF = requestAnimationFrame(step);
  }

  function resetAll() {
    flowSession++;
    clearFlowTimers();
    started = false;
    userMuted = false;
    soundBtn.classList.remove('is-muted');
    soundBtn.setAttribute('aria-pressed', 'true');
    hideFinalCard();
    resetLetter();
    resetCakeFlow();
    stopEndingTransition();
    stopBirthdayMelody();
    cancelAnimationFrame(audioFadeRAF);
    audioFadeRAF = 0;
    visited = { gacha: false, game: false };
    const cakeUnlock = $('#cakeUnlockBtn');
    if (cakeUnlock) cakeUnlock.hidden = true;
    gameInitialized = false;
    gachaBusy = false;
    gachaDialBtn.classList.remove('turning');
    gachaDome.classList.remove('shake');
    if (droppedCapsuleBtn) droppedCapsuleBtn.hidden = true;
    couponModal.hidden = true;
    if (capsuleResultModal) capsuleResultModal.hidden = true;
    scanProgress = 0;
    updateScanUI(0);
    scanStatus.classList.remove('pop-status');
    $('#scanStatus').textContent = cfg.text.scanInstruction;
    $('#fingerprintBtn').classList.remove('holding', 'success');
    soundBtn.hidden = true;
    restartBtn.hidden = true;
    postBlowCue.pause();
    postBlowCue.currentTime = 0;
    postBlowCue.onended = null;
    audio.pause();
    audio.currentTime = 0;
    audio.src = cfg.musicSrc;
    audio.volume = cfg.musicVolume;
    showScreen('scanScreen', { force: true });
  }

  // Canvas พื้นหลัง: ambient / tunnel / heart-bg
  const spaceCanvas = $('#spaceCanvas');
  const sctx = spaceCanvas.getContext('2d');
  let sw = 0, sh = 0, dpr = 1;
  let mode = 'ambient';
  let stars = [];
  let modeStart = performance.now();
  let spaceRAF = 0;

  function resizeSpace() {
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    sw = innerWidth; sh = innerHeight;
    spaceCanvas.width = Math.round(sw * dpr);
    spaceCanvas.height = Math.round(sh * dpr);
    spaceCanvas.style.width = sw + 'px';
    spaceCanvas.style.height = sh + 'px';
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initStars();
  }
  function initStars() {
    const isMobile = sw < 600;
    const count = isMobile ? clamp(Math.floor((sw * sh) / 3200), 120, 260) : clamp(Math.floor((sw * sh) / 2500), 250, 480);
    stars = Array.from({ length: count }, () => resetStar({}, true));
  }
  function resetStar(star, randomZ = false) {
    star.x = (Math.random() - .5) * sw * 1.6;
    star.y = (Math.random() - .5) * sh * 1.6;
    star.z = randomZ ? Math.random() * sw + 1 : sw;
    star.pz = star.z;
    star.twinkle = Math.random() * Math.PI * 2;
    star.hue = Math.random() > .7 ? '155,114,255' : '255,120,200';
    return star;
  }
  function setMode(nextMode) {
    mode = nextMode;
    modeStart = performance.now();
    if (reducedMotionQuery.matches && !spaceRAF) spaceRAF = requestAnimationFrame(drawSpace);
  }

  let currentSpeed = 0.32;

  function drawSpace(now) {
    sctx.clearRect(0,0,sw,sh);
    const cx = sw/2, cy = sh/2;
    const grad = sctx.createRadialGradient(cx, cy*.9, 0, cx, cy, Math.max(sw,sh)*.75);
    grad.addColorStop(0, mode === 'tunnel' ? '#160820' : '#100718');
    grad.addColorStop(.55, '#090510');
    grad.addColorStop(1, '#040307');
    sctx.fillStyle = grad; sctx.fillRect(0,0,sw,sh);

    const elapsed = now - modeStart;
    let targetSpeed = 0.32;
    if (mode === 'tunnel') {
      const tunnelEase = clamp(elapsed / 1200, 0, 1);
      const smoothWarp = 1 - Math.pow(1 - tunnelEase, 2.5);
      targetSpeed = lerp(0.32, 28, smoothWarp);
    } else if (mode === 'heart-bg') {
      targetSpeed = 1.1;
    } else {
      targetSpeed = 0.32;
    }

    currentSpeed += (targetSpeed - currentSpeed) * 0.055;
    const speed = currentSpeed;

    for (const star of stars) {
      star.pz = star.z;
      star.z -= speed;
      if (star.z < 1) resetStar(star);
      const sx = cx + (star.x / star.z) * sw;
      const sy = cy + (star.y / star.z) * sw;
      if (sx < -80 || sx > sw+80 || sy < -80 || sy > sh+80) { resetStar(star); continue; }
      const depth = 1 - star.z / sw;
      const alpha = clamp(depth * 1.1 + (mode === 'ambient' ? .08 : .2), .08, .95);
      const hue = star.hue;
      const starRadius = mode === 'tunnel' ? clamp(depth * 2.2, .8, 2.8) : clamp(depth * 1.4, .4, 1.6);

      sctx.fillStyle = `rgba(${hue},${alpha})`;
      sctx.beginPath();
      sctx.arc(sx, sy, starRadius, 0, Math.PI * 2);
      sctx.fill();

      if (mode !== 'tunnel') {
        sctx.fillStyle = `rgba(255,220,242,${alpha * (.5 + .5*Math.sin(now*.002+star.twinkle))})`;
        sctx.fillRect(sx, sy, 1.2, 1.2);
      }
    }
    if (reducedMotionQuery.matches) spaceRAF = 0;
    else spaceRAF = requestAnimationFrame(drawSpace);
  }
  addEventListener('resize', () => {
    resizeSpace();
    if (reducedMotionQuery.matches && !spaceRAF) spaceRAF = requestAnimationFrame(drawSpace);
  }, { passive:true });
  resizeSpace();
  spaceRAF = requestAnimationFrame(drawSpace);

  // สแกนนิ้วแบบแตะค้าง
  const fpBtn = $('#fingerprintBtn');
  const ringValue = $('#ringValue');
  const scanPercent = $('#scanPercent');
  const scanStatus = $('#scanStatus');
  const circumference = 2 * Math.PI * 58;
  let holdStart = 0;
  let holdRAF = 0;
  let holding = false;

  function updateScanUI(p) {
    scanProgress = clamp(p, 0, 1);
    ringValue.style.strokeDashoffset = String(circumference * (1 - scanProgress));
    scanPercent.textContent = Math.round(scanProgress * 100) + '%';
  }

  function beginHold(e) {
    if (started) return;
    ensureAudioContext();
    holding = true;
    holdStart = performance.now() - scanProgress * cfg.scanHoldMs;
    fpBtn.setPointerCapture?.(e.pointerId);
    fpBtn.classList.add('holding');
    scanStatus.textContent = cfg.text.scanChecking;
    const tick = now => {
      if (!holding) return;
      const p = (now - holdStart) / cfg.scanHoldMs;
      updateScanUI(p);
      if (p >= 1) finishScan(); else holdRAF = requestAnimationFrame(tick);
    };
    holdRAF = requestAnimationFrame(tick);
  }

  function cancelHold(e) {
    if (!holding || started) return;
    holding = false;
    cancelAnimationFrame(holdRAF);
    fpBtn.classList.remove('holding');
    if (scanProgress < 1) {
      scanStatus.textContent = cfg.text.scanRetry;
      const start = scanProgress;
      const t0 = performance.now();
      const rollback = now => {
        const t = clamp((now - t0) / 420, 0, 1);
        updateScanUI(start * (1 - t));
        if (t < 1 && !holding) requestAnimationFrame(rollback);
        else if (!holding && !started) scanStatus.textContent = cfg.text.scanInstruction;
      };
      requestAnimationFrame(rollback);
    }
  }

  function burstScanSparks() {
    const rect = fpBtn.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    for (let i = 0; i < 32; i++) {
      const s = document.createElement('i');
      s.className = 'spark';
      s.style.left = cx + 'px';
      s.style.top = cy + 'px';
      const ang = Math.random() * Math.PI * 2;
      const dist = 50 + Math.random() * 130;
      s.style.setProperty('--sx', `${Math.cos(ang) * dist}px`);
      s.style.setProperty('--sy', `${Math.sin(ang) * dist}px`);
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 850);
    }
  }

  async function finishScan() {
    holding = false;
    started = true;
    cancelAnimationFrame(holdRAF);
    fpBtn.classList.remove('holding');
    fpBtn.classList.add('success');
    updateScanUI(1);
    scanPercent.textContent = `${cfg.name || 'เค้ก'} 100%`;
    scanStatus.textContent = cfg.text.scanSuccess;
    scanStatus.classList.add('pop-status');
    burstScanSparks();
    if (navigator.vibrate) navigator.vibrate([40,35,80]);
    scheduleFlow(() => { scanStatus.textContent = cfg.text.scanOpening; }, 650);
    scheduleFlow(() => {
      showScreen('tunnelScreen');
      if (!userMuted) {
        audio.play().then(() => {
          soundBtn.classList.remove('is-muted');
        }).catch(() => {});
      }
      soundBtn.hidden = false;
      restartBtn.hidden = false;
      scheduleFlow(() => showScreen('heartScreen'), 3200);
    }, 1400);
  }

  fpBtn.addEventListener('pointerdown', beginHold);
  fpBtn.addEventListener('pointerup', cancelHold);
  fpBtn.addEventListener('pointercancel', cancelHold);
  fpBtn.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') cancelHold(e); });
  fpBtn.addEventListener('contextmenu', e => e.preventDefault());
  fpBtn.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && !started) {
      e.preventDefault();
      finishScan();
    }
  });

  // หัวใจอนุภาค
  const heartCanvas = $('#heartCanvas');
  const hctx = heartCanvas.getContext('2d');
  let heartParticles = [];
  let heartReady = false;
  let heartRAF = 0;
  let hw=0, hh=0, hdpr=1;
  let gatherStartTime = 0;

  function resizeHeart() {
    const rect = heartCanvas.getBoundingClientRect();
    hdpr = Math.min(1.5, devicePixelRatio || 1);
    hw = rect.width; hh = rect.height;
    heartCanvas.width = Math.round(hw*hdpr); heartCanvas.height = Math.round(hh*hdpr);
    hctx.setTransform(hdpr,0,0,hdpr,0,0);
    buildHeartParticles();
  }
  function heartPoint3D(t) {
    const hx = 18.8 * Math.pow(Math.sin(t), 3);
    const hy = (12.2 * Math.cos(t) - 4.5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 0.92;
    const hz = (Math.random() - 0.5) * 14 * Math.sqrt(Math.max(0.08, 1 - (hy * hy) / 240));
    return { x: hx, y: hy, z: hz };
  }

  function buildHeartParticles() {
    if (!hw || !hh) return;
    const isMobile = hw < 600;
    const count = isMobile ? clamp(Math.floor((hw * hh) / 1600), 220, 380) : clamp(Math.floor((hw * hh) / 1200), 450, 680);
    const heartScale = Math.min(hw / 44, hh / 40);

    heartParticles = Array.from({ length: count }, (_, i) => {
      const isPassingStar = Math.random() < 0.22;
      const t = Math.random() * Math.PI * 2;
      const p3d = heartPoint3D(t);
      const fill = Math.pow(Math.random(), 0.52);

      const targetX = p3d.x * heartScale * fill;
      const targetY = -p3d.y * heartScale * fill - hh * 0.015;
      const targetZ = p3d.z * heartScale * fill;

      const angle = Math.random() * Math.PI * 2;
      const radiusMult = 1.2 + Math.random() * 0.8;
      const radius = Math.max(hw, hh) * radiusMult;

      const sx = Math.cos(angle) * radius;
      const sy = Math.sin(angle) * radius;
      const sz = (Math.random() - 0.5) * radius;

      // ดาวที่วิ่งทะลุผ่านไป: จุดปลายทางจะเลยพุ่งข้ามอวกาศไปอีกฝั่ง
      const tx = isPassingStar ? -sx * (1.1 + Math.random() * 0.4) : targetX;
      const ty = isPassingStar ? -sy * (1.1 + Math.random() * 0.4) : targetY;
      const tz = isPassingStar ? -sz * (1.1 + Math.random() * 0.4) : targetZ;

      const waveGroup = isPassingStar ? Math.random() : (fill > 0.8 ? (i % 2) * 0.25 : 0.15 + (i % 4) * 0.22);
      const delay = waveGroup * 1200 + Math.random() * 220;
      const duration = 950 + Math.random() * 480;

      return {
        isPassingStar,
        sx, sy, sz,
        tx, ty, tz,
        prevScreenX: null,
        prevScreenY: null,
        delay,
        duration,
        phase: Math.random() * Math.PI * 2,
        size: 0.8 + Math.random() * 2.1
      };
    });
  }

  function drawHeart(now) {
    if (!heartReady || currentScreen !== 'heartScreen') { heartRAF = 0; return; }
    hctx.clearRect(0, 0, hw, hh);
    const cx = hw / 2, cy = hh / 2;

    const gatherElapsed = now - gatherStartTime;
    const GATHER_DURATION = 2100;
    const overallProgress = clamp(gatherElapsed / GATHER_DURATION, 0, 1);

    const pulseIntensity = lerp(0, 0.022, overallProgress);
    const pulse = 1 + Math.sin(now * 0.0018) * pulseIntensity;

    if (overallProgress > 0.2) {
      const ringAlpha = clamp((overallProgress - 0.2) / 0.8, 0, 1);
      hctx.save();
      hctx.translate(cx, cy + hh * .21);
      hctx.scale(1, .28);
      hctx.rotate(now * .00008);
      for (let r = 0; r < 4; r++) {
        hctx.beginPath();
        hctx.ellipse(0, 0, hw * (.23 + r * .035), hw * (.23 + r * .035), 0, 0, Math.PI * 2);
        hctx.strokeStyle = `rgba(${r % 2 ? '155,114,255' : '255,120,200'},${(.22 - r * .035) * ringAlpha})`;
        hctx.lineWidth = 1.2;
        hctx.stroke();
      }
      hctx.restore();
    }

    // หันหน้าตรง 100% ขณะดาวกำลังพุ่งหยุดประกอบร่างเป็นหัวใจ
    // และเริ่มหมุน 360 องศาเมื่อดาวพุ่งประกอบร่างจนครบหัวใจแล้วเท่านั้น (overallProgress = 1)
    const rotateElapsed = Math.max(0, gatherElapsed - GATHER_DURATION);
    const rotSpeedMult = clamp(rotateElapsed / 1000, 0, 1);
    const rotY = reducedMotionQuery.matches ? 0 : rotateElapsed * 0.00015 * rotSpeedMult;
    const rotX = reducedMotionQuery.matches ? 0 : Math.sin(rotateElapsed * 0.00009) * 0.12 * rotSpeedMult;
    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
    const perspective = Math.max(hw, hh) * 0.85;

    const renderList = [];

    for (const p of heartParticles) {
      const pTime = gatherElapsed - p.delay;
      const pProgress = clamp(pTime / p.duration, 0, 1);
      const ease = reducedMotionQuery.matches ? 1 : 1 - Math.pow(1 - pProgress, 3.2);

      const curX = lerp(p.sx, p.tx, ease);
      const curY = lerp(p.sy, p.ty, ease);
      const curZ = lerp(p.sz, p.tz, ease);

      const px = curX * pulse;
      const py = curY * pulse;
      const pz = curZ * pulse;

      const x1 = px * cosY + pz * sinY;
      const z1 = -px * sinY + pz * cosY;

      const y1 = py * cosX - z1 * sinX;
      const z2 = py * sinX + z1 * cosX;

      const scale3d = perspective / (perspective + z2);
      const screenX = cx + x1 * scale3d;
      const screenY = cy + y1 * scale3d;

      renderList.push({
        particle: p,
        screenX,
        screenY,
        z: z2,
        scale3d,
        pProgress,
        phase: p.phase,
        size: p.size * scale3d
      });
    }

    renderList.sort((a, b) => b.z - a.z);

    for (const item of renderList) {
      const p = item.particle;
      const depthNorm = clamp(-item.z / (hw * 0.35), -1, 1);
      const twinkle = .5 + .5 * Math.sin(now * 0.0035 + item.phase);
      const baseAlpha = p.isPassingStar ? (1 - item.pProgress) : (item.pProgress < 0.08 ? item.pProgress / 0.08 : 1);
      const alpha = clamp((.38 + .42 * twinkle + depthNorm * 0.22) * baseAlpha, 0.12, 0.96);
      const color = item.phase > Math.PI ? '155,114,255' : '255,120,200';

      // วาดหางดาวพุ่งนุ่มๆ ช่วงพุ่งเข้ามารวมตัว (เบา บาง มองสบายตา ไม่แลค 60 FPS)
      if (item.pProgress > 0.02 && item.pProgress < 0.92 && p.prevScreenX !== null) {
        const dx = item.screenX - p.prevScreenX;
        const dy = item.screenY - p.prevScreenY;
        if (dx * dx + dy * dy > 0.6) {
          const tailAlpha = (1 - item.pProgress) * 0.35 * alpha;
          hctx.strokeStyle = `rgba(${color},${tailAlpha})`;
          hctx.lineWidth = Math.max(0.5, item.size * 0.6);
          hctx.beginPath();
          hctx.moveTo(item.screenX - dx * 0.45, item.screenY - dy * 0.45);
          hctx.lineTo(item.screenX, item.screenY);
          hctx.stroke();
        }
      }

      p.prevScreenX = item.screenX;
      p.prevScreenY = item.screenY;

      // วาดดวงดาวจุดระยิบระยับ (ไม่ใช้ shadowBlur ในลูปเพื่อประสิทธิภาพ 60 FPS)
      hctx.fillStyle = `rgba(${color},${alpha})`;
      hctx.beginPath();
      hctx.arc(item.screenX, item.screenY, Math.max(.5, item.size), 0, Math.PI * 2);
      hctx.fill();

      // Soft outer glow ring (น้ำหนักเบา ไม่กระตุก)
      if (depthNorm > 0.15) {
        hctx.fillStyle = `rgba(${color},${alpha * 0.28})`;
        hctx.beginPath();
        hctx.arc(item.screenX, item.screenY, Math.max(.8, item.size * 1.6), 0, Math.PI * 2);
        hctx.fill();
      }
    }

    if (reducedMotionQuery.matches) heartRAF = 0;
    else heartRAF = requestAnimationFrame(drawHeart);
  }
  function stopHeart() {
    cancelAnimationFrame(heartRAF);
    heartRAF = 0;
  }
  function initHeart() {
    gatherStartTime = performance.now();
    if (!heartReady) {
      heartReady = true;
      resizeHeart();
      heartRAF = requestAnimationFrame(drawHeart);
    } else {
      buildHeartParticles();
      resizeHeart();
      if (!heartRAF) heartRAF = requestAnimationFrame(drawHeart);
    }
  }
  addEventListener('resize', () => { if (heartReady) resizeHeart(); }, {passive:true});

  // เมนูรอบหัวใจ 2 ปุ่ม: แตะเลือกก่อน แล้วแตะซ้ำเพื่อเปิด
  const orbitItems = $$('.orbit-item', orbit);
  let selectedIndex = null;
  let orbitRAF = 0;

  const makeItemState = () => ({ x: 0, y: 0, scale: 1, opacity: 1, blur: 0, z: 5, isFront: true });
  const currentItemStates = orbitItems.map(makeItemState);
  const targetItemStates = orbitItems.map(makeItemState);

  function calculateTargetStates() {
    if (currentScreen !== 'heartScreen') return;
    const rect = orbit.getBoundingClientRect();
    const radiusX = clamp(rect.width * .26, 90, 210);
    const radiusY = clamp(rect.height * .08, 35, 70);

    if (selectedIndex === null) {
      orbitItems.forEach((item, index) => {
        const side = item.id === 'gameMenuBtn' ? -1 : 1;
        targetItemStates[index] = { x: side * radiusX, y: rect.height * .08, scale: .95, opacity: 1, blur: 0, z: 6, isFront: true };
      });
    } else {
      const otherIndex = selectedIndex === 0 ? 1 : 0;
      const otherSide = orbitItems[otherIndex].id === 'gameMenuBtn' ? -1 : 1;
      targetItemStates[selectedIndex] = { x: 0, y: rect.height * .12, scale: 1.12, opacity: 1, blur: 0, z: 10, isFront: true };
      targetItemStates[otherIndex] = { x: otherSide * radiusX * 1.15, y: -radiusY, scale: .72, opacity: .32, blur: 1.5, z: 2, isFront: false };
    }
  }

  function updateOrbit() {
    if (currentScreen !== 'heartScreen') {
      orbitRAF = 0;
      return;
    }

    calculateTargetStates();

    let needsNextFrame = false;
    orbitItems.forEach((item, i) => {
      const cur = currentItemStates[i];
      const tar = targetItemStates[i];

      const speed = reducedMotionQuery.matches ? 1 : .09;
      cur.x += (tar.x - cur.x) * speed;
      cur.y += (tar.y - cur.y) * speed;
      cur.scale += (tar.scale - cur.scale) * speed;
      cur.opacity += (tar.opacity - cur.opacity) * speed;
      cur.blur += (tar.blur - cur.blur) * speed;

      if (
        Math.abs(tar.x - cur.x) > 0.2 ||
        Math.abs(tar.y - cur.y) > 0.2 ||
        Math.abs(tar.scale - cur.scale) > 0.002 ||
        Math.abs(tar.opacity - cur.opacity) > 0.005
      ) {
        needsNextFrame = true;
      }

      item.style.setProperty('--x', `${cur.x.toFixed(1)}px`);
      item.style.setProperty('--y', `${cur.y.toFixed(1)}px`);
      item.style.setProperty('--scale', cur.scale.toFixed(3));
      item.style.setProperty('--opacity', cur.opacity.toFixed(3));
      item.style.setProperty('--blur', `${cur.blur.toFixed(1)}px`);
      item.style.setProperty('--z', String(tar.z));

      item.classList.toggle('front', tar.isFront);
      item.classList.toggle('selected', selectedIndex === i);
      item.classList.toggle('dimmed', selectedIndex !== null && selectedIndex !== i);
      item.setAttribute('aria-pressed', selectedIndex === i ? 'true' : 'false');
    });

    if (needsNextFrame) {
      orbitRAF = requestAnimationFrame(updateOrbit);
    } else {
      orbitRAF = 0;
    }
  }

  function startOrbitAnimation() {
    calculateTargetStates();
    if (!orbitRAF) orbitRAF = requestAnimationFrame(updateOrbit);
  }

  function resetOrbitState() {
    selectedIndex = null;
    orbitItems.forEach(item => item.setAttribute('aria-pressed', 'false'));
    calculateTargetStates();
    if (!orbitRAF) orbitRAF = requestAnimationFrame(updateOrbit);
  }

  addEventListener('resize', () => {
    if (currentScreen === 'heartScreen') startOrbitAnimation();
  }, { passive: true });

  orbitItems.forEach((btn, index) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      if (selectedIndex !== index) {
        // ครั้งแรก หรือแตะอีกฝั่งที่ยังเป็นตัวใสอยู่:
        // หมุนขยับมาด้านหน้านิดนึง เด่น/เข้ม อีกตัวถอยไปเป็นตัวใส!
        selectedIndex = index;
        startOrbitAnimation();
        if (navigator.vibrate) navigator.vibrate(30);
      } else {
        // กดซ้ำตัวเดิมที่หมุนมาด้านหน้าแล้ว -> เปิดเข้าหน้านั้นเลย!
        showScreen(btn.dataset.target);
      }
    });
  });

  // ตู้สุ่มกาชาปอง

  // เสียงหมุนกาชาปอง: เสียงกลไกแกร๊กๆ หมุนเฟือง + ลูกบอลกระทบกัน
  function playGachaSpinSfx() {
    try {
      const context = ensureAudioContext();
      if (!context) return;
      const now = context.currentTime;

      // เสียงฟันเฟืองแกร๊กๆ 5 จังหวะ (เหมือนหมุนคันโยก)
      for (let i = 0; i < 5; i++) {
        const t = now + i * 0.12;
        const clickDur = 0.04;
        const clickBuf = context.createBuffer(1, Math.ceil(context.sampleRate * clickDur), context.sampleRate);
        const clickData = clickBuf.getChannelData(0);
        for (let j = 0; j < clickData.length; j++) {
          clickData[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / clickData.length, 4);
        }
        const src = context.createBufferSource();
        const filt = context.createBiquadFilter();
        const gain = context.createGain();
        src.buffer = clickBuf;
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(1400 + i * 200, t);
        filt.Q.setValueAtTime(2.5, t);
        gain.gain.setValueAtTime(0.12 + i * 0.015, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + clickDur);
        src.connect(filt).connect(gain).connect(context.destination);
        src.start(t);
        src.stop(t + clickDur + 0.01);
      }

      // เสียง rumble ลูกบอลกลิ้งกระทบกัน
      const rumbleDur = 0.55;
      const rumbleBuf = context.createBuffer(1, Math.ceil(context.sampleRate * rumbleDur), context.sampleRate);
      const rumbleData = rumbleBuf.getChannelData(0);
      for (let i = 0; i < rumbleData.length; i++) {
        const env = Math.sin(Math.PI * (i / rumbleData.length)) * 0.7;
        rumbleData[i] = (Math.random() * 2 - 1) * env;
      }
      const rumbleSrc = context.createBufferSource();
      const rumbleFilt = context.createBiquadFilter();
      const rumbleGain = context.createGain();
      rumbleSrc.buffer = rumbleBuf;
      rumbleFilt.type = 'lowpass';
      rumbleFilt.frequency.setValueAtTime(480, now + 0.15);
      rumbleGain.gain.setValueAtTime(0.0001, now + 0.15);
      rumbleGain.gain.exponentialRampToValueAtTime(0.08, now + 0.3);
      rumbleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15 + rumbleDur);
      rumbleSrc.connect(rumbleFilt).connect(rumbleGain).connect(context.destination);
      rumbleSrc.start(now + 0.15);
      rumbleSrc.stop(now + 0.15 + rumbleDur + 0.02);

      // เสียง "ตุ้ง" ตอนไข่ตกออกมา
      const dropTime = now + 0.75;
      createTone(180, dropTime, 0.18, 0.07, 'sine');
      createTone(120, dropTime + 0.05, 0.12, 0.05, 'triangle');
    } catch (_) {}
  }

  // เสียงเปิดไข่กาชาปอง: ป๊อก! + ระยิบริ้วๆ
  function playGachaOpenSfx() {
    try {
      const context = ensureAudioContext();
      if (!context) return;
      const now = context.currentTime;

      // เสียง "ป๊อก" แตกออก
      const popDur = 0.08;
      const popBuf = context.createBuffer(1, Math.ceil(context.sampleRate * popDur), context.sampleRate);
      const popData = popBuf.getChannelData(0);
      for (let i = 0; i < popData.length; i++) {
        popData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / popData.length, 2);
      }
      const popSrc = context.createBufferSource();
      const popFilt = context.createBiquadFilter();
      const popGain = context.createGain();
      popSrc.buffer = popBuf;
      popFilt.type = 'highpass';
      popFilt.frequency.setValueAtTime(1200, now);
      popGain.gain.setValueAtTime(0.14, now);
      popGain.gain.exponentialRampToValueAtTime(0.0001, now + popDur);
      popSrc.connect(popFilt).connect(popGain).connect(context.destination);
      popSrc.start(now);
      popSrc.stop(now + popDur + 0.01);

      // เสียงริ้วๆ sparkle ขึ้นโน้ตสูง
      createTone(880, now + 0.04, 0.15, 0.04, 'sine');
      createTone(1175, now + 0.1, 0.18, 0.035, 'sine');
      createTone(1318, now + 0.18, 0.22, 0.03, 'sine');
      createTone(1760, now + 0.28, 0.28, 0.025, 'sine');
    } catch (_) {}
  }

  function spinGacha() {
    if (gachaBusy) return;
    gachaBusy = true;
    if (droppedCapsuleBtn) droppedCapsuleBtn.hidden = true;
    if (capsuleResultModal) capsuleResultModal.hidden = true;

    // 1. หมุนคันโยก 118 องศาสไตล์ gacha-message.vercel.app & เขย่าโหลกาชาปอง
    gachaDialBtn.classList.add('turning');
    gachaDome.classList.add('shake');
    playGachaSpinSfx();
    if (navigator.vibrate) navigator.vibrate([30, 40, 60]);

    scheduleFlow(() => {
      gachaDialBtn.classList.remove('turning');
      gachaDome.classList.remove('shake');

      // 2. ไข่กาชาปองตกลงมาจากช่อง chute ด้วย outputDrop animation
      if (droppedCapsuleBtn) droppedCapsuleBtn.hidden = false;
      if (navigator.vibrate) navigator.vibrate([50, 30, 50]);
      gachaBusy = false;

      // 3. แสดงป๊อปอัพแจ้งเตือนว่าหมุนได้ไข่กาชาปองแล้ว พร้อมปุ่มเปิด!
      scheduleFlow(() => {
        if (capsuleResultModal) capsuleResultModal.hidden = false;
      }, 500);
    }, 850);
  }

  function revealCoupon() {
    if (capsuleResultModal) capsuleResultModal.hidden = true;
    if (droppedCapsuleBtn) droppedCapsuleBtn.hidden = true;
    // ระเบิดละอองดาว + สั่นสะเทือน + เสียงเปิดไข่
    playGachaOpenSfx();
    burstScanSparks();
    if (navigator.vibrate) navigator.vibrate([40, 50, 80]);

    // อ่านข้อมูลคูปองจาก config.gachaConfig
    const gachaCfg = cfg.gachaConfig || {};
    const coupons = gachaCfg.coupons || [];
    const lockedIdx = gachaCfg.lockedIndex !== undefined ? gachaCfg.lockedIndex : 0;
    const coupon = coupons[lockedIdx] || coupons[0] || {
      title: 'คูปอง "จุ๊บ" ฟรี ตลอดชีพ',
      image: "assets/photos/coupon-ticket-handdrawn-v2.png",
      description: "คูปองนี้ใช้เมื่อไหร่ก็ได้ ไม่มีวันหมดอายุเลยนะ"
    };

    const couponImgEl = $('#couponImage');
    if (couponImgEl) couponImgEl.src = coupon.image || 'assets/photos/coupon-ticket-handdrawn-v2.png';
    const couponDescEl = $('#couponDesc');
    if (couponDescEl) couponDescEl.textContent = coupon.description || "คูปองนี้ใช้เมื่อไหร่ก็ได้ ไม่มีวันหมดอายุเลยนะ";

    couponModal.hidden = false;
  }

  gachaDialBtn.addEventListener('click', spinGacha);
  if (droppedCapsuleBtn) droppedCapsuleBtn.addEventListener('click', revealCoupon);
  if (openCapsuleModalBtn) openCapsuleModalBtn.addEventListener('click', revealCoupon);
  if (closeCapsuleResultBtn) closeCapsuleResultBtn.addEventListener('click', () => {
    if (capsuleResultModal) capsuleResultModal.hidden = true;
  });

  const downloadCouponBtn = $('#downloadCouponBtn');
  if (downloadCouponBtn) {
    downloadCouponBtn.addEventListener('click', () => {
      const couponImgEl = $('#couponImage');
      if (!couponImgEl) return;

      const downloadDirectly = () => {
        const src = couponImgEl.getAttribute('src') || 'assets/photos/coupon-ticket-handdrawn-v2.png';
        const link = document.createElement('a');
        link.href = src;
        link.download = 'คูปองพิเศษสำหรับเค้ก.png';
        document.body.appendChild(link);
        link.click();
        link.remove();
      };

      try {
        const canvas = document.createElement('canvas');
        canvas.width = couponImgEl.naturalWidth || 800;
        canvas.height = couponImgEl.naturalHeight || 600;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(couponImgEl, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(blob => {
          if (!blob) {
            downloadDirectly();
            return;
          }
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'คูปองพิเศษสำหรับเค้ก.png';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }, 'image/png');
      } catch (_) {
        downloadDirectly();
      }
      if (navigator.vibrate) navigator.vibrate([30, 45]);
    });
  }

  closeCouponBtn.addEventListener('click', () => { couponModal.hidden = true; });
  spinAgainBtn.addEventListener('click', () => {
    couponModal.hidden = true;
    spinGacha();
  });
  couponModal.addEventListener('click', (e) => {
    if (e.target === couponModal) couponModal.hidden = true;
  });

  // เกมจับคู่
  const grid = $('#memoryGrid');
  const movesText = $('#movesText');
  const pairsText = $('#pairsText');
  const gameMessage = $('#gameMessage');
  const gameComplete = $('#gameComplete');
  let cards = [];
  let firstCard = null;
  let secondCard = null;
  let locked = false;
  let moves = 0;
  let pairs = 0;

  function shuffle(arr) {
    for (let i=arr.length-1;i>0;i--) { const j=Math.floor(Math.random()*(i+1)); [arr[i],arr[j]]=[arr[j],arr[i]]; }
    return arr;
  }
  function updateGameStatus() {
    movesText.textContent = `${cfg.text.gameMovesLabel}: ${moves}`;
    pairsText.textContent = `${cfg.text.gamePairsLabel}: ${pairs} / ${cfg.photos.length} คู่`;
  }
  function initGame(force=false) {
    if (gameInitialized && !force) return;
    gameInitialized = true; grid.innerHTML=''; cards=[]; gameComplete.hidden=true; gameMessage.textContent='';
    firstCard=secondCard=null; locked=false; moves=0; pairs=0; updateGameStatus();
    const deck = shuffle(cfg.photos.flatMap((src,index)=>[
      {src,key:index,id:`${index}-a`},{src,key:index,id:`${index}-b`}
    ]));
    cards = deck.map((data,index) => {
      const btn=document.createElement('button'); btn.className='memory-card'; btn.type='button'; btn.dataset.key=data.key; btn.style.setProperty('--delay', `${index*45}ms`);
      const inner = document.createElement('span'); inner.className = 'card-inner';
      const back = document.createElement('span'); back.className = 'card-face card-back';
      const front = document.createElement('span'); front.className = 'card-face card-front';
      const img = document.createElement('img');
      img.src = data.src; img.alt = `รูปสำหรับเกมจับคู่ ${data.key+1}`; img.draggable = false;
      front.appendChild(img); inner.append(back, front); btn.appendChild(inner);
      btn.addEventListener('click',()=>flipCard(btn)); grid.appendChild(btn); return btn;
    });
  }
  function flipCard(card) {
    if(locked || card===firstCard || card.classList.contains('matched')) return;
    card.classList.add('flipped');
    gameMessage.textContent = '';
    if(!firstCard){ firstCard=card; return; }
    secondCard=card; moves++; updateGameStatus(); locked=true;
    if(firstCard.dataset.key===secondCard.dataset.key){
      scheduleFlow(matchPair, 420);
    } else {
      gameMessage.textContent=cfg.text.gameWrong;
      firstCard.classList.add('wrong'); secondCard.classList.add('wrong');
      scheduleFlow(() => {
        firstCard.classList.remove('flipped','wrong'); secondCard.classList.remove('flipped','wrong');
        firstCard=secondCard=null; locked=false;
      }, 930);
    }
  }
  function matchPair() {
    const a=firstCard,b=secondCard;
    a.classList.add('matched','correct'); b.classList.add('matched','correct');
    burstBetween(a,b); pairs++; updateGameStatus(); gameMessage.textContent=cfg.text.gameCorrect;
    firstCard=secondCard=null; locked=false;
    scheduleFlow(() => { a.classList.remove('correct'); b.classList.remove('correct'); }, 750);
    if(pairs===cfg.photos.length) scheduleFlow(celebrateGame, 700);
  }
  function burstBetween(a,b) {
    const ra=a.getBoundingClientRect(), rb=b.getBoundingClientRect();
    const x=(ra.left+ra.width/2+rb.left+rb.width/2)/2, y=(ra.top+ra.height/2+rb.top+rb.height/2)/2;
    for(let i=0;i<24;i++){
      const s=document.createElement('i'); s.className='spark'; s.style.left=x+'px'; s.style.top=y+'px';
      const ang=Math.random()*Math.PI*2, dist=35+Math.random()*80;
      s.style.setProperty('--sx',`${Math.cos(ang)*dist}px`); s.style.setProperty('--sy',`${Math.sin(ang)*dist}px`);
      document.body.appendChild(s); setTimeout(()=>s.remove(),850);
    }
  }
  function celebrateGame() {
    locked=true; gameMessage.textContent='';
    const board=grid.getBoundingClientRect(); const cx=board.left+board.width/2, cy=board.top+board.height/2;
    cards.forEach((card,i)=>{
      const r=card.getBoundingClientRect(); const t=(i/cards.length)*Math.PI*2;
      const hx=16*Math.pow(Math.sin(t),3), hy=13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t);
      const scale=Math.min(board.width/42,board.height/38);
      const tx=cx+hx*scale, ty=cy-hy*scale;
      card.style.setProperty('--celebrate-x',`${tx-(r.left+r.width/2)}px`);
      card.style.setProperty('--celebrate-y',`${ty-(r.top+r.height/2)}px`);
      card.style.setProperty('--celebrate-r',`${(Math.random()-.5)*18}deg`);
      scheduleFlow(() => card.classList.add('celebrate'), i * 25);
    });
    scheduleFlow(() => { gameComplete.hidden=false; locked=false; }, 1100);
  }
  $('#resetGameBtn').addEventListener('click',()=>{ gameInitialized=false; initGame(true); });

  // จุดเทียน ขอพร เป่าเค้ก และ Notification
  const cakeUnlockBtn = $('#cakeUnlockBtn');
  const cakeArt = $('#cakeArt');
  const cakeStatus = $('#cakeStatus');
  const cakeActionBtn = $('#cakeActionBtn');
  const cakeLighter = $('#cakeLighter');
  const messageNotification = $('#messageNotification');
  const messageNotificationBtn = $('#messageNotificationBtn');

  function setCakeState(nextState) {
    cakeState = nextState;
    cakeArt.dataset.state = nextState;
  }

  function resetCakeFlow() {
    setCakeState(CAKE_STATES.UNLIT);
    cakeArt.classList.remove('is-lighting', 'is-lit-left', 'is-lit-right', 'is-blowing', 'is-blown');
    cakeLighter.hidden = true;
    cakeStatus.classList.remove('is-counting');
    cakeStatus.textContent = cfg.text.cakeIntro;
    cakeActionBtn.textContent = cfg.text.cakeLightButton;
    cakeActionBtn.hidden = false;
    cakeActionBtn.disabled = false;
    messageNotification.classList.remove('is-visible');
    messageNotification.hidden = true;
  }

  function enterCakeScreen() {
    if (cakeState !== CAKE_STATES.UNLIT) resetCakeFlow();
    cancelAnimationFrame(audioFadeRAF);
    audio.pause();
    const title = $('#cakeTitle');
    scheduleFlow(() => title?.focus({ preventScroll: true }), 80);
  }

  function lightCandles() {
    if (cakeState !== CAKE_STATES.UNLIT) return;
    ensureAudioContext();
    cancelAnimationFrame(audioFadeRAF);
    audio.pause();
    setCakeState(CAKE_STATES.LIGHTING);
    cakeStatus.textContent = cfg.text.cakeLighting;
    cakeActionBtn.disabled = true;
    cakeLighter.hidden = reducedMotionQuery.matches;
    cakeArt.classList.add('is-lighting');

    const leftDelay = reducedMotionQuery.matches ? 80 : 450;
    const rightDelay = reducedMotionQuery.matches ? 180 : 950;
    const wishDelay = reducedMotionQuery.matches ? 320 : 1800;

    scheduleFlow(playLighterSfx, reducedMotionQuery.matches ? 0 : 360);
    scheduleFlow(() => cakeArt.classList.add('is-lit-left'), leftDelay);
    scheduleFlow(playLighterSfx, reducedMotionQuery.matches ? 100 : 860);
    scheduleFlow(() => {
      cakeArt.classList.add('is-lit-right');
    }, rightDelay);
    scheduleFlow(() => {
      cakeArt.classList.remove('is-lighting');
      cakeLighter.hidden = true;
      setCakeState(CAKE_STATES.WISH);
      cakeStatus.textContent = cfg.text.cakeWish;
      cakeActionBtn.textContent = cfg.text.cakeBlowButton;
      cakeActionBtn.disabled = false;
      playBirthdayMelody();
    }, wishDelay);
  }

  function startBlowCountdown() {
    if (cakeState !== CAKE_STATES.WISH) return;
    stopBirthdayMelody();
    setCakeState(CAKE_STATES.COUNTDOWN);
    cakeActionBtn.hidden = true;
    cakeActionBtn.disabled = true;
    cakeStatus.classList.add('is-counting');
    cakeStatus.textContent = '3';
    playCountdownTick();
    scheduleFlow(() => { cakeStatus.textContent = '2'; playCountdownTick(); }, 700);
    scheduleFlow(() => { cakeStatus.textContent = '1'; playCountdownTick(); }, 1400);
    scheduleFlow(blowCandles, 2100);
  }

  async function resumeBackgroundMusicAfterBlow() {
    if (userMuted) return;
    const targetVolume = cfg.musicVolume;
    audio.volume = 0;
    soundBtn.hidden = false;
    try { await audio.play(); }
    catch (_) {
      soundBtn.classList.add('is-muted');
      soundBtn.setAttribute('aria-pressed', 'false');
      return;
    }
    cancelAnimationFrame(audioFadeRAF);
    const startTime = performance.now();
    const fadeInDuration = 1600;
    const step = now => {
      const t = clamp((now - startTime) / fadeInDuration, 0, 1);
      const progress = 1 - Math.pow(1 - t, 3);
      audio.volume = targetVolume * progress;
      if (t < 1) audioFadeRAF = requestAnimationFrame(step);
      else audioFadeRAF = 0;
    };
    audioFadeRAF = requestAnimationFrame(step);
  }

  function playPostBlowCueThenMusic() {
    try {
      postBlowCue.pause();
      postBlowCue.currentTime = 0;
      postBlowCue.onended = () => {
        postBlowCue.onended = null;
        scheduleFlow(resumeBackgroundMusicAfterBlow, 3000);
      };
      const playCue = postBlowCue.play();
      if (playCue && typeof playCue.catch === 'function') {
        playCue.catch(() => {
          postBlowCue.onended = null;
          scheduleFlow(resumeBackgroundMusicAfterBlow, 3000);
        });
      }
    } catch (_) {
      postBlowCue.onended = null;
      scheduleFlow(resumeBackgroundMusicAfterBlow, 3000);
    }
  }

  function blowCandles() {
    if (cakeState !== CAKE_STATES.COUNTDOWN) return;
    setCakeState(CAKE_STATES.BLOWN);
    cakeStatus.classList.remove('is-counting');
    cakeActionBtn.hidden = true;
    cakeActionBtn.disabled = true;
    cakeStatus.textContent = '';
    playBlowSfx();
    if (navigator.vibrate) navigator.vibrate([35, 30, 55]);
    cakeArt.classList.add('is-blowing');
    scheduleFlow(() => {
      cakeArt.classList.remove('is-lit-left', 'is-lit-right');
      cakeArt.classList.remove('is-blowing');
      cakeArt.classList.add('is-blown');
    }, 250);
    scheduleFlow(playPostBlowCueThenMusic, 700);
    scheduleFlow(showMessageNotification, 2000);
  }

  function showMessageNotification() {
    if (cakeState !== CAKE_STATES.BLOWN) return;
    setCakeState(CAKE_STATES.NOTIFIED);
    messageNotification.hidden = false;
    scheduleFlow(() => {
      messageNotification.classList.add('is-visible');
      messageNotificationBtn.focus({ preventScroll: true });
    }, 20);
    playNotificationSfx();
    if (navigator.vibrate) navigator.vibrate(30);
  }

  function openLetterFromNotification() {
    if (cakeState !== CAKE_STATES.NOTIFIED) return;
    messageNotification.classList.remove('is-visible');
    scheduleFlow(() => { messageNotification.hidden = true; }, 360);
    showScreen('letterScreen');
  }

  cakeUnlockBtn.addEventListener('click', () => showScreen('cakeScreen'));
  cakeActionBtn.addEventListener('click', () => {
    if (cakeState === CAKE_STATES.UNLIT) lightCandles();
    else if (cakeState === CAKE_STATES.WISH) startBlowCountdown();
  });
  messageNotificationBtn.addEventListener('click', openLetterFromNotification);

  // จดหมาย (แบบ Peek + Tap: เปิดฝาซอง -> แตะกระดาษโผล่ -> ดึงขึ้นมาอ่านแบบเต็มใบ)
  const envelopeBtn = $('#envelopeBtn');
  const letterPaper = $('#letterPaper');
  let letterState = 'closed'; // 'closed' | 'peek' | 'extracted'

  function resetLetter() {
    envelopeOpened = false;
    letterState = 'closed';
    if (envelopeBtn) {
      envelopeBtn.classList.remove('open', 'extracted');
      envelopeBtn.setAttribute('aria-expanded', 'false');
    }
    if (letterPaper) letterPaper.setAttribute('aria-hidden', 'true');
    const letterActions = $('#letterActions');
    if (letterActions) letterActions.hidden = true;
  }

  if (envelopeBtn) {
    envelopeBtn.addEventListener('click', () => {
      if (letterState === 'closed') {
        letterState = 'peek';
        envelopeOpened = true;
        envelopeBtn.classList.add('open');
        envelopeBtn.setAttribute('aria-expanded', 'true');
        if (letterPaper) letterPaper.setAttribute('aria-hidden', 'false');
        if (navigator.vibrate) navigator.vibrate(35);
      } else if (letterState === 'peek') {
        letterState = 'extracted';
        envelopeBtn.classList.add('extracted');
        if (navigator.vibrate) navigator.vibrate([30, 45]);
        const letterActions = $('#letterActions');
        if (letterActions) scheduleFlow(() => { letterActions.hidden = false; }, 600);
      }
    });
  }

  // ดาวพุ่ง -> รวมตัวเป็นรูปหัวใจ -> ส่งต่อเข้าหน้าสุดท้ายเพื่อค้างรูปหัวใจไว้ 
  const letterContinueBtn = $('#letterContinueBtn');
  const endingCanvas = $('#endingCanvas');
  const ectx = endingCanvas.getContext('2d');
  let endingParticles = [];
  let endingRAF = 0;
  let endingStart = 0;
  let endingWidth = 0;
  let endingHeight = 0;

  function buildEndingParticles() {
    const count = clamp(Math.floor((endingWidth * endingHeight) / 3600), 200, 360);
    const scale = Math.min(endingWidth / 38, endingHeight / 32);
    const cx = endingWidth / 2;
    const cy = endingHeight / 2;
    endingParticles = Array.from({ length: count }, (_, index) => {
      const t = (index / count) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = -(13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t));
      const tx = cx + hx * scale;
      const ty = cy + hy * scale;
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.max(endingWidth, endingHeight) * (0.85 + Math.random() * 0.65);
      const sx = cx + Math.cos(angle) * dist;
      const sy = cy + Math.sin(angle) * dist;

      return {
        sx, sy,
        tx, ty,
        radius: 0.8 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        pink: Math.random() > 0.4
      };
    });
  }

  function resizeEndingCanvas() {
    const rect = endingCanvas.getBoundingClientRect();
    const ratio = Math.min(1.5, devicePixelRatio || 1);
    endingWidth = rect.width;
    endingHeight = rect.height;
    endingCanvas.width = Math.round(endingWidth * ratio);
    endingCanvas.height = Math.round(endingHeight * ratio);
    ectx.setTransform(ratio, 0, 0, ratio, 0, 0);
    buildEndingParticles();
  }

  function drawEndingTransition(now) {
    if (currentScreen !== 'endingScreen') { endingRAF = 0; return; }
    const elapsed = now - endingStart;
    ectx.clearRect(0, 0, endingWidth, endingHeight);

    const raw = clamp(elapsed / 1600, 0, 1);
    const progress = 1 - Math.pow(1 - raw, 3.2);

    endingParticles.forEach(p => {
      const x = lerp(p.sx, p.tx, progress);
      const y = lerp(p.sy, p.ty, progress);
      const twinkle = 0.5 + 0.5 * Math.sin(now * 0.0035 + p.phase);
      const alpha = clamp((0.4 + 0.45 * twinkle) * clamp(progress / 0.15, 0, 1), 0.1, 0.95);

      ectx.fillStyle = p.pink ? `rgba(255,140,203,${alpha})` : `rgba(184,153,255,${alpha})`;
      ectx.beginPath();
      ectx.arc(x, y, p.radius, 0, Math.PI * 2);
      ectx.fill();

      ectx.fillStyle = p.pink ? `rgba(255,140,203,${alpha * 0.3})` : `rgba(184,153,255,${alpha * 0.3})`;
      ectx.beginPath();
      ectx.arc(x, y, p.radius * 1.6, 0, Math.PI * 2);
      ectx.fill();
    });

    endingRAF = requestAnimationFrame(drawEndingTransition);
  }

  function stopEndingTransition() {
    cancelAnimationFrame(endingRAF);
    endingRAF = 0;
    if (endingCanvas) ectx.clearRect(0, 0, endingWidth, endingHeight);
  }

  function startEndingTransition() {
    if (currentScreen !== 'letterScreen') return;
    if (navigator.vibrate) navigator.vibrate([30, 45, 70]);
    showScreen('endingScreen');
    resizeEndingCanvas();
    if (reducedMotionQuery.matches) {
      scheduleFlow(() => {
        showFinalCardOnHeart();
      }, 400);
      return;
    }
    endingStart = performance.now();
    endingRAF = requestAnimationFrame(drawEndingTransition);
    scheduleFlow(() => {
      showFinalCardOnHeart();
    }, 1800);
  }

  letterContinueBtn.addEventListener('click', startEndingTransition);
  addEventListener('resize', () => {
    if (currentScreen === 'endingScreen') resizeEndingCanvas();
  }, { passive: true });

  // againBtn ใช้ resetAll ซ่อนการ์ดจบด้วย
  $('#againBtn').addEventListener('click', () => {
    hideFinalCard();
    resetAll();
  });
})();
