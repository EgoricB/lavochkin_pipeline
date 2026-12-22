// The books are rigid boxes in orthographic projection. Paint each face once,
// then rotate the boxes and loose sheets independently during a throw.
(() => {
  'use strict';
  const root = document.querySelector('#archive');
  const action = root.querySelector('.archive-action');
  const skip = root.querySelector('.archive-skip');
  const replay = document.querySelector('.archive-replay');
  const status = root.querySelector('[role=status]');
  const meter = root.querySelector('.archive-meter');
  const count = root.querySelector('.archive-count');
  const canvas = action.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const moon = new Image();
  // NASA's Scientific Visualization Studio / Ernie Wright, frame 365.
  // https://science.nasa.gov/svs/moon-phase-and-libration-2025/
  moon.src = 'archive-moon.jpg';

  const tau = Math.PI * 2;
  const {sin, cos, abs, min, max, hypot} = Math;
  const choice = n => Math.random() * n;
  const jitter = n => choice(2 * n) - n;
  const pad = n => String(n).padStart(2, '0');
  const clamp = n => max(0, min(1, n));
  const ease = n => 1 - (1 - clamp(n)) ** 3;
  const palette = {
    wine: '#923e28', ocean: '#254d53', ink: '#25354a', moss: '#50563e',
    red: '#ae3921', brown: '#6f3925', tan: '#b67c44', file: '#c79453',
    paper: '#dbc18f', slate: '#566469'
  };
  function rect(c, color, x, y, w, h) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function gradient(c, x, y, ...colors) {
    const g = c.createLinearGradient(0, 0, x, y);
    colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
    return g;
  }
  function ring(c, x, y, rx, ry, angle, color, width = 1) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, tau);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function label(c, text, x, y, size, color, family = 'Georgia', limit = 1000) {
    c.font = 'bold ' + size + 'px ' + family;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(text, x, y, limit);
  }
  // Shared grain for the linen bindings, cut edges and ageing card stock.
  const grain = document.createElement('canvas');
  grain.width = grain.height = 192;
  const gc = grain.getContext('2d');
  const pixels = gc.createImageData(192, 192);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const v = choice(255);
    pixels.data.set([v, v, v, 47], i);
  }
  gc.putImageData(pixels, 0, 0);
  function face(w, h, draw) {
    const el = document.createElement('canvas');
    el.width = Math.ceil(w * 1.5);
    el.height = Math.ceil(h * 1.5);
    const c = el.getContext('2d');
    c.scale(el.width / w, el.height / h);
    draw(c, w, h);
    c.globalCompositeOperation = 'overlay';
    rect(c, c.createPattern(grain, 'repeat'), 0, 0, w, h);
    return el;
  }
  function cord(c, x, h) {
    rect(c, '#27100277', x - 1, 0, 6, h);
    rect(c, '#efd29b', x, 0, 2.8, h);
    for (let y = 0; y < h; y += 3) rect(c, '#67462499', x, y, 2, 1);
  }
  function edges(c, w, h, color, tied) {
    rect(c, color, 0, 0, w, h);
    rect(c, '#d7bc8c', 2, 3, w - 4, h - 6);
    for (let i = 0; i < h * 2; i++) {
      rect(c, i % 2 ? '#52280d55' : '#fff3cb99', jitter(w / 3), 3 + choice(h - 6), w, choice(1.7));
    }
    rect(c, gradient(c, 0, h, '#1b0e05bb', '#0000', '#40230d33', '#20150999'), 0, 0, w, h);
    if (tied) [w * .19, w * .81].forEach(x => cord(c, x, h));
  }
  function spine(c, w, h, color, name, no) {
    rect(c, color, 0, 0, w, h);
    rect(c, gradient(c, 0, h, '#000b', '#fcdda433', '#0000', '#14090944', '#0c0404cc'), 0, 0, w, h);
    rect(c, '#ffe3a53d', 1, 2, w - 2, 1.5);
    const gold = '#e5c38b';
    if (name.startsWith('№')) {
      const x = w * .13;
      rect(c, '#170c0866', x + 1, 7, w * .51, h - 10);
      rect(c, '#e1c99f', x, 5, w * .51, h - 11);
      c.strokeStyle = '#795130';
      c.strokeRect(x + 3, 8, w * .51 - 6, h - 17);
      label(c, name, w * .385, h / 2, 13, '#392e24', 'monospace', w * .45);
      ring(c, w * .82, h / 2, 14, 14, 0, '#ae8850', 4);
      ring(c, w * .82, h / 2, 6, 6, 0, '#100f0e', 12);
      rect(c, '#ffdb91', w * .81, h / 2 + 10, 9, 1);
      return;
    }
    for (const x of [12, 16, 44, 49, w - 49, w - 44, w - 16, w - 12]) {
      rect(c, '#15080255', x - 2, 0, 5, h);
      rect(c, gradient(c, 0, h, '#6d431d', gold, '#ae783d', '#563313'), x, 0, 1.8, h);
    }
    label(c, '✦', 30, h / 2, 15, gold);
    label(c, ['I','II','III','IV'][no % 4], w - 30, h / 2, 13, gold);
    label(c, name, w / 2, h / 2, min(h * .42, 18), gold, 'Georgia', w - 115);
    for (let i = 0; i < 85; i++) rect(c, '#fee4aa66', choice(w), i % 2 ? choice(3) : h - choice(4), choice(4), choice(1.5));
  }
  function printPage(c, w, h, title) {
    rect(c, '#f4e3bf', 0, 0, w, h);
    label(c, title, w / 2, h * .14, w * .065, '#3e332a', 'monospace', w * .8);
    rect(c, '#584737', .1 * w, .22 * h, .8 * w, 1);
    for (let j = 0; j < 2; j++) {
      for (let i = .27 * h; i < .92 * h; i += 4) {
        rect(c, '#51443399', (.1 + .42 * j) * w, i, w * (.22 + choice(.15)), 1.4);
      }
    }
  }
  function cover(c, w, h, color, name, kind) {
    rect(c, color, 0, 0, w, h);
    c.strokeStyle = '#e2bf7f88';
    c.strokeRect(7, 7, w - 14, h - 14);
    if (kind === 'bundle') {
      c.save();
      c.translate(9, 5);
      c.rotate(-.015);
      printPage(c, w - 22, h - 14, 'NASA   •   TECHNICAL REPORT');
      c.restore();
      [w * .19, w * .81].forEach(x => cord(c, x, h));
    } else {
      label(c, name, w / 2, h / 2, 19, '#e4c381', 'Georgia', w * .8);
      ring(c, w / 2, h * .32, 27, 8, -.4, '#e4c381');
    }
    rect(c, gradient(c, 0, h, '#11090366', '#25160955', '#ffe3aa22'), 0, 0, w, h);
  }
  function dossier(c, w, h) {
    rect(c, '#d9af72', 0, 0, w, h);
    rect(c, gradient(c, w, h, '#65411c33', '#ffedb766', '#a16d3377'), 0, 0, w, h);
    rect(c, '#74451d55', 12, 0, 2, h);
    rect(c, '#fff3cb88', 14, 0, 2, h);
    label(c, 'А Р Х И В     /     1 9 6 6', w * .53, 26, 11, '#493324', 'monospace');
    rect(c, '#69401e99', 38, 41, w - 62, 1.4);
    label(c, 'ЛУНА-10', w * .53, h * .46, 39, '#36281d');
    for (let i = 0; i < 3; i++) rect(c, '#5e442b99', 39, h * .67 + i * 14, w - 63, 1);
    c.save();
    c.translate(w * .7, h * .78);
    c.rotate(-.21);
    c.strokeStyle = '#a22c18';
    c.lineWidth = 2.7;
    c.strokeRect(-59, -17, 118, 34);
    label(c, 'КОПИЯ', 0, 1, 24, '#a22c18', 'monospace');
    c.restore();
    for (const [x, y] of [[25, 1], [29, -7]]) {
      c.beginPath();
      c.roundRect(x, y, 11, 40, 6);
      c.strokeStyle = '#463728';
      c.lineWidth = 3;
      c.stroke();
      c.strokeStyle = '#efeada';
      c.lineWidth = 1.4;
      c.stroke();
    }
  }
  // Width, thickness, horizontal offset, turn, binding, inscription, face.
  const layout = [
    [253, 442, [
      [330, 57, -6, .18, 'brown', 'ИСТОРИЯ НАУКИ'],
      [305, 46, 1, .32, 'paper', '', 'bundle'],
      [339, 65, -12, .09, 'ocean', '№  03 / 1966'],
      [316, 44, -15, .27, 'wine', 'НЕБЕСНАЯ МЕХАНИКА'],
      [290, 58, 9, -.08, 'paper', '', 'bundle'],
      [309, 46, -3, .19, 'ink', 'АСТРОНОМИЯ'],
      [263, 35, -4, .37, 'red', 'ЛУННАЯ ПРОГРАММА']
    ]],
    [944, 437, [
      [316, 60, 12, -.16, 'ink', 'КОСМОНАВТИКА'],
      [335, 46, 5, -.33, 'wine', '', 'pages'],
      [311, 54, -3, -.07, 'moss', 'ТЕЛЕМЕТРИЯ'],
      [340, 69, 4, -.21, 'wine', '№  Е-6С / 10'],
      [306, 38, 20, .09, 'slate', 'ЭФЕМЕРИДЫ'],
      [282, 52, 4, -.28, 'paper', '', 'bundle']
    ]],
    [590, 470, [
      [348, 57, 14, -.04, 'red', 'ЛУННЫЕ ИССЛЕДОВАНИЯ'],
      [357, 44, 8, .14, 'paper', '', 'bundle'],
      [338, 58, 2, -.15, 'ocean', '№  АМС / 10'],
      [320, 38, -7, .07, 'tan', '', 'pages'],
      [290, 29, 0, -.09, 'paper', '', 'bundle']
    ]],
    [285, 494, [
      [369, 51, 0, -.12, 'moss', '', 'pages'],
      [332, 42, -24, -.25, 'wine', 'АТЛАС ЛУНЫ']
    ]],
    [892, 491, [
      [365, 53, 14, .2, 'paper', '', 'bundle'],
      [310, 38, 10, .09, 'ink', 'ФИЗИКА КОСМОСА']
    ]]
  ];
  const pieces = [];
  for (const [pile, [cx, base, books]] of layout.entries()) {
    for (const [w, h, offset, yaw, binding, title, kind] of books) {
      const color = palette[binding], d = Math.round(w * .63);
      const top = face(w, d, (c, a, b) => cover(c, a, b, color, title, kind));
      const front = face(w, h, (c, a, b) => kind
        ? edges(c, a, b, color, kind === 'bundle')
        : spine(c, a, b, color, title, pieces.length));
      const side = face(d, h, (c, a, b) => {
        edges(c, a, b, color, false);
        rect(c, '#21130d66', 0, 0, a, b);
      });
      pieces.push({pile, cx, base, offset, w, h, d, yaw, top, front, side, roll: jitter(.036)});
    }
  }
  const total = pieces.length;
  const report = face(155, 204, (c, w, h) => printPage(c, w, h, 'LUNAR ORBITER'));
  const chart = face(157, 196, (c, w, h) => {
    rect(c, '#efdcb2', 0, 0, w, h);
    label(c, 'ТРАЕКТОРИЯ', w / 2, 20, 12, '#584328', 'monospace');
    for (let x = 14; x < w - 10; x += 8) rect(c, '#83563744', x, 35, 1, 142);
    for (let y = 35; y < 179; y += 8) rect(c, '#83563744', 14, y, w - 28, 1);
    for (let i = 0; i < 5; i++) ring(c, 78, 105, 61, 20 + i * 4, -i * .53, '#673d26');
    ring(c, 78, 105, 14, 14, 0, '#392c24', 3);
  });
  const file = face(270, 178, dossier);
  const scraps = [report, chart];
  // Visible inserts lean against the books and leave with their parent volume.
  const inserts = {
    4: [report, 117, -65, .32, .78],
    10: [chart, -118, -72, -.33, .85],
    14: [file, 8, -24, -.12, 1],
    19: [chart, 109, -16, .28, .63],
    21: [report, -96, -22, -.26, .63]
  };
  function project(ctx, p, pitch, yaw, roll) {
    // Orthogonal local axes, rotated about the vertical, lateral and viewing axes.
    const C = cos(roll), S = sin(roll);
    const axis = (x, y) => [x * C - y * S, x * S + y * C];
    const X = axis(cos(yaw), sin(yaw) * sin(pitch));
    const Y = axis(0, cos(pitch));
    const Z = axis(-sin(yaw), cos(yaw) * sin(pitch));
    function paint(img, a, b, w, h, normal, depth) {
      const area = a[0] * b[1] - a[1] * b[0];
      if (abs(area) < .001) return;
      const side = Math.sign(area);
      const x = normal[0] * depth * side / 2, y = normal[1] * depth * side / 2;
      ctx.save();
      ctx.transform(side * a[0], side * a[1], b[0], b[1], x, y);
      ctx.drawImage(img, -w / 2 - .25, -h / 2 - .25, w + .5, h + .5);
      ctx.restore();
    }
    paint(p.top, X, Z, p.w, p.d, Y, -p.h);
    paint(p.side, Z, Y, p.d, p.h, X, -p.w);
    paint(p.front, X, Y, p.w, p.h, Z, p.d);
  }
  function sheet(ctx, img, x, y, angle, scale, fold = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale * max(.025, abs(fold)));
    ctx.shadowColor = '#100a05a6';
    ctx.shadowBlur = 9;
    ctx.shadowOffsetY = 5;
    ctx.drawImage(img, -img.width / 3, -img.height / 3, img.width / 1.5, img.height / 1.5);
    ctx.restore();
  }

  let width, height, scale, top, spread, pitch, ratio, extra;
  let cached;
  const pileLayer = document.createElement('canvas');
  const still = document.createElement('canvas');
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    ratio = min(2, devicePixelRatio, 2600 / max(width, height));
    cached = null;
    pileLayer.width = still.width = canvas.width = Math.round(width * ratio);
    pileLayer.height = still.height = canvas.height = Math.round(height * ratio);
    const portrait = width / height < .8;
    const ceiling = root.querySelector('.archive-heading').getBoundingClientRect().bottom - root.getBoundingClientRect().top;
    const floor = root.querySelector('.archive-hint').getBoundingClientRect().top - root.getBoundingClientRect().top;
    const room = floor - ceiling;
    scale = min(room / 588, width / (portrait ? 691 : 1130));
    spread = min(1, (width / scale - 344) / 735);
    extra = min(227, (room / scale - 588) * .68);
    top = ceiling + (room - (555 - extra) * scale) / 2;
    inserts[19][1] = 109 * (spread * 2 - 1);
    inserts[21][1] = -96 * (spread * 2 - 1);
    inserts[4][1] = 117 * (spread * 2 - 1);
    inserts[10][1] = -118 * (spread * 2 - 1);
    pitch = portrait ? .23 : .255;
    const sky = still.getContext('2d');
    sky.scale(ratio, ratio);
    const bg = sky.createRadialGradient(width / 2, height * .54, 0, width / 2, height * .54, max(width * .55, height * .68));
    bg.addColorStop(0, '#34444b');
    bg.addColorStop(.4, '#142432');
    bg.addColorStop(1, '#060c14');
    rect(sky, bg, 0, 0, width, height);
    for (let i = 0; i < width * height / 1300; i++) {
      const x = choice(width), y = choice(height);
      const size = .4 + choice(1.45);
      sky.globalAlpha = .15 + choice(.58);
      rect(sky, '#efe9d8', x, y, size, size);
      if (i % 39 === 0) {
        rect(sky, '#fff0d6', x - 3, y, 7, .75);
        rect(sky, '#fff0d6', x, y - 3, .75, 7);
      }
    }
    sky.globalAlpha = 1;
    sky.translate(width / 2, top - extra * scale);
    sky.scale(scale, scale);
    for (const [rx, ry, tilt] of [[748, 146, -.21], [815, 207, .19], [474, 279, -.38]]) {
      ring(sky, 0, 233, rx, ry, tilt, '#dbb9864d', 1.1);
    }
    sky.setLineDash([2, 9]);
    ring(sky, 0, 231, 262, 262, 0, '#eacc996b', 1.6);
    sky.setLineDash([]);
    for (const x of [-546, -350, 343, 560]) {
      const y = x < 0 ? 56 : 82;
      rect(sky, '#e7cc99ad', x - 7, y, 15, 1);
      rect(sky, '#e7cc99ad', x, y - 7, 1, 15);
    }
    for (const p of pieces) if (!p.removed) p.y = undefined;
    requestDraw();
  }

  function orbit(time, progress) {
    const radius = 196 + progress * 35;
    const cy = 226 + 23 * progress - extra * (1 - progress * .45);
    ctx.save();
    ctx.translate(0, cy);
    const halo = ctx.createRadialGradient(0, 0, radius * .5, 0, 0, radius * 1.7);
    halo.addColorStop(0, '#ffeec961');
    halo.addColorStop(.58, '#fff3c90f');
    halo.addColorStop(1, '#fff0ca00');
    rect(ctx, halo, -420, -420, 840, 840);
    if (moon.naturalWidth) {
      ctx.globalCompositeOperation = 'screen';
      const r = radius * 1.13;
      ctx.drawImage(moon, -r, -r, 2 * r, 2 * r);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.rotate(-.27);
    ctx.beginPath();
    ctx.ellipse(0, 0, 463, 133, 0, -.94, Math.PI + .94);
    ctx.strokeStyle = '#edd7a999';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    const t = -.93 + .48 * sin(time / 4300);
    ctx.translate(463 * cos(t), 133 * sin(t));
    ctx.shadowColor = '#ff682d';
    ctx.shadowBlur = 14;
    ring(ctx, 0, 0, 3.2, 3.2, 0, '#ff814f', 6);
    ring(ctx, 0, 0, 11, 11, 0, '#ffa26d99');
    ctx.restore();
  }
  const loose = [];
  function driftingPages(time, progress) {
    const group = [
      [-622, 221, -.48, .55], [-491, 4, .44, .36], [511, 61, -.52, .45],
      [657, 310, .67, .6], [310, 5, .47, .24], [-333, 64, -.4, .23]
    ];
    ctx.save();
    ctx.globalAlpha = .85 * (1 - progress);
    group.forEach(([x, y, angle, size], i) => {
      const a = i * 7.5 + time / 1300;
      const offset = Math.sign(x) * progress * 160;
      sheet(ctx, scraps[i % 2], x * Math.sqrt(spread) + offset + 13 * sin(a),
        y - extra * .85 + 14 * cos(a), angle + .2 * sin(a), size, .77 + .22 * sin(a));
    });
    ctx.restore();
  }
  let active = false, remaining, hovered, started, previous, frame, closing, lastHit;
  const onTop = () => document.body.classList.toggle('archive-top', active && scrollY < 48);
  function requestDraw() {
    if (active && !frame && !document.hidden && scrollY < height) frame = requestAnimationFrame(draw);
  }
  // Composite the resting piles once. Only redraw this layer on interaction
  // or while the remaining volumes are settling into their new positions.
  function drawPiles(ctx, dt, time) {
    const levels = [0, 0, 0, 0, 0];
    let settled = true;
    for (const [i, p] of pieces.entries()) {
      if (p.removed) continue;
      const floor = p.base - (levels[p.pile] + p.h / 2) * cos(pitch);
      levels[p.pile] += p.h - 1;
      p.x = (p.cx - 600) * spread + p.offset;
      if (p.y === undefined || reduced.matches) {
        p.y = floor;
        p.vy = 0;
      }
      if (p.y < floor) {
        p.vy += 3600 * dt;
        p.y += p.vy * dt;
        if (p.y >= floor) {
          p.y = floor;
          p.vy *= -.17;
          if (abs(p.vy) > 40) p.y -= 1;
          else p.vy = 0;
        }
      }
      if (!reduced.matches) {
        const entry = 1 - ease((time - i * 18) / 580);
        p.lift = entry * (75 + i * 3);
      } else p.lift = 0;
      if (p.y !== floor || p.lift) settled = false;
      if (drag?.moving && drag.book === p) continue;
      ctx.save();
      ctx.translate(p.x, p.y - p.lift);
      if (levels[p.pile] === p.h - 1) {
        ctx.save();
        ctx.scale(1, .19);
        const r = p.w * .75;
        const shade = ctx.createRadialGradient(0, p.h * 3, 0, 0, p.h * 3, r);
        shade.addColorStop(0, '#000e');
        shade.addColorStop(1, '#0000');
        rect(ctx, shade, -r, p.h * 3 - r, 2 * r, 2 * r);
        ctx.restore();
      }
      if (hovered === p) ctx.filter = 'brightness(1.19)';
      project(ctx, p, pitch, p.yaw, p.roll);
      if (inserts[i] && i !== 14) sheet(ctx, ...inserts[i]);
      ctx.restore();
    }
    const folder = pieces[14];
    if (!folder.removed && !(drag?.moving && drag.book === folder)) {
      ctx.save();
      ctx.translate(folder.x, folder.y - folder.lift);
      if (hovered === folder) ctx.filter = 'brightness(1.13)';
      sheet(ctx, ...inserts[14]);
      ctx.restore();
    }
    return settled;
  }
  function draw(now) {
    frame = 0;
    if (cached && !reduced.matches && now - started > 1100 && now - lastHit > 1450 && now - previous < 32) {
      requestDraw();
      return;
    }
    const dt = min((now - previous) / 1000, .05);
    previous = now;
    const time = reduced.matches ? 0 : now - started;
    const progress = (total - remaining - (remaining === total || reduced.matches ? 0 : 1 - ease((now - lastHit) / 550))) / total;
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(still, 0, 0);
    ctx.setTransform(scale * ratio, 0, 0, scale * ratio, width * ratio / 2, top * ratio);
    orbit(time, progress);
    driftingPages(time, progress);

    if (!cached || cached.hovered !== hovered || cached.remaining !== remaining) {
      const layer = pileLayer.getContext('2d');
      layer.resetTransform();
      layer.clearRect(0, 0, pileLayer.width, pileLayer.height);
      layer.setTransform(ctx.getTransform());
      cached = drawPiles(layer, dt, time) ? {hovered, remaining} : null;
    }
    ctx.save();
    ctx.resetTransform();
    ctx.drawImage(pileLayer, 0, 0);
    ctx.restore();
    moveCat(now, progress);
    if (drag?.moving) {
      const p = drag.book;
      ctx.save();
      ctx.translate(p.x + drag.dx, p.y - p.lift + drag.dy);
      ctx.rotate(Math.atan(drag.dx / 480) * .35);
      project(ctx, p, pitch, p.yaw, p.roll);
      const insert = inserts[pieces.indexOf(p)];
      if (insert) sheet(ctx, ...insert);
      ctx.restore();
    }
    for (const p of pieces) {
      if (!p.removed || now - p.removed > 1100) continue;
      const t = (now - p.removed) / 1000;
      ctx.save();
      ctx.translate(p.x + p.vx * t, p.startY - p.speed * t + 1440 * t * t);
      ctx.globalAlpha = clamp((1.05 - t) * 4);
      project(ctx, p, pitch + t * p.flip, p.yaw - t * p.spin, p.roll + t * p.spin);
      ctx.restore();
    }
    for (let i = loose.length - 1; i >= 0; i--) {
      const q = loose[i], t = (now - q.start) / 1000;
      if (t > q.life) { loose.splice(i, 1); continue; }
      const x = q.x + q.vx * t + 22 * sin(t * q.spin);
      const y = q.y - q.vy * t + q.gravity * t * t;
      ctx.globalAlpha = clamp((q.life - t) * 3);
      if (q.img) sheet(ctx, q.img, x, y, q.angle + t * q.spin, q.size, cos(t * 6));
      else rect(ctx, '#f7d8a2', x, y, q.size, q.size);
    }
    ctx.globalAlpha = 1;
    if (!reduced.matches) requestDraw();
  }
  // Prefer the visible face under the pointer. The nearest remaining volume
  // takes over in the gaps so repeated taps need no retargeting.
  function pick(event) {
    const box = canvas.getBoundingClientRect();
    const x = (event.clientX - box.left - width / 2) / scale;
    const y = (event.clientY - box.top - top) / scale;
    const folder = pieces[14];
    if (!folder.removed && abs(x - folder.x - 8) < 135 && abs(y - folder.y + folder.lift + 24) < 89) return folder;
    let best = Infinity, hit;
    pieces.forEach((p, i) => {
      if (p.removed) return;
      const insert = inserts[i];
      const dx = x - p.x, dy = y - p.y + p.lift;
      const d = hypot(max(0, abs(dx) - p.w / 2), max(0, abs(dy - dx * sin(p.yaw) * sin(pitch)) - p.h / 2 - 9));
      const onPage = insert && abs(dx - insert[1]) < insert[0].width * insert[4] / 3 &&
        abs(dy - insert[2]) < insert[0].height * insert[4] / 3;
      if (onPage || d <= best) { best = onPage ? 0 : d; hit = p; }
    });
    return hit;
  }
  function update() {
    const done = total - remaining;
    count.textContent = pad(done) + ' / ' + total;
    status.textContent = remaining ? 'Осталось разобрать: ' + remaining : 'Архив разобран';
    [...meter.children].forEach((el, i) => el.classList.toggle('done', i < done));
  }
  function remove(event, selected, toss) {
    if (!active || closing || !remaining) return;
    if (pieces.some(p => !p.removed && p.y === undefined)) {
      cancelAnimationFrame(frame);
      draw(performance.now());
    }
    const p = event.detail ? pick(event) : null;
    const target = selected || p || pieces.findLast(book => !book.removed);
    const now = performance.now();
    lastHit = now;
    if (target.removed) return;
    taps.push(now);
    if (taps.length > 5) taps.shift();
    if (taps.length === 5 && now - taps[0] < 1300 && !launch) {
      notice('Тише, вы в архиве!');
      taps.length = 0;
    }
    const dir = toss && abs(toss.dx) > 5 ? Math.sign(toss.dx) : abs(target.x) < 70 ? (remaining % 2 ? 1 : -1) : Math.sign(target.x);
    const speed = toss ? 1000 / max(120, event.timeStamp - toss.start) : 0;
    if (toss) target.x += toss.dx;
    Object.assign(target, {
      removed: reduced.matches ? -Infinity : now, startY: target.y - target.lift + (toss?.dy || 0),
      vx: dir * (toss ? min(2100, 330 + abs(toss.dx) * speed) : 640 + choice(380)),
      speed: toss ? max(-900, min(1550, 230 - toss.dy * speed)) : 500 + choice(270),
      flip: jitter(5), spin: dir * (1.5 + choice(2.4))
    });
    if (!reduced.matches) {
      const insert = inserts[pieces.indexOf(target)];
      for (let j = 0; j < 20; j++) {
        const page = j < 3;
        const attached = !j && insert;
        loose.push({
          img: attached ? insert[0] : page ? scraps[j % 2] : null,
          x: target.x + (attached ? insert[1] : jitter(85)), y: target.startY + (attached ? insert[2] : 0),
          vx: jitter(440), vy: 245 + choice(410), gravity: page ? 590 : 850,
          size: attached ? insert[4] : page ? .28 + choice(.32) : 1 + choice(3),
          spin: jitter(7), angle: attached ? insert[3] : jitter(.8),
          start: now, life: page ? 1.36 : .5 + choice(.45)
        });
      }
    }
    hovered = null;
    remaining--;
    update();
    requestDraw();
    if (!remaining) {
      clearTimeout(hintTimer);
      root.querySelector('.archive-hint').textContent = 'Архив разобран';
      closing = setTimeout(finish, reduced.matches ? 0 : 930);
    }
  }
  const hint = root.querySelector('.archive-hint');
  const prompt = hint.cloneNode(true);
  function start() {
    if (active) return;
    active = true;
    launch = perch = catPos = drag = null;
    suppressClick = false;
    cat.hidden = true;
    cat.classList.remove('flying');
    taps.length = 0;
    remaining = total;
    started = previous = lastHit = performance.now();
    for (const p of pieces) p.removed = 0;
    loose.length = 0;
    hint.replaceChildren(...prompt.cloneNode(true).childNodes);
    root.hidden = false;
    root.classList.remove('closing');
    document.body.classList.add('archive-open');
    onTop();
    update();
    resize();
  }
  function finish() {
    if (!active) return;
    clearTimeout(closing);
    clearTimeout(hintTimer);
    root.classList.add('closing');
    closing = setTimeout(() => {
      active = false;
      closing = 0;
      hovered = null;
      cancelAnimationFrame(frame);
      frame = 0;
      root.hidden = true;
      document.body.classList.remove('archive-open', 'archive-top');
      document.dispatchEvent(new Event('archive-closed'));
      document.querySelector('.hero-title').focus({preventScroll: true});
    }, reduced.matches ? 0 : 420);
  }
  for (let n = 0; n < total; n++) meter.append(document.createElement('span'));
  replay.hidden = false;
  replay.addEventListener('click', () => {
    start();
    window.scrollTo({top: 0, behavior: 'instant'});
    action.focus({preventScroll: true});
  });
  // The archivist perches on a stack. Tapping the cat also dislodges a book.
  const cat = root.querySelector('.archive-cat');
  const pupils = cat.querySelector('.cat-pupils');
  let perch, launch, catPos, drag, suppressClick, hintTimer;
  const taps = [];
  function moveCat(now, progress) {
    if (total - remaining < 3 || !remaining) {
      cat.hidden = true;
      return;
    }
    const pile = pieces.findLast(p => p.pile === 0 && !p.removed)
      || pieces.findLast(p => p.pile === 1 && !p.removed)
      || pieces.findLast(p => !p.removed);
    if (!perch) perch = {appeared: now};
    perch.book = pile;
    let size = max(.42, scale * .82);
    let x = width / 2 + pile.x * scale;
    let y = top + scale * (pile.y - pile.lift - pile.h * .5) - 53 * size;
    const age = reduced.matches ? 1 : ease((now - perch.appeared) / 370);
    let angle = 0;
    if (launch) {
      const t = reduced.matches ? 1 : clamp((now - launch.start) / 2850);
      if (t >= 1) {
        launch = null;
        cat.classList.remove('flying');
      } else {
        const a = tau * t;
        const cy = top + (226 + 23 * progress - extra * (1 - progress * .45)) * scale;
        const rx = min(372 * scale, width * .4);
        const blend = ease(min(t, 1 - t) * 5);
        x = (launch.x * (1 - t) + x * t) * (1 - blend) + (width / 2 - rx * cos(a)) * blend;
        y = (launch.y * (1 - t) + y * t) * (1 - blend) + (cy - scale * 129 * sin(a + .5)) * blend;
        size *= 1 - .38 * blend;
        angle = a;
      }
    }
    catPos = {x, y};
    cat.hidden = false;
    cat.style.transform = `translate(${x}px,${y}px) rotate(${angle}rad) scale(${size * age}) translate(-70px,-59px)`;
  }
  function notice(message) {
    clearTimeout(hintTimer);
    const line = hint.querySelector('span');
    if (!line) return;
    line.textContent = message;
    hintTimer = setTimeout(() => { line.textContent = prompt.querySelector('span').textContent; }, 2100);
  }
  cat.addEventListener('click', () => {
    if (!perch || launch || closing || !active) return;
    if (!reduced.matches) {
      launch = {...catPos, start: performance.now()};
      cat.classList.add('flying');
    }
    const book = perch.book;
    if (!book.removed) remove({detail: 0}, book);
    notice(reduced.matches ? 'Кот одобрил' : 'Кот вышел на орбиту');
    action.focus({preventScroll: true});
  });

  // Preserve native vertical scrolling on touch screens. A horizontal swipe
  // or mouse drag detaches just the selected volume from the resting layer.
  function releaseDrag() {
    if (!drag) return;
    drag = null;
    cached = null;
    hovered = null;
    requestDraw();
  }
  action.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || closing || !remaining) return;
    suppressClick = false;
    const book = pick(e);
    if (!book || book.y === undefined) return;
    action.setPointerCapture(e.pointerId);
    drag = {book, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, start: e.timeStamp};
  });
  action.addEventListener('pointermove', e => {
    if (!e.isPrimary) return;
    if (catPos && !reduced.matches) {
      const dx = e.clientX - catPos.x, dy = e.clientY - catPos.y + scrollY;
      const r = max(60, hypot(dx, dy));
      pupils.setAttribute('transform', `translate(${5 * dx / r} ${2 * dy / r})`);
    }
    if (drag && drag.id === e.pointerId) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moving && hypot(dx, dy) < 8) return;
      if (!drag.moving) cached = null;
      Object.assign(drag, {moving: true, dx: dx / scale, dy: dy / scale});
      suppressClick = true;
    } else if (e.pointerType === 'mouse') hovered = pick(e);
    requestDraw();
  });
  action.addEventListener('pointerup', e => {
    if (!drag || drag.id !== e.pointerId) return;
    if (drag.moving) remove(e, drag.book, drag);
    releaseDrag();
  });
  action.addEventListener('lostpointercapture', releaseDrag);
  action.addEventListener('pointercancel', releaseDrag);
  action.addEventListener('pointerleave', () => { hovered = null; requestDraw(); });
  action.addEventListener('click', e => {
    if (!e.detail || !suppressClick) remove(e);
    suppressClick = false;
  });
  skip.addEventListener('click', finish);
  window.addEventListener('keydown', e => {
    if (active && e.key === 'Escape' && scrollY < height) finish();
  });
  window.addEventListener('resize', () => { if (active) resize(); });
  window.addEventListener('scroll', () => { onTop(); requestDraw(); }, {passive: true});
  document.addEventListener('visibilitychange', requestDraw);
  reduced.addEventListener('change', requestDraw);
  moon.addEventListener('load', requestDraw);
  document.fonts.ready.then(() => { if (active) resize(); });
  if (!location.hash) start();
})();
