/* codeinw — cursor-following perimeter light for application cards */
(function () {
  'use strict';

  var cardSelector = '.card, .hero-card, .panel, .token-card';
  var activeCard = null;
  var rafId = 0;
  var pointerX = 0;
  var pointerY = 0;

  function closestCard(target) {
    if (!target || target.nodeType !== 1 || typeof target.closest !== 'function') return null;
    return target.closest(cardSelector);
  }

  function clearCard(card) {
    if (!card) return;
    card.removeAttribute('data-cw-glow');
    card.style.removeProperty('--cw-glow-angle');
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

    /* CSS conic-gradient starts at 12 o'clock and advances clockwise.
       Aim its bright 300-degree segment toward the pointer's nearest radial edge. */
    var dx = pointerX - (rect.left + rect.width / 2);
    var dy = pointerY - (rect.top + rect.height / 2);
    var pointerAngle = Math.atan2(dx, -dy) * 180 / Math.PI;
    var gradientStart = (pointerAngle - 300 + 360) % 360;
    activeCard.style.setProperty('--cw-glow-angle', gradientStart.toFixed(1) + 'deg');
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

  document.addEventListener('pointermove', handleMove, true);
  document.addEventListener('pointerout', handleLeave, true);
  document.addEventListener('mousemove', handleMove, true);
  document.addEventListener('mouseout', handleLeave, true);
  window.addEventListener('blur', clearActive);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) clearActive();
  });
})();
