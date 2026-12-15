// Public design references. These do not grant or execute a power in a playtest.
type CharacterPreview = { name: string; job: string; ability: string; description: string; timing: string };
export const characterPreviews: Readonly<Record<string, CharacterPreview | undefined>> = {
  "moss": {
    "name": "Moss",
    "job": "Millkeeper",
    "ability": "Flour Dust",
    "description": "Evidence played against you adds only 1 accusation, not 3.",
    "timing": "Passive"
  },
  "fern": {
    "name": "Fern",
    "job": "Apothecary",
    "ability": "Read the Clue",
    "description": "You may play an Alibi as a Witness worth 7 accusations instead.",
    "timing": "Choose on play"
  },
  "rowan": {
    "name": "Rowan",
    "job": "Courier",
    "ability": "Collect the Parcels",
    "description": "When another player is eliminated, take their hand and face-up Blue cards. Never take their Tryals.",
    "timing": "On elimination"
  },
  "bramble": {
    "name": "Bramble",
    "job": "Archivist",
    "ability": "Back to the Archive",
    "description": "Twice per game, take up to 2 non-Black cards from the discard instead of taking your turn.",
    "timing": "Twice per game"
  },
  "hazel": {
    "name": "Hazel",
    "job": "Seamstress",
    "ability": "Borrow a Stitch",
    "description": "Copy the nearest living player to your right. Change abilities when that neighbor changes.",
    "timing": "Passive"
  },
  "alder": {
    "name": "Alder",
    "job": "Bridgekeeper",
    "ability": "Built to Hold",
    "description": "It takes 8 accusations, not 7, to reveal one of your Tryals by accusation.",
    "timing": "Passive"
  },
  "juniper": {
    "name": "Juniper",
    "job": "Storyteller",
    "ability": "Change the Story",
    "description": "Once per game, before you draw, privately reorder the deck within a time limit.",
    "timing": "Once per game"
  },
  "clover": {
    "name": "Clover",
    "job": "Innkeeper",
    "ability": "House Rules",
    "description": "Robbery and Arson played against you are discarded without affecting you.",
    "timing": "Passive"
  },
  "pip": {
    "name": "Pip",
    "job": "Bellrunner",
    "ability": "Ring Twice",
    "description": "If your Accusation card forces a Tryal reveal, you may draw 2 before the reveal and use them this turn.",
    "timing": "On final Accusation"
  },
  "sorrel": {
    "name": "Sorrel",
    "job": "Cobbler",
    "ability": "Slip Away",
    "description": "After forcing a Tryal reveal through accusations, you may clear all accusations against you.",
    "timing": "On reveal"
  },
  "sage": {
    "name": "Sage",
    "job": "Midwife",
    "ability": "Aftercare",
    "description": "When another player’s Tryal is revealed, you may draw 1. Skip draws from elimination or confession reveals.",
    "timing": "On reveal"
  },
  "reed": {
    "name": "Reed",
    "job": "Lanternwright",
    "ability": "Quiet Lantern",
    "description": "Once per game, gain confession protection at Night without revealing your own Tryal.",
    "timing": "Once per game"
  },
  "thistle": {
    "name": "Thistle",
    "job": "Orchard keeper",
    "ability": "One More Basket",
    "description": "If both cards in your normal draw are Accusation cards, show them and draw a third.",
    "timing": "On draw"
  },
  "willow": {
    "name": "Willow",
    "job": "Ferryman",
    "ability": "Safe Crossing",
    "description": "The Black Cat cannot force you to reveal a Tryal. Matchmaker cannot eliminate you through a linked player.",
    "timing": "Passive"
  },
  "ash": {
    "name": "Ash",
    "job": "Magistrate",
    "ability": "Call the Hearing",
    "description": "You may reveal a Tryal early when your play brings the target to 6 or 7 and a normal reveal did not trigger.",
    "timing": "On accusation"
  }
};
