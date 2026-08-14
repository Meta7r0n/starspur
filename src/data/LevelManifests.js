// Data-driven level metadata: objectives, relic info, and music palette per
// level. World geometry/enemy placement is still hand-built (DustwakeBasin.js
// etc.) the same way TestRange/Hub are, but everything that drives save
// state, HUD text, and door-requirement math lives here instead of being
// scattered through level code - see README "Next task" for why this is a
// deliberate middle ground rather than a fully generic LevelManager.
export const LEVELS = {
  'dustwake-basin': {
    id: 'dustwake-basin',
    name: 'Dustwake Basin',
    region: 0,
    objectives: [
      {
        id: 'obj-turbine-climb',
        badgeId: 'dustwake-badge-explore',
        type: 'exploration',
        name: 'Climb the Wind Turbine',
        description: 'Reach the platform atop the tall turbine.',
      },
      {
        id: 'obj-clear-ranch',
        badgeId: 'dustwake-badge-combat',
        type: 'combat',
        name: 'Clear the Robot-Occupied Ranch',
        description: 'Defeat every robot penned in the ranch.',
      },
      {
        id: 'obj-vault-puzzle',
        badgeId: 'dustwake-badge-puzzle',
        type: 'puzzle',
        name: 'Crack the Vault',
        description: 'Bank a ricochet shot off the canyon wall to trip the hidden switch.',
      },
    ],
    relic: {
      id: 'dustwake-relic',
      name: 'Sunfall Spur',
      description: 'A shard of fused canyon glass, warm to the touch.',
    },
    music: { rootFreq: 98, scale: 'minor', padVolume: 0.045, pluckVolume: 0.08 },
  },
};

export function getLevelManifest(id) {
  return LEVELS[id] || null;
}
