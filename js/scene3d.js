/*
 * Unified ambient 3D background. Each particle sits at its own anchor point
 * spread across the full viewport and wobbles locally through the Lorenz
 * system (a chaotic flow), with per-particle depth driving parallax, size,
 * and level of detail. Nodes past a depth threshold render as tiny tumbling
 * octahedra — real vertex rotation, face normals, a fixed key light, and
 * backface culling — rather than flat dots. Nearby nodes link like a
 * constellation. No WebGL, no dependencies.
 */
(function () {
  "use strict";

  var canvas = document.getElementById("scene3d-canvas");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");

  var prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
  var isMobile = window.innerWidth < 700;

  var SIGMA = 10,
    RHO = 28,
    BETA = 8 / 3;
  var FIELD_SCALE = 0.1;
  var FLOW_SPEED = 0.05;
  var LOCAL_BOUNDS = 16;
  var LOCAL_PIXEL_SCALE = 2.6;
  var N = isMobile ? 60 : 90;
  var LINK_DIST = 80;
  var PARALLAX_PX = 26;

  // Depth-of-field tiers: far = plain dot, mid = wireframe gem, near = shaded gem.
  // Skewed so most nodes stay soft background dust and only a sparse handful
  // become fully shaded "showpiece" gems — detail should read as rare and
  // deliberate, not uniform.
  var TIER_MID = 0.55;
  var TIER_NEAR = isMobile ? 0.92 : 0.88;

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function hexToRgb(hex) {
    hex = (hex || "#7c5cff").replace("#", "");
    if (hex.length === 3) {
      hex = hex.split("").map(function (c) { return c + c; }).join("");
    }
    var num = parseInt(hex, 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  var accent = hexToRgb(cssVar("--color-accent"));
  var plasma = hexToRgb(cssVar("--color-plasma"));
  var warm = hexToRgb(cssVar("--color-warm"));

  function lerpColor(a, b, t) {
    t = Math.max(0, Math.min(1, t));
    return {
      r: Math.round(a.r + (b.r - a.r) * t),
      g: Math.round(a.g + (b.g - a.g) * t),
      b: Math.round(a.b + (b.b - a.b) * t),
    };
  }

  function rgba(c, a) {
    return "rgba(" + c.r + "," + c.g + "," + c.b + "," + a + ")";
  }

  // ---------- octahedron mesh: 6 verts, 8 faces, 12 edges ----------
  var VERTS = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1],
  ];
  var FACES = [
    [0, 2, 4], [0, 2, 5], [0, 3, 4], [0, 3, 5],
    [1, 2, 4], [1, 2, 5], [1, 3, 4], [1, 3, 5],
  ];
  var EDGES = [
    [0, 2], [0, 3], [0, 4], [0, 5],
    [1, 2], [1, 3], [1, 4], [1, 5],
    [2, 4], [2, 5], [3, 4], [3, 5],
  ];
  // Precomputed once: the (exactly 2) faces adjacent to each edge.
  var EDGE_FACES = EDGES.map(function (e) {
    var faces = [];
    for (var fi = 0; fi < FACES.length; fi++) {
      var f = FACES[fi];
      if (f.indexOf(e[0]) >= 0 && f.indexOf(e[1]) >= 0) faces.push(fi);
    }
    return faces;
  });

  var LIGHT_DIR = normalize3([0.5, -0.6, 0.7]);
  var VIEW_DIR = [0, 0, 1];

  function normalize3(v) {
    var len = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / len, v[1] / len, v[2] / len];
  }
  function sub3(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }
  function cross3(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  }
  function dot3(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function rotateVert(v, rx, ry) {
    var cosX = Math.cos(rx), sinX = Math.sin(rx);
    var y1 = v[1] * cosX - v[2] * sinX;
    var z1 = v[1] * sinX + v[2] * cosX;
    var x1 = v[0];
    var cosY = Math.cos(ry), sinY = Math.sin(ry);
    var x2 = x1 * cosY + z1 * sinY;
    var z2 = -x1 * sinY + z1 * cosY;
    return [x2, y1, z2];
  }

  // Scratch buffers reused every frame/node to avoid per-frame allocation.
  var rotated = new Array(VERTS.length);
  var faceVisible = new Array(FACES.length);
  var faceBrightness = new Array(FACES.length);

  function computeGem(rotX, rotY) {
    for (var i = 0; i < VERTS.length; i++) {
      rotated[i] = rotateVert(VERTS[i], rotX, rotY);
    }
    for (var f = 0; f < FACES.length; f++) {
      var face = FACES[f];
      var va = rotated[face[0]], vb = rotated[face[1]], vc = rotated[face[2]];
      var normal = cross3(sub3(vb, va), sub3(vc, va));
      var centroid = [
        (va[0] + vb[0] + vc[0]) / 3,
        (va[1] + vb[1] + vc[1]) / 3,
        (va[2] + vb[2] + vc[2]) / 3,
      ];
      if (dot3(normal, centroid) < 0) {
        normal = [-normal[0], -normal[1], -normal[2]];
      }
      normal = normalize3(normal);
      faceVisible[f] = dot3(normal, VIEW_DIR) > 0;
      faceBrightness[f] = 0.25 + 0.75 * Math.max(0, dot3(normal, LIGHT_DIR));
    }
  }

  function drawGem(sx, sy, scale, fillFaces, edgeColor, fillAlphaBase, edgeAlphaBase) {
    if (fillFaces) {
      for (var f = 0; f < FACES.length; f++) {
        if (!faceVisible[f]) continue;
        var face = FACES[f];
        var fill = lerpColor(accent, plasma, faceBrightness[f]);
        ctx.fillStyle = rgba(fill, fillAlphaBase);
        ctx.beginPath();
        for (var k = 0; k < 3; k++) {
          var v = rotated[face[k]];
          var px = sx + v[0] * scale;
          var py = sy + v[1] * scale;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.strokeStyle = rgba(edgeColor, edgeAlphaBase);
    ctx.lineWidth = 1;
    for (var e = 0; e < EDGES.length; e++) {
      var adj = EDGE_FACES[e];
      if (!faceVisible[adj[0]] && !faceVisible[adj[1]]) continue;
      var edge = EDGES[e];
      var v0 = rotated[edge[0]], v1 = rotated[edge[1]];
      ctx.beginPath();
      ctx.moveTo(sx + v0[0] * scale, sy + v0[1] * scale);
      ctx.lineTo(sx + v1[0] * scale, sy + v1[1] * scale);
      ctx.stroke();
    }
  }

  // ---------- particle field ----------
  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  function spawnAnchor(p) {
    p.ax = Math.random();
    p.ay = Math.random();
    p.depth = Math.random(); // 0 = far layer, 1 = near layer
    p.rotX = rand(0, Math.PI * 2);
    p.rotY = rand(0, Math.PI * 2);
    p.spinX = (Math.random() < 0.5 ? -1 : 1) * rand(0.006, 0.018);
    p.spinY = (Math.random() < 0.5 ? -1 : 1) * rand(0.006, 0.018);
  }

  function spawnLocal(p) {
    p.x = rand(-LOCAL_BOUNDS, LOCAL_BOUNDS);
    p.y = rand(-LOCAL_BOUNDS, LOCAL_BOUNDS);
    p.z = rand(-LOCAL_BOUNDS, LOCAL_BOUNDS);
  }

  var particles = [];
  for (var i = 0; i < N; i++) {
    var p = {};
    spawnAnchor(p);
    spawnLocal(p);
    particles.push(p);
  }

  function advance(p, spin) {
    var fx = p.x * FIELD_SCALE,
      fy = p.y * FIELD_SCALE,
      fz = p.z * FIELD_SCALE + 25;
    var dx = SIGMA * (fy - fx);
    var dy = fx * (RHO - fz) - fy;
    var dz = fx * fy - BETA * fz;
    p.x += dx * FLOW_SPEED;
    p.y += dy * FLOW_SPEED;
    p.z += dz * FLOW_SPEED;
    p.sp = Math.min(1, Math.hypot(dx, dy, dz) * FLOW_SPEED * 0.05);

    if (
      Math.abs(p.x) > LOCAL_BOUNDS * 1.8 ||
      Math.abs(p.y) > LOCAL_BOUNDS * 1.8 ||
      Math.abs(p.z) > LOCAL_BOUNDS * 1.8
    ) {
      spawnLocal(p);
    }

    if (spin !== false && p.depth >= TIER_MID) {
      p.rotX += p.spinX;
      p.rotY += p.spinY;
    }
  }

  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  var w = 0,
    h = 0;

  function resize() {
    var rect = canvas.getBoundingClientRect();
    w = rect.width;
    h = rect.height;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();

  function debounce(fn, ms) {
    var t;
    return function () {
      clearTimeout(t);
      t = setTimeout(fn, ms);
    };
  }
  window.addEventListener("resize", debounce(resize, 150));

  var nx = 0,
    ny = 0,
    nxS = 0,
    nyS = 0;

  window.addEventListener("pointermove", function (e) {
    nx = e.clientX / window.innerWidth - 0.5;
    ny = e.clientY / window.innerHeight - 0.5;
  });

  function render() {
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);

    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var parallax = p.depth * PARALLAX_PX;
      p.sx = p.ax * w + nxS * parallax + p.x * LOCAL_PIXEL_SCALE;
      p.sy = p.ay * h + nyS * parallax * 0.6 + p.y * LOCAL_PIXEL_SCALE;
    }

    // Constellation links, kept subtle so the gems carry the visual weight.
    ctx.lineWidth = 1;
    for (var a = 0; a < particles.length; a++) {
      var pa = particles[a];
      for (var b = a + 1; b < particles.length; b++) {
        var pb = particles[b];
        var dx = pa.sx - pb.sx,
          dy = pa.sy - pb.sy;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < LINK_DIST) {
          var ldepth = (pa.depth + pb.depth) / 2;
          var alpha = (1 - d / LINK_DIST) * 0.09 * (0.3 + ldepth * 0.7);
          if (alpha <= 0.004) continue;
          var mix = lerpColor(accent, warm, ldepth);
          ctx.strokeStyle = rgba(mix, alpha);
          ctx.beginPath();
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pb.sx, pb.sy);
          ctx.stroke();
        }
      }
    }

    for (var j = 0; j < particles.length; j++) {
      var pj = particles[j];

      if (pj.depth < TIER_MID) {
        // Far layer: plain soft dot — too small to read as a 3D shape.
        var size = 0.7 + pj.depth * 2;
        var dotColor = lerpColor(accent, warm, pj.sp);
        ctx.fillStyle = rgba(dotColor, 0.16 + pj.depth * 0.42);
        ctx.beginPath();
        ctx.arc(pj.sx, pj.sy, size, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      var scale = 2.4 + pj.depth * 7;
      computeGem(pj.rotX, pj.rotY);

      if (pj.depth >= TIER_NEAR) {
        var edgeColor = lerpColor(plasma, warm, pj.sp);
        var fillAlpha = 0.16 + pj.depth * 0.26;
        drawGem(pj.sx, pj.sy, scale, true, edgeColor, fillAlpha, Math.min(1, fillAlpha + 0.22));
      } else {
        drawGem(pj.sx, pj.sy, scale, false, accent, 0, 0.08 + pj.depth * 0.18);
      }
    }
  }

  function tick() {
    nxS += (nx - nxS) * 0.04;
    nyS += (ny - nyS) * 0.04;

    if (!document.hidden) {
      for (var i = 0; i < particles.length; i++) advance(particles[i]);
      render();
    }
    requestAnimationFrame(tick);
  }

  if (prefersReducedMotion) {
    for (var k = 0; k < 250; k++) {
      for (var m = 0; m < particles.length; m++) advance(particles[m], false);
    }
    render();
  } else {
    requestAnimationFrame(tick);
  }
})();
