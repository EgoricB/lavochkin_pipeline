// Small, optional illustrations in the margins of the article.
(() => {
  'use strict';
  const film = document.createElement('canvas');
  film.className = 'margin-film';
  film.setAttribute('aria-hidden', 'true');
  let c = film.getContext('2d');
  if (!c) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const {sin, cos, PI, min, max, abs, sqrt, hypot} = Math;
  const tau = 2 * PI, ink = '#182637', cream = '#fff4d9', red = '#d94525';
  const gold = '#e9a23c', steel = '#819aa4', blue = '#285872', skin = '#f2b178';
  const unit = v => max(0, min(1, v));
  function path(d, color, stroke = ink, line = 2.4) {
    const p = new Path2D(d);
    if (color) { c.fillStyle = color; c.fill(p); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = line; c.stroke(p); }
  }
  function oval(x, y, w, h, color, border, size = 2) {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, tau);
    if (color) { c.fillStyle = color; c.fill(); }
    if (border) { c.strokeStyle = border; c.lineWidth = size; c.stroke(); }
  }
  function line(x, y, u, v, color = ink, size = 2) {
    c.beginPath();
    c.moveTo(x, y); c.lineTo(u, v);
    c.lineWidth = size; c.strokeStyle = color; c.stroke();
  }
  function group(x, y, angle, scale, paint) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    paint();
    c.restore();
  }
  function text(str, x, y, size, color) {
    c.font = 'bold ' + size + 'px monospace';
    c.textAlign = 'center';
    c.fillStyle = color;
    c.fillText(str, x, y);
  }
  function rocket(t, burning) {
    if (burning) {
      for (const x of [-18, 0, 18]) {
        group(x, 0, 0, 1, () => {
          const length = (x ? 57 : 85) + 12 * sin(71 * t + x);
          path(`M-8 -7 Q-14 16 0 ${length} Q15 15 8 -7`, '#ff6825', gold, 3);
          path(`M-6 -5 Q-8 9 0 ${length * .7} Q7 9 6 -5`, '#fff3aa', null);
        });
      }
    }
    path('M-8 -20L-12 0H12L8 -20Z', steel);
    path('M-12 -12V-92L-15 -104V-129Q-13 -145 0 -162Q13 -145 15 -129V-104L12 -92V-12Z', cream);
    path('M5 -152L13 -129V-105L10 -93V-14H2L5 -102Z', '#c4d2ce', null);
    path('M-10 -141 Q-7 -153 0 -162 Q7 -153 10 -141Z', red);
    path('M-15 -111H15V-103H-15Z', red, ink, 1.5);
    path('M-12 -92H12V-86H-12Z', blue, ink, 1.5);
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      path('M14 -21L11 0H27L23 -21Z', ink);
      path('M16 -16L35 -7L25 -33Z', red);
      path('M9 -12V-78Q25 -56 28 -21V-12Z', '#adbfbd');
      path('M13 -61Q20 -43 20 -22H13Z', cream, null);
      path('M10 -22H28V-13H10Z', red, ink, 1.5);
      c.restore();
    }
    for (const [i, ch] of [...'СССР'].entries()) text(ch, 0, -68 + i * 13, 14, '#ac251b');
    text('10', 0, -118, 14, ink);
  }

  function rover(distance, t) {
    // Rocker arms articulate independently over the transverse ridges.
    const offsets = [-54, -18, 18, 54];
    const ridge = x => 2 * sin(x / 23) + 1.4 * cos(x / 14);
    const slope = (ridge(distance + 54) - ridge(distance - 54)) / 108;
    group(0, -36 + ridge(distance) * .55, slope, 1, () => {
      path('M-45 0H45L65 -49H-64Z', gold);
      path('M-41 -4H38L49 -31H-52Z', '#e7dcbb');
      path('M-59 -34H60V-45H-59Z', cream);
      for (let x = -44; x < 42; x += 14) line(x, -42, x, -36, ink, 1.6);
      path('M-31 -5L-40 -29H-24L-20 -5Z', '#ba7d30', null);
      text('СССР', 8, -11, 18, '#ae2c1c');
      group(-59, -50, -.2 + .03 * sin(t * 7), 1, () => {
        path('M0 0L-23 -60L-8 -66L12 -5Z', blue);
        for (let i = 1; i < 7; i++) line(-3 * i, -8 * i, 12 - i * 3, -5 - 8 * i, '#e3e3c2', 1);
      });
      line(-20, -48, -20, -92, ink, 4);
      group(-20, -93, -.43 + .13 * sin(t * 3.2), 1, () => {
        path('M-27 -12 Q0 28 27 -12Z', '#c0d0ce');
        oval(0, -12, 27, 6, cream, ink);
        line(0, -13, 0, -30);
        oval(0, -30, 4, 4, red, ink);
      });
      line(28, -48, 28, -98);
      oval(28, -98, 3, 3, red, ink);
      line(49, -55, 60, -85);
      path('M31 -47V-64H66V-45Z', steel);
      for (const x of [41, 58]) {
        oval(x, -56, 7, 7, ink);
        oval(x + 2, -58, 2.5, 2.5, cream);
      }
    });
    for (const x of offsets) {
      const y = -16 + ridge(distance + x);
      line(x * .74, -41, x, y, ink, 7);
      group(x, y, distance / 16, 1, () => {
        oval(0, 0, 15, 15, steel, ink, 3);
        for (let i = 0; i < 12; i++) {
          c.rotate(tau / 12);
          line(0, -3, 0, -14, ink, 1.4);
          line(-2, -16, 2, -16, ink, 3);
        }
        oval(0, 0, 5, 5, gold, ink);
      });
    }
  }

  // Solve the knee position from the hip and foot. During the support phase
  // the shoe moves backwards at walking speed, keeping it planted on the page.
  function engineer(distance, t) {
    const phase = distance / 102;
    const bounce = 4 * cos(phase * tau * 2);
    const hipY = -54 + bounce;
    function leg(offset, color) {
      const step = (phase + offset) % 1;
      const x = step < .5 ? 25.5 - step * 102 : -25.5 * cos((step - .5) * tau);
      const y = -6 - (step < .5 ? 0 : 17 * sin((step - .5) * tau));
      const d = hypot(x, y - hipY);
      const bend = sqrt(max(0, 29 ** 2 - (d / 2) ** 2)) / d;
      const kneeX = x / 2 + bend * (y - hipY), kneeY = (hipY + y) / 2 - bend * x;
      for (const [hue, thickness] of [[ink, 16], [color, 11]]) {
        line(0, hipY, kneeX, kneeY, hue, thickness);
        line(kneeX, kneeY, x, y, hue, thickness);
      }
      group(x, y, step < .5 ? 0 : .3 * sin(step * tau * 2), 1, () => {
        path('M-7 -6L5 -6Q18 -4 17 4H-7Z', '#894222');
        line(-7, 4, 17, 4, ink, 4);
      });
    }
    leg(.5, '#263d50');
    leg(0, blue);
    group(0, hipY, 0, 1, () => {
      const swing = 26 * cos(phase * tau);
      line(6, -33, 15 + swing, -7, ink, 14);
      oval(15 + swing, -7, 7, 7, skin, ink);
      path('M-18 2L-15 -33Q0 -53 15 -37L21 1Z', blue);
      path('M9 -36L12 -5M-16 -5H19', null, ink, 2);
      path('M-13 -34L-42 -41L-65 -32L-51 -31L-53 -23L-33 -33L-10 -27Z', red);
      path('M-11 -37L-44 -52L-40 -41L-14 -28Z', red);
      path('M-9 -32Q-35 -49 -24 -75Q-11 -94 13 -81Q26 -78 27 -61L35 -54Q35 -50 27 -50Q26 -29 -9 -32Z', skin);
      path('M-17 -50Q-32 -54 -29 -68L-39 -73L-29 -77L-38 -87L-15 -84L-18 -93Q3 -86 12 -88Q34 -92 33 -76Q26 -67 4 -70L-7 -53Z', '#743b27');
      oval(-13, -55, 7, 8, skin, ink);
      line(-20, -64, 13, -64, ink, 6);
      oval(15, -63, 12, 12, '#d7e8da', ink, 3);
      oval(20, -62, 3, 5, ink);
      path('M14 -45Q18 -40 25 -45', null, ink);
      path('M-18 -41Q-5 -32 18 -38L19 -29Q-3 -23 -18 -31Z', red);
      const hand = -12 - swing;
      line(-10, -26, hand, -3, ink, 17);
      line(-10, -26, hand, -3, '#457999', 12);
      group(hand, -3, -.22 + swing / 120, 1, () => {
        path('M-22 -8H25V6H-22Z', cream);
        oval(25, -1, 4, 7, '#c6d9d4', ink);
        line(-9, -8, -9, 6, red, 3);
        oval(1, -3, 7, 7, skin, ink);
      });
    });
  }
  const actors = {launch: rocket, walk: engineer, ride: rover};
  const actionText = {launch: 'Дать тяги!', walk: 'Прыгнуть!', ride: 'Перепрыгнуть кратер!'};
  let active, frame, start, impulse, w, h, ratio, speedup;
  function fit() {
    w = window.innerWidth;
    h = window.innerHeight;
    ratio = min(2, window.devicePixelRatio);
    film.width = Math.round(w * ratio);
    film.height = Math.round(h * ratio);
    c = film.getContext('2d');
    c.scale(ratio, ratio);
    c.lineJoin = c.lineCap = 'round';
  }
  function stop() {
    if (!active) return;
    cancelAnimationFrame(frame);
    film.remove();
    active.querySelector('span').textContent = active.dataset.label;
    active = null;
  }
  function play(button) {
    const now = performance.now();
    const scene = button.dataset.scene;
    if (active === button && !reduced.matches) {
      if (scene === 'launch') speedup ||= now;
      else if (now - impulse > 950) impulse = now;
      return;
    }
    stop();
    active = button;
    button.querySelector('span').textContent = reduced.matches ? 'Готово!' : actionText[scene];
    document.body.append(film);
    fit();
    start = now;
    impulse = -Infinity;
    speedup = 0;
    frame = requestAnimationFrame(animate);
  }
  function animate(now) {
    if (!active) return;
    const scene = active.dataset.scene;
    const t = (now - start) / 1000;
    const scale = min(1.34, w / 445, h / 420);
    const floor = h - max(26, h * .075);
    c.clearRect(0, 0, w, h);
    if (reduced.matches) {
      if (t > 1.6) return stop();
      group(w / 2, floor, 0, scale, () => actors[scene](0, 0));
    } else if (scene === 'launch') {
      const elapsed = t + (speedup ? (now - speedup) / 670 : 0);
      if (elapsed > 3.05) return stop();
      const ascent = max(0, (elapsed - .62) / 2.25) ** 2;
      const x = w * (.37 + .18 * ascent ** 1.6);
      const y = floor - (h + 140 * scale) * ascent;
      // The exhaust expands along the ground as the vehicle lifts off.
      for (let i = 0; i < 54; i++) {
        const age = elapsed - i * .023;
        if (age <= 0 || age > 1.35) continue;
        const radius = scale * (6 + 30 * age);
        const dx = (i % 2 ? 1 : -1) * (12 + age * (60 + (i * 43) % 161));
        c.globalAlpha = .85 * unit((1.35 - age) * 1.7);
        oval(x + dx * scale, floor - scale * age * (5 + i * 31 % 104), radius * 1.43, radius,
          i % 3 ? '#ddd4bf' : '#f6eddb', '#ae9f8c', 1);
      }
      c.globalAlpha = 1;
      group(x + sin(t * 65) * 1.2, y, ascent * .35, scale, () => rocket(t, elapsed > .24));
    } else {
      const driving = scene === 'ride';
      const duration = driving ? 5.4 : 7.6;
      if (t > duration) return stop();
      const distance = (w / scale + 180) * t / duration;
      const x = scale * (distance - 90);
      const jump = unit((now - impulse) / 950);
      const lift = 4 * jump * (1 - jump);
      const y = floor - scale * lift * (driving ? 106 : 134);
      if (driving && lift > 0) {
        const across = (w + 180 * scale) * .95 / duration;
        const crater = x + (.5 - jump) * across;
        c.globalAlpha = min(1, lift * 2);
        group(crater, floor, 0, scale, () => {
          oval(0, 0, 54, 11, '#c5b695', ink);
          oval(0, -2, 45, 8, '#5e594f', ink);
          oval(-7, 1, 33, 4, '#958675');
          oval(-60, 6, 4, 2, '#c5b695', ink);
          oval(45, 10, 5, 3, '#c5b695', ink);
        });
        c.globalAlpha = 1;
      }
      group(x, floor, 0, scale, () => {
        oval(0, 1, (driving ? 78 : 42) * (1 - lift * .5), 5, '#251f1638');
        if (driving && lift < .05) {
          for (let i = 0; i < 18; i++) {
            const age = (t * 1.6 + i / 18) % 1;
            const size = 1 + age * 5;
            oval(-56 - age * (80 + i % 3 * 24), -age * (1 - age) * (59 + i % 5 * 22),
              size, size, 'rgba(144,121,90,' + (1 - age) * .72 + ')');
          }
        }
      });
      const tilt = -sin(tau * jump) * (driving ? .3 : .21);
      group(x, y, tilt, scale, () => actors[scene](distance, t));
    }
    frame = requestAnimationFrame(animate);
  }

  for (const button of document.querySelectorAll('.margin-play')) {
    const scene = button.dataset.scene;
    const icon = button.querySelector('canvas');
    c = icon.getContext('2d');
    c.scale(2, 2);
    c.lineCap = c.lineJoin = 'round';
    oval(54, 72, 39, 3, '#4d382f29');
    for (const [x, y] of [[15, 34], [86, 21], [75, 12]]) {
      line(x - 3, y, x + 3, y, '#a47145', 1);
      line(x, y - 3, x, y + 3, '#a47145', 1);
    }
    group(54, 72, 0, scene === 'ride' ? .49 : .42, () => actors[scene](0, 0));
    button.dataset.label = button.querySelector('span').textContent;
    button.addEventListener('click', () => play(button));
    button.hidden = false;
  }
  window.addEventListener('keydown', e => { if (e.key === 'Escape') stop(); });
  window.addEventListener('resize', () => { if (active) fit(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
})();
