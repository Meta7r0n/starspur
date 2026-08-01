// Thin wrapper around the static DOM defined in index.html. Keeps all
// querySelector calls and class toggling in one place.
export class UIManager {
  constructor() {
    this.el = {
      loading: document.getElementById('loading-screen'),
      loadingBar: document.getElementById('loading-bar-fill'),
      loadingStatus: document.getElementById('loading-status'),
      start: document.getElementById('start-overlay'),
      startButton: document.getElementById('start-button'),
      hud: document.getElementById('hud'),
      badgeCount: document.getElementById('hud-badge-count'),
      relicCount: document.getElementById('hud-relic-count'),
      scrapCount: document.getElementById('hud-scrap-count'),
      levelName: document.getElementById('hud-level-name'),
      objective: document.getElementById('hud-objective'),
      healthFill: document.getElementById('hud-health-fill'),
      energyFill: document.getElementById('hud-energy-fill'),
      message: document.getElementById('hud-message'),
      prompt: document.getElementById('hud-prompt'),
      debugOverlay: document.getElementById('debug-overlay'),
      pauseMenu: document.getElementById('pause-menu'),
      mobileControls: document.getElementById('mobile-controls'),
    };
    this._messageTimer = null;
  }

  setLoadingProgress(t, status) {
    this.el.loadingBar.style.width = `${Math.round(t * 100)}%`;
    if (status) this.el.loadingStatus.textContent = status;
  }

  hideLoadingShowStart(onStart) {
    this.el.loading.classList.add('hidden');
    this.el.start.classList.remove('hidden');
    const handler = () => {
      this.el.start.classList.add('hidden');
      this.el.hud.classList.remove('hidden');
      onStart();
    };
    this.el.startButton.addEventListener('click', handler, { once: true });
  }

  updateCollectibles({ badges, relics, scrap }) {
    if (badges != null) this.el.badgeCount.textContent = badges;
    if (relics != null) this.el.relicCount.textContent = relics;
    if (scrap != null) this.el.scrapCount.textContent = scrap;
  }

  updateLevelInfo(name, objectiveText) {
    this.el.levelName.textContent = name || '';
    this.el.objective.textContent = objectiveText || '';
  }

  updateBars(healthPct, energyPct) {
    this.el.healthFill.style.width = `${Math.max(0, Math.min(100, healthPct))}%`;
    this.el.energyFill.style.width = `${Math.max(0, Math.min(100, energyPct))}%`;
  }

  showMessage(text, duration = 2.2) {
    this.el.message.textContent = text;
    this.el.message.classList.remove('hidden');
    clearTimeout(this._messageTimer);
    this._messageTimer = setTimeout(() => this.el.message.classList.add('hidden'), duration * 1000);
  }

  showPrompt(text) {
    this.el.prompt.textContent = text;
    this.el.prompt.classList.remove('hidden');
  }
  hidePrompt() { this.el.prompt.classList.add('hidden'); }

  setPaused(paused) { this.el.pauseMenu.classList.toggle('hidden', !paused); }

  enableTouchControls() { this.el.mobileControls.classList.add('touch-enabled'); this.el.mobileControls.classList.remove('hidden'); }
}
