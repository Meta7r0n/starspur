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
    name: 'Last Chance Station',
    doors: [
      // `destination: null` means the door's requirement/unlock logic is
      // fully wired but there is no campaign level behind it yet - see
      // README "Not yet implemented". Door One points at the movement/
      // combat/enemy test range as an honest stand-in until Dustwake Basin
      // (Milestone 7) exists.
      { id: 'door1', name: 'Door One', badges: 3, relics: 1, destination: 'test-range' },
      { id: 'door2', name: 'Door Two', badges: 10, relics: 3, destination: null },
      { id: 'door3', name: 'Door Three', badges: 19, relics: 6, destination: null },
    ],
    finaleBadges: 27,
    npcs: [
      {
        id: 'saloon-keeper',
        name: 'Marisol',
        lines: [
          "Last Chance Station, such as it is. Mind the loose boards.",
          "Every drifter passing through says they'll be the one to stop Praxis. We'll see.",
          "You hear machinery under the floor some nights. Try not to think about it.",
        ],
      },
      {
        id: 'mechanic',
        name: 'Gault',
        lines: [
          "Those boots of yours are magnetized right, not welded. Don't let 'em short out.",
          "I've patched three drifters' gear this week. You'll be my fourth, probably.",
          "Bring me scrap and I'll have more for you to do. Someday. When there's more to do.",
        ],
      },
    ],
  },
};
