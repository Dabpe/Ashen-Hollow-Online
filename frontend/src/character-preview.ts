// Public design references. These do not grant or execute a power in a playtest.
type CharacterPreview = {name: string; job: string; ability: string; description: string; timing: string};
export const characterPreviews: Readonly<Record<string, CharacterPreview | undefined>> = {
  "hedgehog": {
    "name": "Moss",
    "job": "Millkeeper",
    "ability": "Flour Dust",
    "description": "Evidence played against you adds only 1 accusation, not 3.",
    "timing": "Passive"
  },
  "hare": {
    "name": "Fern",
    "job": "Apothecary",
    "ability": "Read the Clue",
    "description": "You may play an Alibi as a Witness worth 7 accusations instead.",
    "timing": "Choose on play"
  },
  "fox": {
    "name": "Rowan",
    "job": "Courier",
    "ability": "Collect the Parcels",
    "description": "When another player is eliminated, take their hand and face-up Blue cards. Never take their Tryals.",
    "timing": "On elimination"
  },
  "owl": {
    "name": "Bramble",
    "job": "Archivist",
    "ability": "Back to the Archive",
    "description": "Twice per game, take up to 2 non-Black cards from the discard instead of taking your turn.",
    "timing": "Twice per game"
  },
  "squirrel": {
    "name": "Hazel",
    "job": "Seamstress",
    "ability": "Borrow a Stitch",
    "description": "Copy the nearest living player to your right. Change abilities when that neighbor changes.",
    "timing": "Passive"
  },
  "badger": {
    "name": "Alder",
    "job": "Bridgekeeper",
    "ability": "Built to Hold",
    "description": "It takes 8 accusations, not 7, to reveal one of your Tryals by accusation.",
    "timing": "Passive"
  },
  "frog": {
    "name": "Reed",
    "job": "Lanternwright",
    "ability": "Quiet Lantern",
    "description": "Once per game, gain confession protection at Night without revealing your own Tryal.",
    "timing": "Once per game"
  }
};
