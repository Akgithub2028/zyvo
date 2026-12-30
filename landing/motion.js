(() => {
  const body = document.body;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(pointer: fine)');
  const preview = document.querySelector('.hero-visual');
  const demo = document.querySelector('#deployment-demo');
  const controls = [...document.querySelectorAll('[data-motion-toggle]')];
  const stageButtons = [...document.querySelectorAll('.demo-step')];
  const routeNodes = [...document.querySelectorAll('.route-node')];
  const logRows = [...document.querySelectorAll('.demo-log')];
  const command = document.querySelector('#demo-command');
  const consoleText = document.querySelector('#preview-console-text');
  const consoleStage = document.querySelector('#preview-console-stage');
  const previewStatus = document.querySelector('#preview-status');
  const previewTime = document.querySelector('#preview-time');
  const previewCount = document.querySelector('#preview-count');
  const toast = document.querySelector('#preview-toast');
  const toastIcon = document.querySelector('#preview-toast-icon');
  const toastTitle = document.querySelector('#preview-toast-title');
  const toastDetail = document.querySelector('#preview-toast-detail');
  const demoLive = document.querySelector('#demo-live');
  const progressLabel = document.querySelector('#demo-progress-label');
  const percentLabel = document.querySelector('#demo-percent');
  const bars = [...document.querySelectorAll('.bars i')];

  const stages = [
    { start: 0, end: 2400, status: 'Queued', label: 'Source received', detail: 'New revision on main', icon: '↗', console: 'git push origin main', kind: 'queued', count: 24 },
    { start: 2400, end: 6400, status: 'Building', label: 'Building application', detail: 'Preparing the next release', icon: '▦', console: 'Building application image…', kind: 'building', count: 24 },
    { start: 6400, end: 10600, status: 'Checking', label: 'Health check', detail: 'Waiting for the app to respond', icon: '◎', console: 'Checking the new container…', kind: 'building', count: 24 },
    { start: 10600, end: 14000, status: 'Live', label: 'Deployment ready', detail: 'studio-web is now live', icon: '✓', console: 'Deployment ready at studio-web.localhost', kind: 'live', count: 25 }
  ];
  const logTimes = [800, 2400, 4000, 6400, 8000, 9400, 10600];
  const graphValues = [
    [36, 57, 45, 78, 55, 88, 28],
    [36, 57, 45, 78, 55, 88, 63],
    [36, 57, 45, 78, 55, 88, 86],
    [36, 57, 45, 78, 55, 88, 100]
  ];
  const duration = stages.at(-1).end;
  const fullCommand = 'git push origin main';
  let motionEnabled = !reducedMotion.matches;
  let manuallyPaused = false;
  let elapsed = motionEnabled ? 900 : duration - 1;
  let activeStage = -1;
  let previousPercent = -1;
  let previousCommand = '';
  let frameId = 0;
  let lastFrame = 0;
  let visible = new Set([preview]);

  function stageAt(time) {
    return stages.findLastIndex(stage => time >= stage.start);
  }

  function updateStage(index) {
    if (activeStage === index) return;
    activeStage = index;
    const stage = stages[index];
    previewStatus.querySelector('span').textContent = stage.status;
    previewStatus.classList.toggle('is-building', stage.kind === 'building');
    previewStatus.classList.toggle('is-queued', stage.kind === 'queued');
    previewTime.textContent = index === 3 ? 'Just now' : 'In progress';
    previewCount.textContent = stage.count;
    toastIcon.textContent = stage.icon;
    toastTitle.textContent = stage.label;
    toastDetail.textContent = stage.detail;
    toast.classList.toggle('is-building', stage.kind === 'building');
    toast.classList.toggle('is-queued', stage.kind === 'queued');
    consoleStage.textContent = stage.status;
    demoLive.lastChild.textContent = ' ' + stage.status;
    demoLive.classList.toggle('is-building', stage.kind !== 'live');
    progressLabel.textContent = stage.label;
    for (const [i, button] of stageButtons.entries()) {
      button.setAttribute('aria-pressed', String(i === index));
      button.classList.toggle('is-done', i < index);
    }
    for (const node of routeNodes) {
      const route = Number(node.dataset.route);
      node.classList.toggle('is-done', route < index || index === 3);
      node.classList.toggle('is-active', route === index && index !== 3 || route === 1 && index === 2);
    }
    for (const [i, bar] of bars.entries()) bar.style.setProperty('--value', graphValues[index][i] + '%');
  }

  function render() {
    const index = stageAt(elapsed);
    updateStage(index);
    // Finish the progress bar when the healthy release becomes live, then hold.
    const progress = Math.min(100, Math.round(elapsed / 10600 * 100));
    if (progress !== previousPercent) {
      previousPercent = progress;
      body.style.setProperty('--demo-progress', progress + '%');
      percentLabel.textContent = progress + '%';
    }
    const typed = motionEnabled ? fullCommand.slice(0, Math.max(1, Math.floor(elapsed / 45))) : fullCommand;
    if (typed !== previousCommand) {
      previousCommand = typed;
      command.textContent = typed;
    }
    const nextText = index === 0 ? typed : stages[index].console;
    if (consoleText.textContent !== nextText) consoleText.textContent = nextText;
    for (const [i, row] of logRows.entries()) {
      const hidden = elapsed < logTimes[i];
      if (row.hidden !== hidden) row.hidden = hidden;
    }
  }

  function animate(now) {
    frameId = 0;
    if (!motionEnabled || document.hidden || !visible.size) {
      lastFrame = 0;
      return;
    }
    if (lastFrame) elapsed = (elapsed + Math.min(now - lastFrame, 90)) % duration;
    lastFrame = now;
    render();
    frameId = requestAnimationFrame(animate);
  }

  function startClock() {
    if (!frameId && motionEnabled && !document.hidden && visible.size) {
      lastFrame = 0;
      frameId = requestAnimationFrame(animate);
    }
  }

  function stopClock() {
    if (frameId) cancelAnimationFrame(frameId);
    frameId = 0;
    lastFrame = 0;
  }

  function updateMotion() {
    motionEnabled = !manuallyPaused && !reducedMotion.matches;
    body.classList.toggle('motion-paused', !motionEnabled);
    for (const control of controls) {
      control.setAttribute('aria-pressed', String(!motionEnabled));
      control.innerHTML = motionEnabled ? '<span aria-hidden="true">Ⅱ</span> Pause motion' : '<span aria-hidden="true">▶</span> Resume motion';
      if (reducedMotion.matches) {
        control.disabled = true;
        control.textContent = 'Reduced motion';
        control.title = 'Your device requests reduced motion';
      } else {
        control.disabled = false;
        control.removeAttribute('title');
      }
    }
    if (motionEnabled) startClock();
    else stopClock();
    render();
  }

  for (const control of controls) {
    control.addEventListener('click', () => {
      manuallyPaused = !manuallyPaused;
      updateMotion();
    });
  }
  reducedMotion.addEventListener('change', updateMotion);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopClock();
    else startClock();
  });

  for (const [index, button] of stageButtons.entries()) {
    button.addEventListener('click', () => {
      elapsed = motionEnabled ? stages[index].start + 30 : stages[index].end - 1;
      lastFrame = 0;
      render();
      startClock();
    });
  }
  document.querySelector('#demo-replay').addEventListener('click', () => {
    elapsed = reducedMotion.matches ? stages[0].end - 1 : 0;
    manuallyPaused = false;
    updateMotion();
  });

  // The cloned technology row is excluded from the accessibility tree.
  const stackTrack = document.querySelector('.stack-track');
  const duplicate = stackTrack.querySelector('.stack-items').cloneNode(true);
  duplicate.setAttribute('aria-hidden', 'true');
  stackTrack.append(duplicate);

  const reveals = [...document.querySelectorAll('[data-reveal]')];
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      }
    }, { rootMargin: '0px 0px -40px 0px', threshold: 0.08 });
    for (const element of reveals) revealObserver.observe(element);
    const viewportObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      if (visible.size) startClock();
      else stopClock();
    }, { threshold: 0.04 });
    viewportObserver.observe(preview);
    viewportObserver.observe(demo);
  } else {
    for (const element of reveals) element.classList.add('is-visible');
    visible = new Set([preview, demo]);
  }

  // Gentle perspective on the product panel and directional highlights on cards.
  preview.addEventListener('pointermove', event => {
    if (!motionEnabled || !finePointer.matches || innerWidth < 900) return;
    const rect = preview.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    preview.style.setProperty('--tilt-x', `${-y * 5}deg`);
    preview.style.setProperty('--tilt-y', `${x * 5}deg`);
  });
  preview.addEventListener('pointerleave', () => {
    preview.style.setProperty('--tilt-x', '0deg');
    preview.style.setProperty('--tilt-y', '0deg');
  });
  for (const card of document.querySelectorAll('.feature')) {
    card.addEventListener('pointermove', event => {
      if (!motionEnabled || !finePointer.matches) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      card.style.setProperty('--my', `${event.clientY - rect.top}px`);
    });
  }

  let scrollFrame = 0;
  function updateScroll() {
    scrollFrame = 0;
    const max = document.documentElement.scrollHeight - innerHeight;
    body.style.setProperty('--scroll-progress', max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0);
  }
  window.addEventListener('scroll', () => {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(updateScroll);
  }, { passive: true });
  window.addEventListener('resize', updateScroll);
  updateScroll();
  body.classList.add('motion-ready');
  updateMotion();
})();
