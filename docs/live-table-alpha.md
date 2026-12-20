# 4–12-player shared table alpha

Start at the lobby, select a size from 4 to 12, host a table, and open the
invitation in a separate browser session for each player. Starting a real
match requires all reserved seats. The four-seat scripted training round is
still available. The opening is a separate shorter mode.

- Each player gets two different random character cards in private. The
  15-character cast is dealt in one round for 4–7 players or in rounds with
  randomized seat priority for 8–12. No two players can choose the same
  character at the same time, and locked characters are never offered again.
  Only unpicked cards return to the pool. Each round has a 45-second limit;
  the server picks from the player's own pair if they time out. Portraits
  become public after everyone picks. Roles are assigned separately and shown
  only to their owners. First Dawn starts when all are ready or after 25
  seconds, then has its own full 40-second clock.
- At First Dawn only Witches see the Black Cat placement card. Drag it
  onto a portrait (or tap a portrait / use the seat list) to preview.
  Locking keeps the choice private. The Witch who locks can press **End
  turn** to reveal the Cat and start the holder’s first turn immediately.
  The Dawn timer still reveals the Cat if that button is not used.
- The authoritative server deals the Tryal distribution for the configured
  room size. At 6–12 players the two starting Witch Tryals are dealt to
  different seats. The Witches share only their side’s lock-in privately.
- The live table uses the approved portrait artwork, day/night clearing,
  mirrored accusation/skill badges, fanned hand and public card guide.
  Public cards have inspectable badges; hidden hands and choices remain
  private. Staged card plays affect the table only after confirmation.
- Play a card and your turn stays active. Use **End turn** when you’re
  finished, or play another card. **Draw 2 and end** passes automatically
  after any required Night or Conspiracy sequence.
- Matchmaker guides you through two other living seats. The first drop
  highlights the available partners; tap one or drag again, then **Confirm link**.
  Both picks stay private until confirmed. A successful direct Night
  elimination also eliminates the linked partner. No second elimination if
  the original target survives or if a Tryal knocked them out. Curse removes
  the link from either portrait and discards one card.
- Reed’s Quiet Lantern is live in a small-deck match when a player
  picks the **Reed** character, regardless of display name. It can be committed once during Confession,
  protects against the direct Night attack without revealing a Tryal, and
  shows the remaining public count after resolution. Other ability badges
  open design descriptions only. This is not yet the complete planned deck
  or all 15 live character powers.
- The Windows kit is for same trusted Wi-Fi only. This update does not
  deploy the game or prove physical phones across networks.

The real table is still a playtest. Keep the [offline preview](design-preview/README.md)
for the full visual reference. It can illustrate mechanics that have not yet
been connected to the rules server.

Run `python -m unittest discover -s backend/tests` and
`npm --prefix frontend run test:e2e` after building the frontend.
