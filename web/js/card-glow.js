/* codeinw — cursor-reactive dashboard card lighting (WebView-compatible) */
(function () {
  'use strict';

  var rootSelector = '#tab-dashboard';
  var cardSelector = '.card, .hero-card, .panel, .milestone-card';
  var activeCard = null;
  var rafId = 0;
  var pointerX = 0;
  var pointerY = 0;
  var reducedMotion = false;

  try {
    reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (_) {}

  if (reducedMotion) return;

  function closestCard(target) {
    if (!target || target.nodeType !== 1 || typeof target.closest !== 'function') return null;
    var card = target.closest(cardSelector);
    return card && card.closest(rootSelector) ? card : null;
  }

  function clearCard(card) {
    if (!card) return;
    card.removeAttribute('data-cw-glow');
    card.style.removeProperty('--cw-glow-x');
    card.style.removeProperty('--cw-glow-y');
  }

  function clearActive() {
    if (rafId) {
      if (window.cancelAnimationFrame) window.cancelAnimationFrame(rafId);
      else window.clearTimeout(rafId);
      rafId = 0;
    }
    clearCard(activeCard);
    activeCard = null;
  }

  function renderPosition() {
    rafId = 0;
    if (!activeCard || !activeCard.isConnected) {
      clearActive();
      return;
    }
    var rect = activeCard.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var x = Math.max(0, Math.min(100, (pointerX - rect.left) / rect.width * 100));
    var y = Math.max(0, Math.min(100, (pointerY - rect.top) / rect.height * 100));
    activeCard.style.setProperty('--cw-glow-x', x.toFixed(1) + '%');
    activeCard.style.setProperty('--cw-glow-y', y.toFixed(1) + '%');
  }

  function scheduleRender() {
    if (rafId) return;
    if (window.requestAnimationFrame) rafId = window.requestAnimationFrame(renderPosition);
    else rafId = window.setTimeout(renderPosition, 16);
  }

  function handleMove(event) {
    if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    var card = closestCard(event.target);
    if (!card) {
      if (activeCard) clearActive();
      return;
    }
    if (activeCard !== card) {
      clearCard(activeCard);
      activeCard = card;
      activeCard.setAttribute('data-cw-glow', 'active');
    }
    pointerX = event.clientX;
    pointerY = event.clientY;
    scheduleRender();
  }

  function handleLeave(event) {
    if (!activeCard) return;
    var leavingCard = closestCard(event.target);
    if (leavingCard !== activeCard) return;
    var related = event.relatedTarget;
    if (related && activeCard.contains(related)) return;
    clearActive();
  }

  /* Pointer events cover modern WebViews; mouse events provide a fallback
     for embedded Chromium builds with incomplete PointerEvent support. */
  document.addEventListener('pointermove', handleMove, true);
  document.addEventListener('pointerout', handleLeave, true);
  document.addEventListener('mousemove', handleMove, true);
  document.addEventListener('mouseout', handleLeave, true);
  window.addEventListener('blur', clearActive);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) clearActive();
  });
})();
