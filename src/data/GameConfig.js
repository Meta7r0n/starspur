// Central place for all story / naming data. Everything here is a placeholder
// working title and can be swapped out later without touching game logic.
export const GameConfig = {
  title: 'STARSPUR',
  subtitle: 'a space-western frontier adventure',
  saveVersion: 3,
  saveKey: 'starspur.save.v3',

  player: {
    name: 'the Drifter',
  },

  story: {
    programmer: 'Ada Quill',
    villain: 'Executive Marshal VEX-9',
    corporation: 'Praxis Frontier Automation',
    hub: 'Last Chance Station',
  },

  collectibles: {
    badgeName: 'Bounty Badge',
    badgeNamePlural: 'Bounty Badges',
    relicName: 'Starspur Relic',
    relicNamePlural: 'Starspur Relics',
    scrapName: 'Scrap',
    totalBadges: 30,
    totalRelics: 10,
  },

  hub: {
    doors: [
      { id: 'door1', name: 'Door One', badges: 3, relics: 1 },
      { id: 'door2', name: 'Door Two', badges: 10, relics: 3 },
      { id: 'door3', name: 'Door Three', badges: 19, relics: 6 },
    ],
    finaleBadges: 27,
  },
};
