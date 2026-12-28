/* iMoments Setup Guide — interactive steps, theme/language, confetti (CSP-safe external script) */
(function () {
  'use strict';

  var KEY = 'imoments-guide-v1';
  var html = document.documentElement;
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- Elements ---------- */
  var nodes = Array.prototype.slice.call(document.querySelectorAll('.node'));
  var panels = Array.prototype.slice.call(document.querySelectorAll('.step-panel'));
  var railFill = document.getElementById('rail-fill');
  var stepCount = document.getElementById('step-count');
  var doneInputs = Array.prototype.slice.call(document.querySelectorAll('input[data-done]'));
  var langBtns = Array.prototype.slice.call(document.querySelectorAll('[data-set-lang]'));
  var themeBtn = document.getElementById('theme-toggle');
  var themeIcon = document.getElementById('theme-icon');
  var readyBtn = document.getElementById('ready-btn');
  var readyMsg = document.getElementById('ready-msg');
  var toast = document.getElementById('toast');
  var stage = document.getElementById('stage');
  var copyBtns = Array.prototype.slice.call(document.querySelectorAll('.copy-btn'));

  /* ---------- State ---------- */
  var state = {
    theme: html.dataset.theme === 'light' ? 'light' : 'dark',
    lang: html.dataset.lang === 'fa' ? 'fa' : 'en',
    step: 1,
    done: [false, false, false, false]
  };

  function faNum(n) {
    return String(n).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.charAt(+d); });
  }

  var DICT = {
    en: {
      title: 'iMoments — Setup Guide',
      step: function (n) { return 'Step ' + n + ' / 4'; },
      nodeLabel: function (n, name, done) { return 'Step ' + n + ': ' + name + (done ? ' — done' : ''); },
      themeAria: function (theme) { return theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'; },
      copyAria: function (text) { return 'Copy ' + text; },
      copied: 'Copied! ✓',
      copiedToast: 'Copied to clipboard ✓',
      stepDoneToast: function (n) { return 'Nice! Step ' + n + ' done 🎉'; }
    },
    fa: {
      title: 'iMoments — راهنمای راه‌اندازی',
      step: function (n) { return 'مرحله ' + faNum(n) + ' از ۴'; },
      nodeLabel: function (n, name, done) { return 'مرحله ' + faNum(n) + ': ' + name + (done ? ' — انجام شد' : ''); },
      themeAria: function (theme) { return theme === 'dark' ? 'تم روشن' : 'تم تیره'; },
      copyAria: function (text) { return 'کپی ' + text; },
      copied: 'کپی شد! ✓',
      copiedToast: 'کپی شد ✓',
      stepDoneToast: function (n) { return 'آفرین! مرحله ' + faNum(n) + ' انجام شد 🎉'; }
    }
  };

  function t() { return DICT[state.lang]; }

  /* ---------- Storage ---------- */
  function readStore() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; }
  }
  function saveStore() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        lang: state.lang,
        theme: state.theme,
        step: state.step,
        done: state.done
      }));
    } catch (e) {}
  }

  /* Restore step: hash (#step-3) > ?step=3 > saved step > 1 */
  (function loadStep() {
    var s = readStore();
    var qStep = NaN, hashStep = NaN;
    try { qStep = parseInt(new URLSearchParams(location.search).get('step'), 10); } catch (e) {}
    var hm = /^#step-([1-4])$/.exec(location.hash || '');
    if (hm) hashStep = parseInt(hm[1], 10);
    var saved = parseInt(s.step, 10);
    var pick = !isNaN(hashStep) ? hashStep : (!isNaN(qStep) ? qStep : saved);
    state.step = (pick >= 1 && pick <= 4) ? pick : 1;
    state.done = [0, 1, 2, 3].map(function (i) { return !!(s.done && s.done[i]); });
  })();

  /* ---------- Theme ---------- */
  function applyTheme(theme, persist) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    html.dataset.theme = state.theme;
    if (themeIcon) themeIcon.textContent = state.theme === 'dark' ? '🌙' : '☀️';
    if (themeBtn) themeBtn.setAttribute('aria-label', t().themeAria(state.theme));
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', state.theme === 'dark' ? '#040d0a' : '#eaf4fc');
    if (persist) saveStore();
  }

  /* ---------- Language ---------- */
  function applyLang(lang, persist) {
    state.lang = lang === 'fa' ? 'fa' : 'en';
    html.dataset.lang = state.lang;
    html.lang = state.lang;
    html.dir = state.lang === 'fa' ? 'rtl' : 'ltr';
    langBtns.forEach(function (b) {
      var on = b.getAttribute('data-set-lang') === state.lang;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.title = t().title;
    if (themeBtn) themeBtn.setAttribute('aria-label', t().themeAria(state.theme));
    updateNodes();
    updateStepCount();
    updateCopyAria();
    if (persist) saveStore();
  }

  /* ---------- Steps ---------- */
  function updateNodes() {
    nodes.forEach(function (n, i) {
      var step = i + 1;
      var done = !!state.done[i];
      n.classList.toggle('done', done);
      n.classList.toggle('active', step === state.step);
      if (step === state.step) n.setAttribute('aria-current', 'step');
      else n.removeAttribute('aria-current');
      var name = state.lang === 'fa' ? n.getAttribute('data-name-fa') : n.getAttribute('data-name-en');
      n.setAttribute('aria-label', t().nodeLabel(step, name, done));
    });
  }

  function updateStepCount() {
    if (stepCount) stepCount.textContent = t().step(state.step);
  }

  function setStep(step, opts) {
    opts = opts || {};
    step = Math.max(1, Math.min(4, step | 0));
    var changed = step !== state.step;
    state.step = step;

    panels.forEach(function (p) {
      var on = parseInt(p.getAttribute('data-step'), 10) === step;
      p.classList.toggle('active', on);
      if (on) {
        p.removeAttribute('aria-hidden');
        /* make sure the active card image loads eagerly (lazy ones start loading as soon as they are shown) */
        var img = p.querySelector('img');
        if (img && img.loading === 'lazy' && !img.complete) img.loading = 'eager';
      } else {
        p.setAttribute('aria-hidden', 'true');
      }
    });

    var pct = ((step - 1) / 3) * 100;
    if (railFill) railFill.style.width = pct + '%';

    updateNodes();
    updateStepCount();

    Array.prototype.forEach.call(document.querySelectorAll('[data-nav="prev"]'), function (b) { b.disabled = step === 1; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-nav="next"]'), function (b) { b.disabled = step === 4; });

    if (changed) {
      if (toast) { toast.classList.remove('show'); clearTimeout(toastTimer); }
      saveStore();
      try { history.replaceState(null, '', '#step-' + step); } catch (e) {}
      if (!opts.noScroll && window.innerWidth <= 1023) {
        var active = document.querySelector('.step-panel.active');
        if (active) {
          var top = active.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop) - 70;
          var y = Math.max(0, Math.round(top));
          window.scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' });
        }
      }
    }
  }

  nodes.forEach(function (n, i) {
    n.addEventListener('click', function () { setStep(i + 1); });
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (btn) {
    btn.addEventListener('click', function () {
      setStep(state.step + (btn.getAttribute('data-nav') === 'next' ? 1 : -1));
    });
  });

  /* ---------- Done checkboxes ---------- */
  function syncDoneLabel(inp) {
    var wrap = inp.closest('.done-toggle');
    if (wrap) wrap.classList.toggle('checked', !!inp.checked);
  }

  doneInputs.forEach(function (inp) {
    var idx = parseInt(inp.getAttribute('data-done'), 10);
    inp.checked = !!state.done[idx];
    syncDoneLabel(inp);
    inp.addEventListener('change', function () {
      state.done[idx] = !!inp.checked;
      syncDoneLabel(inp);
      updateNodes();
      saveStore();
      if (inp.checked) {
        var node = nodes[idx];
        if (node) {
          node.classList.remove('just-done');
          void node.offsetWidth;
          node.classList.add('just-done');
          setTimeout(function () { node.classList.remove('just-done'); }, 700);
        }
        showToast(t().stepDoneToast(idx + 1));
      }
    });
  });

  /* ---------- Copy buttons ---------- */
  function updateCopyAria() {
    copyBtns.forEach(function (btn) {
      var code = btn.getAttribute('data-copy');
      btn.setAttribute('aria-label', btn.classList.contains('copied') ? t().copied : t().copyAria(code));
    });
  }

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  copyBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var code = btn.getAttribute('data-copy');
      copyText(code).then(function () {
        btn.classList.add('copied');
        btn.setAttribute('aria-label', t().copied);
        showToast(t().copiedToast);
        clearTimeout(btn._copyTimer);
        btn._copyTimer = setTimeout(function () {
          btn.classList.remove('copied');
          btn.setAttribute('aria-label', t().copyAria(code));
        }, 1800);
      });
    });
  });

  /* ---------- Toast ---------- */
  var toastTimer = 0;
  function showToast(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 1800);
  }

  /* ---------- Confetti ---------- */
  var canvas = document.getElementById('confetti');
  var cctx = canvas ? canvas.getContext('2d') : null;
  var parts = [];
  var rafId = 0;
  var confettiColors = ['#34d399', '#10b981', '#22d3ee', '#38bdf8', '#fbbf24', '#fb7185', '#a78bfa', '#f472b6', '#ffffff'];

  function sizeCanvas() {
    if (!canvas || !cctx) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawn(x, y, count, spread, speedMin, speedMax, dirBias) {
    for (var i = 0; i < count; i++) {
      var angle = (-Math.PI / 2) + (Math.random() - 0.5) * spread;
      var speed = speedMin + Math.random() * (speedMax - speedMin);
      var vx = Math.cos(angle) * speed + dirBias;
      var vy = Math.sin(angle) * speed;
      parts.push({
        x: x + (Math.random() - 0.5) * 34,
        y: y + (Math.random() - 0.5) * 14,
        vx: vx,
        vy: vy,
        g: 0.30 + Math.random() * 0.14,
        drag: 0.986,
        w: 6 + Math.random() * 7,
        h: 8 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.34,
        color: confettiColors[(Math.random() * confettiColors.length) | 0],
        round: Math.random() < 0.26,
        life: 1,
        decay: 0.0055 + Math.random() * 0.005,
        wobble: Math.random() * Math.PI * 2
      });
    }
  }

  function tick() {
    if (!cctx) return;
    var w = window.innerWidth, h = window.innerHeight;
    var now = performance.now();
    cctx.clearRect(0, 0, w, h);
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.vy += p.g;
      p.vx *= p.drag;
      p.vy *= 0.992;
      p.x += p.vx + Math.sin(p.wobble + now / 230) * 0.55;
      p.y += p.vy;
      p.rot += p.vr;
      p.life -= p.decay;
      if (p.life <= 0 || p.y > h + 48 || p.x < -60 || p.x > w + 60) { parts.splice(i, 1); continue; }
      cctx.save();
      cctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5));
      cctx.translate(p.x, p.y);
      cctx.rotate(p.rot);
      cctx.fillStyle = p.color;
      if (p.round) {
        cctx.beginPath();
        cctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
        cctx.fill();
      } else {
        var squash = 0.45 + 0.55 * Math.abs(Math.cos(p.rot + p.wobble));
        cctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * squash);
      }
      cctx.restore();
    }
    if (parts.length) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = 0;
      cctx.clearRect(0, 0, w, h);
      canvas.style.display = 'none';
    }
  }

  function fireConfetti(originX, originY) {
    if (!canvas || !cctx) return;
    sizeCanvas();
    canvas.style.display = 'block';
    var n = reduceMotion ? 36 : 120;
    var h = window.innerHeight, w = window.innerWidth;
    spawn(originX, originY, n, Math.PI * 1.15, 8, 18, 0);
    spawn(w * 0.04, h * 0.94, reduceMotion ? 12 : 42, Math.PI * 0.5, 9, 17, 2.2);
    spawn(w * 0.96, h * 0.94, reduceMotion ? 12 : 42, Math.PI * 0.5, 9, 17, -2.2);
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  if (readyBtn) {
    readyBtn.addEventListener('click', function () {
      var r = readyBtn.getBoundingClientRect();
      fireConfetti(r.left + r.width / 2, r.top + r.height * 0.45);
      readyBtn.classList.remove('boing');
      void readyBtn.offsetWidth;
      readyBtn.classList.add('boing');
      setTimeout(function () { readyBtn.classList.remove('boing'); }, 650);
      if (readyMsg) {
        var wasHidden = readyMsg.hidden;
        readyMsg.hidden = false;
        if (wasHidden) {
          readyMsg.classList.remove('pop-in');
          void readyMsg.offsetWidth;
          readyMsg.classList.add('pop-in');
        }
      }
      if (!state.done[3]) {
        state.done[3] = true;
        updateNodes();
        saveStore();
        var node = nodes[3];
        if (node) {
          node.classList.remove('just-done');
          void node.offsetWidth;
          node.classList.add('just-done');
          setTimeout(function () { node.classList.remove('just-done'); }, 700);
        }
      }
    });
  }
  window.addEventListener('resize', function () {
    if (canvas && canvas.style.display === 'block') sizeCanvas();
  });

  /* ---------- Gentle card tilt on pointer hover (desktop) ---------- */
  Array.prototype.forEach.call(document.querySelectorAll('.card-tilt'), function (card) {
    function reset() {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
      card.style.setProperty('--glare', '0');
      card.style.setProperty('--sc', '1');
    }
    card.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch' || reduceMotion) return;
      var r = card.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var px = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      var py = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      card.style.setProperty('--ry', ((px - 0.5) * 10).toFixed(2) + 'deg');
      card.style.setProperty('--rx', ((0.5 - py) * 8).toFixed(2) + 'deg');
      card.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
      card.style.setProperty('--my', (py * 100).toFixed(1) + '%');
      card.style.setProperty('--glare', '1');
      card.style.setProperty('--sc', '1.015');
    });
    card.addEventListener('pointerleave', reset);
    card.addEventListener('pointercancel', reset);
  });

  /* ---------- Keyboard arrows ---------- */
  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    var tag = ((e.target && e.target.tagName) || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.key === 'ArrowRight') setStep(state.step + (html.dir === 'rtl' ? -1 : 1));
    else if (e.key === 'ArrowLeft') setStep(state.step + (html.dir === 'rtl' ? 1 : -1));
  });

  /* ---------- Touch swipe (horizontal) ---------- */
  var swipe = null;
  stage.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'touch') swipe = { x: e.clientX, y: e.clientY, time: Date.now() };
  });
  stage.addEventListener('pointerup', function (e) {
    if (!swipe || e.pointerType !== 'touch') return;
    var dx = e.clientX - swipe.x, dy = e.clientY - swipe.y, dt = Date.now() - swipe.time;
    swipe = null;
    if (dt < 700 && Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      if (dx < 0) setStep(state.step + 1);
      else setStep(state.step - 1);
    }
  });
  stage.addEventListener('pointercancel', function () { swipe = null; });

  /* ---------- Controls ---------- */
  langBtns.forEach(function (b) {
    b.addEventListener('click', function () { applyLang(b.getAttribute('data-set-lang'), true); });
  });
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark', true);
      if (themeIcon) themeIcon.style.transform = 'rotate(360deg)';
      setTimeout(function () { if (themeIcon) themeIcon.style.transform = ''; }, 460);
    });
  }

  /* ---------- Boot ---------- */
  applyTheme(state.theme, false);
  applyLang(state.lang, false);
  if (state.done[3] && readyMsg) readyMsg.hidden = false;
  setStep(state.step, { noScroll: true });
})();
