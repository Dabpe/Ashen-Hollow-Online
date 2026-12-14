# Technical Architecture — Proposed

## Frontend
React + TypeScript for lobby, authentication, HUD and accessibility. Phaser renders the game table, cards, and effects. React/Phaser exchange UI events through a bridge. The graphical layer never decides legality or outcomes.

## Transport
One WebSocket connection per player session to FastAPI. Messages carry `room_id`, `action_id`, action `type`, and payload. Responses have monotonically increasing `event_sequence` IDs. Reject duplicate action IDs and validate turn/state on the server.

## Backend
Pure Python rule handlers change a server-owned game state. A projection function builds **separate** public and per-player private views; never serialize the full server state to a player.

## Data
`game_data/*.json` provides versioned static definitions. Start with one in-memory room worker and no persistent games. Introduce PostgreSQL for accounts and save/recovery after core engine correctness.

## Testing
Unit tests for game transitions; property tests for card conservation and secret visibility; integration tests for two clients in the same room; browser end-to-end tests for reconnection and card animation triggers.

## Example command
```json
{"type":"PLAY_CARD","room_id":"ABCD12","action_id":"unique-id","payload":{"card_id":"instance-12","target_player_id":"p2"}}
```

## Example event
```json
{"event_sequence":42,"type":"CARD_PLAYED","actor_id":"p1","card_type":"accusation","target_player_id":"p2"}
```

**Security:** `action_id` is for deduplication, not authorization. Server authenticates the player session and checks ownership of card instances.

## Opening playtest boundary
The four-seat opening is a separate mode from the deterministic Day-to-Night training fixture. The server shuffles the small supported Playing deck and the four-seat Tryal distribution. When the Witch locks a Dawn choice, only that seat receives an updated private view. The public sequence and deadline are unchanged; the common timer reveals the Black Cat and starts the first clockwise lap. The server rejects commands from non-active players, skips eliminated seats, and stops the opening after one lap. The client draws the same table with responsive HTML, CSS and vector artwork; it does not decide outcomes.

## Small-deck match and Night
The match uses the same room and viewer-specific snapshots as the opening. Normal turn commands consume one server-owned deck. Night interrupts a draw and stores the active seat and unused draw count. The server schedules fixed Witch, Guard, and confession windows. During the private Witch-to-Guard handoff it publishes only to seats whose private controls change. The public revision and countdown do not change, and other viewers are not sent the secret choice or completion status. A per-seat view revision protects against out-of-order private updates across HTTP and WebSocket.
Confession choices remain private until the public resolution. Apply eligible confessions in seat order, check for a win before a subsequent event, and then resolve the Night attack. If there is no winner, the host can continue into the next Day. Refill available discards and finish an unspent draw if the original drawing seat survives; then skip eliminated seats when advancing. The final screen publishes the winning reason and final teams, never opponents’ private hands.


## Conspiracy
The match shuffles one Conspiracy card into the remaining deck after the initial deal. A shared draw continuation stores the seat and unspent draw count for either special card, so a Conspiracy may precede Night or be drawn after a Night refill. The public Black Cat reveal either ends the match or opens a fixed-length private exchange. Each eligible viewer gets only their next living clockwise seat and its face-down slot indices. The server validates the seat, slot, revision, and deadline. Lock-ins publish only to the selecting seat and cannot shorten the window. On resolution the engine reads all chosen faces from the original positions before updating any row. Hidden slots are replaced in place, and the public log describes the exchange without showing card faces or selections. A private receipt shows the face received. At Night, the first side-wide Witch target is shared privately with eligible living Witches; Town does not receive that update.


## Table cards and move previews
Match-only board state tracks face-up Red and Blue card instances separately from each private hand. The Black Cat has one stable instance ID across Dawn, a seat, discard, and a player’s hand. Day commands identify the hand card, target seat, and, when applicable, the source seat for Scapegoat or the exact public Blue instance selected for Curse. The server validates the whole command before applying it. Per-hand legal target IDs are visible only to the active player; a public board update is sent only after confirmation. Scapegoat moves the whole public pile and checks the destination’s Tryal threshold. The client can preview edits without writing to shared state. Night consults the current Asylum holder only when resolving an attack; this does not expose targeting ahead of the bell.
