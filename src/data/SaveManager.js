import { GameConfig } from './GameConfig.js';

function defaultSave() {
  return {
    version: GameConfig.saveVersion,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    badges: {},        // { levelId: [badgeId, ...] }
    relics: {},         // { levelId: [relicId, ...] }
    doorsUnlocked: [],
    objectives: {},      // { levelId: { objectiveId: true } }
    scrap: 0,
    lastHubCheckpoint: null,
    lastLevel: null,
    bestTimes: {},
    storyFlags: {},
    settings: {
      musicVolume: 0.6,
      sfxVolume: 0.8,
      sensitivity: 1.0,
      invertY: false,
      quality: 'auto',
    },
  };
}

// Simple migration chain: each entry upgrades from its key version to key+1.
const migrations = {
  1: (s) => ({ ...s, relics: s.relics || {}, version: 2 }),
  2: (s) => ({ ...s, storyFlags: s.storyFlags || {}, version: 3 }),
};

export class SaveManager {
  constructor() {
    this.debugSessionOnly = false;
    this.data = this._load();
  }

  _load() {
    let raw;
    try {
      raw = localStorage.getItem(GameConfig.saveKey);
    } catch (err) {
      console.warn('[Save] localStorage unavailable, using in-memory save.', err);
      return defaultSave();
    }
    if (!raw) return defaultSave();
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      console.warn('[Save] Corrupted save JSON, backing up and starting fresh.', err);
      try { localStorage.setItem(GameConfig.saveKey + '.corrupt.' + Date.now(), raw); } catch { /* ignore */ }
      return defaultSave();
    }
    if (typeof parsed !== 'object' || parsed === null || typeof parsed.version !== 'number') {
      console.warn('[Save] Save data missing version, resetting.');
      return defaultSave();
    }
    let cur = parsed;
    let guard = 0;
    while (cur.version < GameConfig.saveVersion && guard < 20) {
      const step = migrations[cur.version];
      if (!step) { console.warn('[Save] No migration for version', cur.version, '- resetting.'); return defaultSave(); }
      try {
        cur = step(cur);
      } catch (err) {
        console.warn('[Save] Migration failed, resetting.', err);
        return defaultSave();
      }
      guard++;
    }
    // Merge onto defaults so any newly-added fields exist.
    return { ...defaultSave(), ...cur, settings: { ...defaultSave().settings, ...(cur.settings || {}) } };
  }

  persist() {
    if (this.debugSessionOnly) {
      console.log('[DEBUG] Save persist skipped (debug-session mutation active).');
      return;
    }
    this.data.updatedAt = Date.now();
    try {
      localStorage.setItem(GameConfig.saveKey, JSON.stringify(this.data));
    } catch (err) {
      console.warn('[Save] Failed to persist save.', err);
    }
  }

  reset() {
    this.data = defaultSave();
    try { localStorage.removeItem(GameConfig.saveKey); } catch { /* ignore */ }
  }

  grantBadge(levelId, badgeId) {
    const arr = this.data.badges[levelId] || (this.data.badges[levelId] = []);
    if (!arr.includes(badgeId)) arr.push(badgeId);
    this.persist();
  }

  grantRelic(levelId, relicId) {
    const arr = this.data.relics[levelId] || (this.data.relics[levelId] = []);
    if (!arr.includes(relicId)) arr.push(relicId);
    this.persist();
  }

  setObjective(levelId, objectiveId, done = true) {
    const obj = this.data.objectives[levelId] || (this.data.objectives[levelId] = {});
    obj[objectiveId] = done;
    this.persist();
  }

  unlockDoor(doorId) {
    if (!this.data.doorsUnlocked.includes(doorId)) this.data.doorsUnlocked.push(doorId);
    this.persist();
  }

  totalBadges() {
    return Object.values(this.data.badges).reduce((a, arr) => a + arr.length, 0);
  }
  totalRelics() {
    return Object.values(this.data.relics).reduce((a, arr) => a + arr.length, 0);
  }
}
