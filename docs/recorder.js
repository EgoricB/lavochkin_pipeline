(() => {
  const panel = document.querySelector('.recorder');
  const audio = panel.querySelector('audio');
  const deck = panel.querySelector('.tape-deck');
  const controls = panel.querySelector('.tape-controls');
  const play = controls.querySelector('button');
  const slider = controls.querySelector('input');
  const display = deck.querySelector('.tape-time');
  const length = controls.querySelector('.tape-length');
  const wave = controls.querySelector('.tape-wave');
  // RMS amplitude of the archived fragment in 92 equal intervals.
  const levels = [
    49,87,92,186,188,176,160,154,166,152,150,169,179,184,200,165,181,188,204,207,174,190,188,
    243,292,323,250,185,210,211,272,318,270,369,367,312,340,297,347,388,300,282,200,226,273,280,
    267,185,196,201,216,235,267,259,204,191,172,160,157,151,156,152,152,158,159,163,156,163,180,
    173,190,222,330,268,252,265,226,207,182,228,204,166,187,189,176,210,213,235,203,231,124,60
  ];
  const bars = levels.map(value => {
    const bar = document.createElement('i');
    bar.style.height = (value / 11) + 'px';
    wave.append(bar);
    return bar;
  });
  const stamp = seconds => '0:' + String(Math.round(seconds)).padStart(2, '0');
  function updateTime() {
    const duration = audio.duration || Number(slider.max);
    slider.max = duration;
    slider.value = audio.currentTime;
    slider.setAttribute('aria-valuetext', stamp(audio.currentTime) + ' из ' + stamp(duration));
    display.textContent = '0' + stamp(audio.currentTime);
    length.textContent = stamp(duration);
    const current = Math.round(audio.currentTime / duration * bars.length);
    bars.forEach((bar, i) => bar.classList.toggle('played', i < current));
  }
  function updateState() {
    const playing = !audio.paused && !audio.ended;
    panel.classList.toggle('playing', playing);
    const label = playing ? 'Приостановить запись' : 'Слушать «Интернационал»';
    for (const button of [deck, play]) button.setAttribute('aria-label', label);
    updateTime();
  }
  function nativePlayer() {
    deck.hidden = controls.hidden = true;
    audio.hidden = false;
  }
  async function toggle() {
    if (!audio.paused) return audio.pause();
    if (audio.ended) audio.currentTime = 0;
    try { await audio.play(); }
    catch (error) { if (error.name !== 'AbortError') nativePlayer(); }
  }
  for (const button of [deck, play]) button.addEventListener('click', toggle);
  for (const event of ['playing', 'pause', 'ended']) audio.addEventListener(event, updateState);
  for (const event of ['loadedmetadata', 'timeupdate', 'seeked']) audio.addEventListener(event, updateTime);
  audio.addEventListener('error', nativePlayer);
  slider.addEventListener('input', () => { audio.currentTime = Number(slider.value); updateTime(); });
  if (audio.error) return;
  updateState();
  deck.hidden = controls.hidden = false;
  audio.hidden = true;
})();
