// Small, optional illustrations in the margins of the article.
(() => {
  'use strict';
  const film = document.createElement('canvas');
  film.className = 'margin-film';
  film.setAttribute('aria-hidden', 'true');
  let c = film.getContext('2d');
  if (!c) return;
  const portrait = new Image();
  portrait.src = 'tsiolkovsky.webp';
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
  function engineer(distance) {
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
      path('M-18 -41Q-5 -32 18 -38L19 -29Q-3 -23 -18 -31Z', red);
      group(1, -32, .03 * sin(phase * tau), 1, () => {
        c.drawImage(portrait, -40, -74, 83, 83);
      });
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

  // Keep the real focusable target over the illustration as it moves.

  const baseSize = .6;
  let active, frame, start, impulse, w, h, speedup;
  function fitSurface(surface, width, height) {
    const ratio = min(2, window.devicePixelRatio);
    surface.width = Math.round(width * ratio);
    surface.height = Math.round(height * ratio);
    c = surface.getContext('2d');
    c.scale(ratio, ratio);
    c.lineJoin = c.lineCap = 'round';
    return c;
  }
  function stop() {
    if (!active) return;
    cancelAnimationFrame(frame);
    film.remove();
    active.classList.remove('moving');
    active.style.transform = '';
    active.setAttribute('aria-label', active.dataset.label);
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
    active.classList.add('moving');
    active.setAttribute('aria-label', scene === 'launch' ? 'Ускорить ракету' : 'Подпрыгнуть');
    document.body.append(film);
    w = window.innerWidth;
    h = window.innerHeight;
    fitSurface(film, w, h);
    start = now;
    impulse = -Infinity;
    speedup = 0;
    frame = requestAnimationFrame(animate);
  }
  function animate(now) {
    if (!active) return;
    c = film.getContext('2d');
    const scene = active.dataset.scene;
    const t = (now - start) / 1000;
    const bounds = active.parentElement.getBoundingClientRect();
    const origin = bounds.left + 50, floor = bounds.top + 110;
    if (bounds.bottom < 0 || bounds.top > h) return stop();
    let x = origin, y = floor, size = baseSize;
    c.clearRect(0, 0, w, h);
    if (reduced.matches) {
      if (t > 1.4) return stop();
      group(x, y, 0, size, () => {
        if (scene === 'launch') rocket(0, true);
        else engineer(31);
      });
    } else if (scene === 'launch') {
      const elapsed = t + (speedup ? (now - speedup) / 670 : 0);
      if (elapsed > 2.85) return stop();
      const ascent = max(0, (elapsed - .62) / 2.15) ** 2;
      size += .28 * unit(elapsed * 1.8);
      x += sin(t * 65) * 1.2 + w * .12 * ascent ** 1.6;
      y -= (floor + 125) * ascent;
      for (let i = 0; i < 44; i++) {
        const age = elapsed - i * .023;
        if (age <= 0 || age > 1.35) continue;
        const radius = 4 + 19 * age;
        const dx = (i % 2 ? 1 : -1) * (12 + age * (37 + (i * 43) % 97));
        c.globalAlpha = .8 * unit((1.35 - age) * 1.7);
        oval(origin + dx, floor - age * (5 + i * 31 % 56), radius * 1.43, radius,
          i % 3 ? '#ddd4bf' : '#f6eddb', '#ae9f8c', 1);
      }
      c.globalAlpha = 1;
      group(x, y, ascent * .28, size, () => rocket(t, elapsed > .24));
    } else {
      const duration = min(9, max(5, w / 162));
      if (t >= duration) return stop();
      const zoom = unit(min(t, duration - t) / .55);
      const fullSize = min(1.2, w / 395);
      size += (fullSize - baseSize) * zoom;
      const travel = (w + 190) * t / duration;
      x = (origin + travel + 95) % (w + 190) - 95;
      const jump = unit((now - impulse) / 950);
      const lift = 4 * jump * (1 - jump);
      const baseline = floor + (max(200, min(h - 22, floor + 95)) - floor) * zoom;
      y = baseline - min(120, baseline * .36) * lift;
      oval(x, baseline, size * 42 * (1 - .5 * lift), 4, '#251f1638');
      group(x, y, -.21 * sin(tau * jump), size, () => engineer(travel / fullSize));
    }
    active.style.transform = `translate(${x - origin}px,${y - floor}px) scale(${size / baseSize})`;
    frame = requestAnimationFrame(animate);
  }

  function drawRocketIcon(button) {
    fitSurface(button.querySelector('canvas'), 100, 120);
    oval(50, 110, 30, 3, '#4d382f29');
    for (const [x, y] of [[15, 54], [86, 34], [77, 14]]) {
      line(x - 3, y, x + 3, y, '#a47145', 1);
      line(x, y - 3, x, y + 3, '#a47145', 1);
    }
    group(50, 110, 0, baseSize, () => rocket(0, false));
  }
  function enableIllustration(button) {
    button.dataset.label = button.getAttribute('aria-label');
    button.addEventListener('click', () => play(button));
    button.hidden = false;
  }
  const launch = document.querySelector('[data-scene="launch"]');
  drawRocketIcon(launch);
  enableIllustration(launch);
  const walk = document.querySelector('[data-scene="walk"]');
  // The idle illustration contains the complete figure. Wait for the
  // separate head sprite to decode before enabling the animated version.
  Promise.all([walk.querySelector('img').decode(), portrait.decode()])
    .then(() => enableIllustration(walk))
    .catch(() => { walk.hidden = false; walk.disabled = true; });
  window.addEventListener('keydown', e => { if (e.key === 'Escape') stop(); });
  window.addEventListener('resize', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });


  // Lunar traverse. Positions are in course units, independent of screen size.
  const run = document.querySelector('.moon-run');
  const track = run.querySelector('.moon-track');
  const surface = track.querySelector('canvas');
  const vehicle = track.querySelector('button');
  const caption = run.querySelector('figcaption');
  const counter = run.querySelector('.moon-count');
  // An endless scroll. Keep only the terrain near the player, even on long runs.
  // Distances: NASA Deep Space Chronicle (Luna 17) and Karachevtseva et al.,
  // Icarus 283, doi:10.1016/j.icarus.2016.05.021 (Lunokhod 2).
  const goals = [...run.querySelectorAll('.moon-goal')].map(el => ({
    el, km: Number(el.dataset.km), name: el.querySelector('span').textContent
  }));
  const unitsPerKm = 234;
  const holes = [];
  let worldWidth, worldHeight, ground, scale, surfaceContext;
  let visible = false, loop = 0, last = 0, clock = 0;
  let state = 'ready', pos = 0, elapsed = 0, lift = 0, angle = 0;
  let takeoff = 0, initialLift = 0, landing = -1, notice = '', noticeUntil = 0;
  let activeHole, lastReading = -1;

  function extendCourse() {
    // Limit the jump to 200 units. Even the closest pair leaves room to land.
    while (holes.length && holes[0].center < pos - 500) holes.shift();
    while (!holes.length || holes.at(-1).center < pos + worldWidth + 480) {
      const prev = holes.at(-1);
      let size = .86;
      if (prev) {
        size = .63 + Math.random() * .68;
        if (abs(prev.size - size) < .16) size += size > .97 ? -.32 : .32;
      }
      let center = prev ? prev.center + 250 + Math.random() * 170 : 251;
      for (const goal of goals) {
        const flag = goal.km * unitsPerKm;
        if (abs(center - flag) < 121) center = flag + 121;
      }
      holes.push({center, size, depth: 19 + 10 * size, cleared: false});
    }
  }
  function showHint() {
    const message = state === 'ready' ? 'Нажмите на луноход, чтобы начать заезд.'
      : state === 'stuck' ? 'Застрял! Нажмите на луноход, чтобы вытолкнуть его.'
      : noticeUntil > clock ? notice
      : reduced.matches ? 'Нажимайте на луноход, чтобы преодолеть кратеры.'
      : 'Нажмите на луноход перед кратером, чтобы перепрыгнуть его.';
    if (caption.textContent !== message) caption.textContent = message;
  }
  function setState(next) {
    state = next;
    run.dataset.state = next;
    vehicle.setAttribute('aria-label', next === 'ready' ? 'Начать заезд' :
      next === 'stuck' ? 'Вытолкнуть луноход' : 'Прыжок');
    showHint();
  }
  function odometer() {
    const km = pos / unitsPerKm;
    const reading = Math.floor(km * 100);
    if (lastReading !== reading) {
      counter.textContent = (reading / 100).toFixed(2).replace('.', ',');
      lastReading = reading;
      for (const goal of goals) {
        if (goal.el.classList.contains('reached')) continue;
        goal.el.style.setProperty('--progress', unit(km / goal.km));
        if (km >= goal.km) {
          goal.el.classList.add('reached');
          goal.el.setAttribute('aria-label', goal.name + ', дистанция пройдена');
          notice = 'Пройдена дистанция «' + goal.name + '»! ' +
            (goal === goals[0] ? 'Впереди «Луноход-2».' : 'Теперь вы ставите свой рекорд.');
          noticeUntil = clock + 4;
        }
      }
    }
    showHint();
  }

  function advance(dt) {
    clock += dt;
    elapsed += dt;
    if (state === 'sink') {
      const t = unit(elapsed / .44);
      pos = takeoff + max(0, activeHole.center - takeoff) * (1 - (1 - t) ** 2);
      lift = -activeHole.depth * sin(t * PI / 2);
      angle = .35 * sin(t * PI) + .09 * t;
      if (t >= 1) setState('stuck');
      return;
    }
    const speed = 122 + 54 * (1 - Math.exp(-pos / 5300)) + 6 * sin(pos / 430);
    pos += dt * speed;
    if (state === 'jump') {
      const t = unit((pos - takeoff) / 200);
      lift = initialLift * (1 - t) + 4 * t * (1 - t) * 81;
      angle = -.29 * sin(tau * t);
      if (t >= 1) {
        landing = clock;
        setState('drive');
        activeHole = null;
      }
    }
    const next = holes.find(hole => !hole.cleared);
    const offset = pos - next.center;
    const radius = next.size * 34;
    if (offset > radius) {
      next.cleared = true;
    } else if (offset >= -radius && lift < 7 && activeHole !== next) {
      // If the wheels caught the far lip on descent, roll forward, never
      // backwards. The odometer stays monotonic even during a rescue.
      takeoff = pos;
      activeHole = next;
      elapsed = 0;
      setState('sink');
    }
  }
  function tapRover() {
    if (state === 'ready') {
      setState('drive');
    } else if (reduced.matches) {
      const next = holes.find(hole => !hole.cleared);
      pos = next.center + 82;
      next.cleared = true;
      clock += 2;
      angle = lift = 0;
      activeHole = null;
      setState('drive');
    } else if (state !== 'jump') {
      initialLift = lift;
      takeoff = pos;
      elapsed = 0;
      setState('jump');
    }
    paintCourse();
    schedule();
  }
  const elevation = x => 7 * sin(x / 122) + 3.5 * sin(x / 53) + 2 * cos(x / 37);
  const slopeAt = x => Math.atan((elevation(x + 25) - elevation(x - 25)) / 50);
  function tint(day, night, ratio) {
    return 'rgb(' + day.map((v, i) => Math.round(v + (night[i] - v) * ratio)).join(',') + ')';
  }
  // An engraved paper landscape with two distant ridges and a moving foreground.
  function landscape(camera) {
    const night = .5 - .5 * cos(pos / 1130);
    const sky = c.createLinearGradient(0, 0, 0, ground);
    sky.addColorStop(0, tint([250,248,244], [11,23,42], night));
    sky.addColorStop(.33, tint([218, 231, 231], [21, 43, 69], night));
    sky.addColorStop(1, tint([180, 203, 210], [111, 121, 142], night));
    c.fillStyle = sky;
    c.fillRect(0, 0, worldWidth, ground);
    const earth = worldWidth * (.68 + .16 * cos(pos / 1330));
    group(earth, 63 + 13 * sin(pos / 780), -.27 + .15 * sin(pos / 320), 1, () => {
      oval(0, 0, 28, 28, '#477892', ink, 1.6);
      path('M-25 -10L-17 -20L-8 -21L-4 -14L-6 -9L-17 -6L-19 0L-10 3L-6 10L-10 22L-15 17L-18 7L-25 0Z M2 -21L11 -22L20 -15L18 -10L8 -10L4 -1L-2 -3L-7 -8L1 -14Z M0 4L12 0L17 6L4 18Z', '#c4d2b4', null);
      path('M-22 -17A28 28 0 0 1 11 26Q33 -18 -22 -17', '#152c46a1', null);
      path('M-25 3Q-7 -2 8 3M5 -12L21 -10M-5 18L9 16', null, '#fff8e4', 2);
    });
    const starColor = tint([105, 135, 150], [255, 242, 213], night);
    for (let i = 0; i < 38; i++) {
      const span = worldWidth + 20;
      const x = (((i * .618034) % 1) * span + span - (pos * .026) % span) % span - 10;
      const y = 10 + (1 + sin(i * 189.51 + 3.13 * i * i)) * 55;
      if (hypot(x - earth, y - 63 - 13 * sin(pos / 780)) < 33) continue;
      const r = i % 5 ? .85 : 2.7 + sin(i + clock * 3);
      line(x - r, y, x + r, y, starColor, 1);
      line(x, y - r, x, y + r, starColor, 1);
    }
    const streak = (clock + 2.4) % 8;
    if (streak < 1.4) {
      const x = worldWidth * (1 - streak * .76), y = 16 + 62 * streak;
      line(x, y, x + 47, y - 10, cream, 1.7);
      oval(x, y, 3, 3, '#ffb452', cream, 1);
    }
    for (let layer = 0; layer < 2; layer++) {
      const v = layer ? .25 : .1;
      const step = layer ? 53 : 76;
      const rock = layer ? tint([188,187,169], [88,99,114], night) : tint([205,213,205], [127,140,151], night);
      const shadow = layer ? tint([150,158,147], [57,70,89], night) : tint([172,190,186], [88,106,129], night);
      for (let i = Math.floor(camera * v / step) - 2; i < (worldWidth + camera * v) / step + 2; i++) {
        const x = step * i - camera * v;
        const y = ground - (layer ? 26 : 49) - 13 * sin(i * 7.9) - 12 * cos(i * 4.7);
        const ridge = y + 5 * sin(i * 2.4);
        path(`M${x - step} ${ground}L${x - 11} ${y + 3}L${x} ${ridge}L${x + 9} ${y + 4}L${x + step} ${ground}`,
          rock, shadow, 1);
        path(`M${x} ${ridge}L${x + 11} ${y + 7}L${x + step - 1} ${ground}H${x + 9}L${x + 1} ${y + 14}L${x - 9} ${y + 18}Z`,
          shadow, null);
      }
    }
    // A distant lander passes behind the track, well clear of the wheels.
    const lander = worldWidth - ((pos * .51 + worldWidth * .42) % (worldWidth + 540)) + 60;
    if (lander > -60 && lander < worldWidth + 60) {
      group(lander, ground - 17, 0, .74, () => {
        for (const side of [-1, 1]) {
          line(13 * side, -28, 35 * side, 1, ink, 2.5);
          line(13 * side, -13, 30 * side, -7, ink, 1.5);
          oval(35 * side, 1, 7, 2.5, steel, ink, 1.2);
        }
        path('M-21 -31H21L16 -11H-16Z', '#d2a052', ink, 1.6);
        path('M-16 -31V-46L-8 -54H10L16 -49V-31Z', cream, ink, 1.7);
        path('M-9 -46H8V-37H-9Z', blue, ink, 1.5);
        line(-10, -53, -10, -77, ink, 1.8);
        oval(-10, -77, 3, 3, red, ink, 1);
        path('M6 -68Q3 -41 26 -56Z', steel, ink, 1.6);
        line(12, -60, 19, -68, ink, 1.4);
      });
    }
    // The hills, tyre marks, crater rims and wheel suspension share one profile.
    c.beginPath();
    for (let x = -6; x <= worldWidth + 6; x += 6) c.lineTo(x, ground + elevation(camera + x) - 13);
    c.lineTo(worldWidth + 6, worldHeight);
    c.lineTo(-6, worldHeight);
    c.fillStyle = tint([227,214,186], [164,163,165], night);
    c.fill();
    const rim = tint([109,102,92], [57,64,78], night);
    const grit = tint([184,167,133], [121,119,124], night);
    for (let i = Math.floor(camera / 10); i <= (camera + worldWidth) / 10; i++) {
      const x = i * 10 - camera, y = ground + elevation(i * 10);
      const depth = 8 + abs(i * 113 % 46);
      line(x, y, x + 10, ground + elevation(i * 10 + 10), rim, 1.5);
      line(x, y + depth, x + 3 + abs(i % 7), y + depth, grit, 1.3);
      if (!(i % 7)) oval(x, y + depth + 5, 4, 2, '#c0b59b', '#928671', 1);
      if (!(i % 13)) {
        const r = 3 + abs(i % 6);
        group(x, y - 7, 0, r / 6, () => {
          path('M-8 0L-3 -6L4 -5L8 0Z', grit, rim, 1.3);
          path('M-3 -6L0 0L-8 0Z', '#fdf1d9', null);
        });
      }
    }
    for (let x = Math.floor((pos - 29) / 9) * 9; x > max(0, camera); x -= 9) {
      if (holes.some(hole => abs(hole.center - x) < 52 * hole.size)) continue;
      const y = ground + elevation(x);
      line(x - camera, y + 1, x - camera - 4, y + 5, rim, 1.6);
    }
    for (const hole of holes) {
      const x = hole.center - camera;
      if (x < -92 || x > worldWidth + 92) continue;
      group(x, ground + elevation(hole.center), slopeAt(hole.center), 1, () => {
        c.scale(hole.size, hole.depth / 30);
        path('M-62 0L-54 -6L-48 -4Q0 -20 48 -4L56 -6L61 0Q41 44 0 46Q-42 45 -62 0Z', '#b09979', '#6c655b', 1.5);
        path('M-51 -1Q0 -16 51 -1Q36 39 0 39Q-31 38 -51 -1Z', '#534e48', ink, 1.6);
        path('M-30 20Q-11 0 41 4Q10 51 -30 20', '#807464', null);
        path('M-44 0Q-6 -12 47 -1', null, '#fbefd0', 2.4);
        oval(-16, 23, 6, 2.5, '#645649');
        oval(12, 14, 4, 2, '#645649');
        if (hole.cleared) path('M-7 12L-1 18L10 6', null, cream, 3.2);
      });
    }
    for (const [i, goal] of goals.entries()) {
      const spot = goal.km * unitsPerKm;
      const x = spot - camera;
      if (x < -66 || x > worldWidth) continue;
      group(x, ground + elevation(spot), 0, 1, () => {
        line(0, 0, 0, -89, ink, 3);
        path('M1 -86Q16 -96 45 -84L42 -60Q16 -70 1 -60Z', red, ink, 1.9);
        text('Л-' + (i + 1), 21, -71, 16, cream);
        oval(0, -90, 4, 4, gold, ink);
        oval(0, 1, 11, 3, '#998566');
      });
    }
  }

  function paintCourse() {
    c = surfaceContext;
    extendCourse();
    odometer();
    // Fix the rover's horizontal hit area so a tap works even at high speed.
    const x = min(228, max(84, worldWidth * .195));
    const camera = pos - x;
    const floor = ground + elevation(pos);
    const y = floor - lift;
    landscape(camera);
    if (lift >= 0) oval(x, floor, 38 - lift * .21, 3.8, '#251f1638');
    if (state === 'stuck') {
      group(x + 24, y - 79, .1, 1, () => {
        oval(0, 0, 14, 14, red, ink, 1.8);
        text('!', 0, 7, 21, cream);
      });
    }
    if (!reduced.matches && (state === 'drive' || clock - landing < .48)) {
      const burst = clock - landing < .48;
      for (let i = 0; i < 13; i++) {
        const age = burst ? (clock - landing) / .48 : (clock * 2.2 + i * .29) % 1;
        const dx = (burst && i % 2 ? 1 : -1) * (21 + age * (42 + i * 3));
        const dy = age * (1 - age) * (burst ? 115 : 45) * (1 + sin(i) * .55);
        c.globalAlpha = .8 * (1 - age);
        oval(x + dx, floor - dy, 2.1 + age, 2, i % 2 ? '#f6e8cd' : '#9d8263');
      }
      c.globalAlpha = 1;
    }
    const slope = slopeAt(pos) * (1 - unit(lift / 37));
    group(x, y, slope + angle, .48, () => rover(pos / .48, clock));
    if (activeHole && lift < 0) {
      const hole = activeHole;
      group(hole.center - camera, ground + elevation(hole.center), slopeAt(hole.center), 1, () => {
        c.scale(hole.size, hole.depth / 30);
        path('M-54 9Q-19 41 16 31Q38 28 54 9Q23 77 -40 35Z', '#d2bd98', '#6c655b', 1.4);
      });
    }
    vehicle.style.transform = `translate(${(x - 49) * scale}px,${(y - 71) * scale}px)`;
  }
  function sizeCourse() {
    const width = track.clientWidth, height = track.clientHeight;
    if (!width || !height) return;
    scale = max(.74, min(1, width / 650));
    worldWidth = width / scale;
    worldHeight = height / scale;
    ground = worldHeight - 71;
    surfaceContext = fitSurface(surface, width, height);
    surfaceContext.scale(scale, scale);
    vehicle.style.width = 98 * scale + 'px';
    vehicle.style.height = 85 * scale + 'px';
    paintCourse();
  }
  function schedule() {
    if (!visible || document.hidden || loop || reduced.matches ||
        state === 'ready' || state === 'stuck') return;
    loop = requestAnimationFrame(now => {
      loop = 0;
      if (visible && !document.hidden && !reduced.matches) {
        const dt = last ? min((now - last) / 1000, .05) : 0;
        last = now;
        advance(dt);
        paintCourse();
        if (state === 'ready' || state === 'stuck') last = 0;
        schedule();
      }
    });
  }
  function resume() {
    last = 0;
    schedule();
  }
  vehicle.addEventListener('pointerdown', e => {
    if (e.isPrimary && e.button === 0) vehicle.setPointerCapture(e.pointerId);
  });
  vehicle.addEventListener('click', tapRover);
  vehicle.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp') { e.preventDefault(); if (!e.repeat) tapRover(); }
  });
  reduced.addEventListener('change', () => {
    if (state === 'jump') {
      pos = takeoff + 200;
      for (const hole of holes) if (hole.center < pos - 34 * hole.size) hole.cleared = true;
      lift = angle = 0;
      activeHole = null;
      setState('drive');
    }
    sizeCourse();
    resume();
  });
  document.addEventListener('visibilitychange', resume);
  run.hidden = false;
  setState('ready');
  sizeCourse();
  new ResizeObserver(sizeCourse).observe(track);
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .65;
    resume();
  }, {threshold: [0, .65]}).observe(track);
})();
