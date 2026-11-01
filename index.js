(function () {
  var prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
  var canHover = window.matchMedia("(hover: hover)").matches;

  if (prefersReducedMotion || !canHover) return;

  // Experience/project cards: grab-and-spin 3D toys. Hovering (not dragging)
  // gives a light tilt preview; pointerdown+drag gives a free 3D spin with
  // thrown momentum that decays and eases back to flat once released.
  var HOVER_MAX_TILT = 6; // degrees, passive preview
  var DRAG_SENSITIVITY = 0.6; // degrees of rotation per pixel dragged
  var FRICTION = 0.95;
  var SETTLE_EASE = 0.08;
  var STOP_EPSILON = 0.02;

  document.querySelectorAll(".tilt").forEach(function (card) {
    card.style.cursor = "grab";

    var rotX = 0,
      rotY = 0;
    var velX = 0,
      velY = 0;
    var dragging = false;
    var lastX = 0,
      lastY = 0;
    var raf = null;

    function applyTransform() {
      card.style.transform =
        "perspective(800px) rotateX(" + rotX.toFixed(2) + "deg) rotateY(" +
        rotY.toFixed(2) + "deg) translateZ(2px)";
    }

    function stopLoop() {
      if (raf) cancelAnimationFrame(raf);
      raf = null;
    }

    // Momentum after release: spin decays via friction, then eases back to
    // a flat resting state so the card always ends up readable again.
    function settleLoop() {
      velX *= FRICTION;
      velY *= FRICTION;
      rotX += velX;
      rotY += velY;

      var spinning = Math.abs(velX) > STOP_EPSILON || Math.abs(velY) > STOP_EPSILON;
      if (spinning) {
        applyTransform();
        raf = requestAnimationFrame(settleLoop);
        return;
      }

      rotX += (0 - rotX) * SETTLE_EASE;
      rotY += (0 - rotY) * SETTLE_EASE;
      var settled = Math.abs(rotX) < 0.05 && Math.abs(rotY) < 0.05;
      if (settled) {
        rotX = 0;
        rotY = 0;
        card.style.transform = "";
        stopLoop();
        return;
      }
      applyTransform();
      raf = requestAnimationFrame(settleLoop);
    }

    card.addEventListener("pointerdown", function (e) {
      dragging = true;
      stopLoop();
      lastX = e.clientX;
      lastY = e.clientY;
      velX = 0;
      velY = 0;
      card.style.cursor = "grabbing";
      card.setPointerCapture(e.pointerId);
    });

    card.addEventListener("pointermove", function (e) {
      if (dragging) {
        var dx = e.clientX - lastX;
        var dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        velY = dx * DRAG_SENSITIVITY * 0.2;
        velX = -dy * DRAG_SENSITIVITY * 0.2;
        rotY += dx * DRAG_SENSITIVITY;
        rotX -= dy * DRAG_SENSITIVITY;
        applyTransform();
        return;
      }

      var rect = card.getBoundingClientRect();
      var px = (e.clientX - rect.left) / rect.width - 0.5;
      var py = (e.clientY - rect.top) / rect.height - 0.5;
      card.style.transform =
        "perspective(800px) rotateX(" + (-py * HOVER_MAX_TILT).toFixed(2) +
        "deg) rotateY(" + (px * HOVER_MAX_TILT).toFixed(2) + "deg) translateZ(2px)";
    });

    function release() {
      if (!dragging) return;
      dragging = false;
      card.style.cursor = "grab";
      stopLoop();
      raf = requestAnimationFrame(settleLoop);
    }

    card.addEventListener("pointerup", release);
    card.addEventListener("pointercancel", release);
    card.addEventListener("pointerleave", function () {
      if (dragging) return;
      card.style.transform = "";
    });
  });
})();
