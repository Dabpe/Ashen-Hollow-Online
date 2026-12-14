# Automatic Tryal setup

The server looks up the standard Tryal distribution by seated player count in
`game_data/tryals.json`. Players do not enter a Tryal count:

- 4–7 players: 5 Tryals per player.
- 8–9 players: 4 per player.
- 10–12 players: 3 per player.

The four-player opening and match use this dealer. The lobby displays the
server's count. The short scripted training round still has two Tryals per seat.
The setup/dealer is tested at each count, but the online playtest still has its
existing four-seat limit. This does not enable larger online rooms or change
the playing deck, turn rules, character powers, or visibility.

## Public character profile

Clicking a portrait opens a desktop side panel or a bottom sheet on phone.
The profile shows public table cards, counts of cards in hand, revealed Tryals,
and face-down placeholders. The portrait's character ability and trigger are
labeled as a design preview; displaying the text does not enable the ability.
