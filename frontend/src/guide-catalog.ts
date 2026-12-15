// Illustrated entries and order adapted from docs/design-preview/index.html.
// Live effect text follows the rules server; future content is explicitly labeled.
export type GuideFamily = "red" | "green" | "blue" | "event" | "tryal" | "character";
export type GuideEntry = {id:string; name:string; family:GuideFamily; effect:string;
  timing?:string; preview?:boolean; matchOnly?:boolean};
export const guideEntries: readonly GuideEntry[] = [
  {"id": "accusation", "name": "Accusation", "family": "red", "effect": "Add 1 accusation to another player.", "timing": "Stays until cleared"},
  {"id": "evidence", "name": "Evidence", "family": "red", "effect": "Add 3 accusations to another player.", "timing": "Stays until cleared"},
  {"id": "witness", "name": "Witness", "family": "red", "effect": "Add 7 accusations to another player. Their reveal threshold still applies.", "timing": "Stays until cleared"},
  {"id": "alibi", "name": "Alibi", "family": "green", "effect": "Remove up to 3 accusation points from another player."},
  {"id": "robbery", "name": "Robbery", "family": "green", "effect": "Move hand cards from one other player to a different player. You cannot give them to yourself.", "preview": true},
  {"id": "arson", "name": "Arson", "family": "green", "effect": "Make another player discard their hand.", "preview": true},
  {"id": "stocks", "name": "Stocks", "family": "green", "effect": "Each copy skips one of the holder’s turns, then is discarded. Two copies skip two turns.", "timing": "Stays until it triggers"},
  {"id": "scapegoat", "name": "Scapegoat", "family": "green", "effect": "Move the face-up table cards from one other seat to another. Do not move hands or Tryals."},
  {"id": "curse", "name": "Curse", "family": "green", "effect": "Discard one face-up Blue card from another player, including the Black Cat if present."},
  {"id": "asylum", "name": "Asylum", "family": "blue", "effect": "The holder is protected from the direct Night attack while this card is in play.", "timing": "Stays face-up"},
  {"id": "piety", "name": "Piety", "family": "blue", "effect": "Blocks directly played Red cards. Moving cards with Scapegoat can bypass it.", "timing": "Stays face-up"},
  {"id": "matchmaker", "name": "Matchmaker", "family": "blue", "effect": "Links two other players. If one is eliminated by a direct Night attack, their partner is eliminated too. A Tryal elimination does not trigger the link.", "timing": "Stays face-up"},
  {"id": "black_cat", "name": "Black Cat", "family": "blue", "effect": "Its first holder starts. During Conspiracy, the Cat can force its holder to reveal a Tryal.", "timing": "Starts at Dawn"},
  {"id": "conspiracy", "name": "Conspiracy", "family": "event", "effect": "If the Black Cat is in play, reveal one of its holder’s Tryals. Then each living player takes one hidden Tryal from the next living seat to their left.", "timing": "Pause the turn"},
  {"id": "night", "name": "Night", "family": "event", "effect": "Play pauses. Witches choose a target, the Guard chooses whom to protect, then players make their private Confession choices before the public result.", "timing": "Pause the turn"},
  {"id": "town", "name": "Not a Witch", "family": "tryal", "effect": "This card does not grant a power or clear any Witch allegiance you already gained.", "timing": "Private until revealed"},
  {"id": "witch", "name": "Witch", "family": "tryal", "effect": "You join the Witch side when you receive this, even if it later moves. A revealed Witch Tryal eliminates its holder.", "timing": "Private until revealed"},
  {"id": "guard", "name": "Guard (Constable)", "family": "tryal", "effect": "While you hold this face-down, you may protect another player during Night. Revealing it ends its power.", "timing": "Private until revealed"},
  {"id": "moss", "name": "Moss", "family": "character", "effect": "Flour Dust. Evidence played against you adds only 1 accusation, not 3.", "timing": "Passive", "preview": true},
  {"id": "fern", "name": "Fern", "family": "character", "effect": "Read the Clue. You may play an Alibi as a Witness worth 7 accusations instead.", "timing": "Choose on play", "preview": true},
  {"id": "rowan", "name": "Rowan", "family": "character", "effect": "Collect the Parcels. When another player is eliminated, take their hand and face-up Blue cards. Never take their Tryals.", "timing": "On elimination", "preview": true},
  {"id": "bramble", "name": "Bramble", "family": "character", "effect": "Back to the Archive. Twice per game, take up to 2 non-Black cards from the discard instead of taking your turn.", "timing": "Twice per game", "preview": true},
  {"id": "hazel", "name": "Hazel", "family": "character", "effect": "Borrow a Stitch. Copy the nearest living player to your right. Change abilities when that neighbor changes.", "timing": "Passive", "preview": true},
  {"id": "alder", "name": "Alder", "family": "character", "effect": "Built to Hold. It takes 8 accusations, not 7, to reveal one of your Tryals by accusation.", "timing": "Passive", "preview": true},
  {"id": "juniper", "name": "Juniper", "family": "character", "effect": "Change the Story. Once per game, before you draw, privately reorder the deck within a time limit.", "timing": "Once per game", "preview": true},
  {"id": "clover", "name": "Clover", "family": "character", "effect": "House Rules. Robbery and Arson played against you are discarded without affecting you.", "timing": "Passive", "preview": true},
  {"id": "pip", "name": "Pip", "family": "character", "effect": "Ring Twice. If your Accusation card forces a Tryal reveal, you may draw 2 before the reveal and use them this turn.", "timing": "On final Accusation", "preview": true},
  {"id": "sorrel", "name": "Sorrel", "family": "character", "effect": "Slip Away. After forcing a Tryal reveal through accusations, you may clear all accusations against you.", "timing": "On reveal", "preview": true},
  {"id": "sage", "name": "Sage", "family": "character", "effect": "Aftercare. When another player’s Tryal is revealed, you may draw 1. Skip draws from elimination or confession reveals.", "timing": "On reveal", "preview": true},
  {"id": "reed", "name": "Reed", "family": "character", "effect": "Quiet Lantern. Once per game, gain confession protection at Night without revealing your own Tryal.", "timing": "Once per game", "matchOnly": true},
  {"id": "thistle", "name": "Thistle", "family": "character", "effect": "One More Basket. If both cards in your normal draw are Accusation cards, show them and draw a third.", "timing": "On draw", "preview": true},
  {"id": "willow", "name": "Willow", "family": "character", "effect": "Safe Crossing. The Black Cat cannot force you to reveal a Tryal. Matchmaker cannot eliminate you through a linked player.", "timing": "Passive", "preview": true},
  {"id": "ash", "name": "Ash", "family": "character", "effect": "Call the Hearing. You may reveal a Tryal early when your play brings the target to 6 or 7 and a normal reveal did not trigger.", "timing": "On accusation", "preview": true},
];
export function guideEntry(id: string) { return guideEntries.find(entry => entry.id === id); }
