/* codeinw — cursor-reactive dashboard card lighting
 * Visual-only enhancement. Uses delegated pointer events so lazy-loaded tabs work
 * without observers, per-card listeners, or changes to application behavior.
 */
(function () {
  'use strict';

  var selector = '#tab-dashboard :is(.card, .hero-card, .panel, .milestone-card)';
  var canHover = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!canHover || reduceMotion) return;

  var activeCard = null;
  var frame = 0;
  var pointerX = 0;
  var pointerY = 0;

  function findCard(target) {
    if (!target || target.nodeType !== 1 || typeof target.closest !== 'function') return null;
    return target.closest(selector);
  }

  function clearCard(card) {
    if (!card) return;
    card.removeAttribute('data-cw-glow');
    card.style.removeProperty('--cw-glow-x');
    card.style.removeProperty('--cw-glow-y');
  }

  function clearActive() {
    if (frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
    clearCard(activeCard);
    activeCard = null;
  }

  function paintPointer() {
    frame = 0;
    if (!activeCard || !activeCard.isConnected) {
      clearActive();
      return;
    }

    var rect = activeCard.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      clearActive();
      return;
    }

    var x = Math.max(0, Math.min(100, ((pointerX - rect.left) / rect.width) * 100));
    var y = Math.max(0, Math.min(100, ((pointerY - rect.top) / rect.height) * 100));
    activeCard.style.setProperty('--cw-glow-x', x.toFixed(2) + '%');
    activeCard.style.setProperty('--cw-glow-y', y.toFixed(2) + '%');
  }

  function onPointerMove(event) {
    if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;

    var card = findCard(event.target);
    if (!card) {
      clearActive();
      return;
    }

    if (activeCard !== card) {
      clearCard(activeCard);
      activeCard = card;
      activeCard.setAttribute('data-cw-glow', 'active');
    }

    pointerX = event.clientX;
    pointerY = event.clientY;
    if (!frame) frame = window.requestAnimationFrame(paintPointer);
  }

  function onPointerOut(event) {
    var card = findCard(event.target);
    if (!card || card !== activeCard) return;

    var next = event.relatedTarget;
    if (next && card.contains(next)) return;
    clearActive();
  }

  document.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerout', onPointerOut, { passive: true });
  document.addEventListener('pointercancel', clearActive, { passive: true });
  window.addEventListener('blur', clearActive);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) clearActive();
  });
})();
