# Ashen Hollow Online

A browser-based multiplayer social deduction card game project focused on allowing friends to play remotely.

## Stack
- React + TypeScript + Vite (responsive web client). Phaser is deferred until the table flow is tested.
- Python + FastAPI + WebSockets (authoritative rules server)
- PostgreSQL later, for persistence

## Status
**4–12-player playtest.** Choose a room size before hosting. A full room can play from First Dawn through table cards, Conspiracy, and repeated Day/Night cycles to a winner. The shorter opening and four-seat scripted training modes remain available. See the [shared table alpha notes](docs/live-table-alpha.md) for the live features and remaining gaps.

See the [launch readiness checklist](docs/launch-readiness.md) and the [offline design preview](docs/design-preview/README.md).

## Run a Wi-Fi playtest (Windows, macOS or Linux)
Only the host installs anything. You need Python 3.12 and Node.js 22 or newer on that computer. From the repository root:

```text
python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
python scripts/playtest.py
```

Open the **This computer** address printed by the launcher and choose **Host a table**. On the other devices, open the **Other devices on your Wi-Fi** address and enter the room code, or use **Copy invite link** in the lobby. If the browser cannot copy from plain HTTP, select the displayed link or send the Wi-Fi address and code separately. Open each seat in its own tab or browser. Keep the host computer awake. Match mode needs the selected room size, but a phone and a computer can test joining the same lobby first.

If Windows asks, permit Python on your **private** network only. Avoid guest Wi-Fi that isolates devices. If the launcher picked a VPN address, find your Wi-Fi adapter’s IPv4 address with `ipconfig` and pass it as `python scripts/playtest.py --wifi-address <IPv4>`. Do not forward port 8000 or expose LAN mode directly online.

## Run a private online playtest
The Docker image serves the same client and the FastAPI/WebSocket server. It defaults to invite-required **friends mode**. See the [online hosting and test checklist](docs/playtest.md) for HTTPS, invite setup, and the first friends match. This repository does not automatically deploy or share an online room.

### 4–12-player small-deck match
1. Host and fill the reserved seats, then choose the **small-deck match** and **Start character selection**. Lock one of your two randomly offered characters, then read and acknowledge your randomly dealt private role. At First Dawn, the Witch places the Black Cat privately; the revealed holder starts.
2. On your turn, draw twice or play at least one card. The prototype deck also contains Piety, Asylum, Curse, and Scapegoat. Night is at the bottom; each Black card counts as one of the two draws.
3. **Table cards:** Piety blocks direct Red cards, and Asylum stops Night attacks. Play Curse to choose one Blue card from another player and discard it. Use Scapegoat to move all face-up Playing cards from one other player to another. It can move the Black Cat and can transfer existing accusations past Piety. Choose and preview each move before confirming. The public table shows what is currently in effect.
4. **Conspiracy:** If the Black Cat is in play, the drawer chooses one of its holder’s face-down Tryals to reveal. Then each living player picks one face-down Tryal from the next living seat on their left. The server resolves the exchange together at the bell. Check **Only you** for the card you received. If you receive a Witch Tryal, you stay a Witch even if it moves again. Guard power follows the still-hidden Constable Tryal. If someone misses a Conspiracy choice, the server picks a legal card for them.
5. **Night:** In separate timed windows, the Witch side chooses a target and the current Guard may protect another living player. Other seats see only the shared Night countdown. All living seats then get a private **Confess or stay silent** choice before the public result.
6. After the Night result, the host chooses **Continue**. The server finishes any remaining draw for the interrupted player if they survived and cards are available, then proceeds to the next living seat clockwise. Conspiracy also returns to the interrupted draw without advancing the day.
7. The Town wins when the last Witch Tryal is revealed. The Witches win when only Witch-aligned players remain. Review the public reason and final allegiances without revealing unplayed hands.

This is a limited ruleset. At four seats it starts with one Witch Tryal and one Constable Tryal. It does not yet support all character abilities, the full printed deck, or same-room rematches. The limited deck adds one copy of each new tactical card; these are prototype counts. Alibi removes oldest accusation points first in this playtest. The server has no persistent rooms or automatic daytime timeout outside the timed special-card choices. If the Witch side or Guard misses a Night choice, that side makes no move. Refreshing the same tab can reclaim its existing seat while the server is running.

### Opening round
1. Host a table. Fill the reserved seats from separate tabs, browsers, or devices. Each tab has its own seat.
2. Select **Playtest mode → Opening round**, then choose **Start character selection**. Lock your character and continue from the private role reveal.
3. Check **Only you** for your hand and Tryals. The Witch privately places the Black Cat on a seat, including their own if desired. The shared clock completes before the table sees the result. If no choice is locked, the server makes a random placement.
4. The Cat holder acts first. Take turns clockwise: either **Draw 2 and end** or play at least one card and **End turn**. A threshold crossing prompts the current actor to choose an unrevealed Tryal.
5. The opening playtest stops after the first circuit of living seats. Refreshing the same tab restores that seat while the server is running.

The opening uses the standard distribution for the selected room size (five per player at four seats), an original woodland vector treatment, and a limited deck of Accusation, Evidence, Witness and Alibi. It does not begin Night, resolve Conspiracy, use full character abilities, declare victory, or offer a rematch.

### Scripted training round
Choose **Playtest mode → Scripted training round** to try it with fewer people and fill empty seats. Choose a demo Guard outcome, play Evidence on the seat with four accusations, reveal a Tryal and end the turn. This separate mode still advances through Night to Day 2 and demonstrates Guard protection or elimination.

## Verify

```bash
python -m pip install -r backend/requirements-dev.txt
python backend/tests/check_game_data.py
python -m unittest discover -s backend/tests -p "test_*.py" -v
npm --prefix frontend run build
cd frontend
npx playwright install chromium
npm run test:e2e
```

The browser suite verifies private character selection, a centered role reveal, a four-seat Dawn, a private Cat placement, clockwise turns, the private left-neighbor Conspiracy exchange, the Black Cat’s movement and removal, and the small-deck circuit through secret Night choices, confession, and Day 2 with both a save and an elimination. It also regression-tests the earlier training round. It uses independent desktop and Pixel-sized browser sessions and checks seat refresh and private views. One test-only starting deal drives a repeatable tactical-card scenario; the production entry point always shuffles. The suite also verifies Wi-Fi invite fallback, a private HTTPS room, reconnect on a phone-sized browser, and a four-seat match ending. A physical-device or cross-network test is still a separate check.

For development: run `python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000` and `npm --prefix frontend run dev` in another terminal. The production build serves the frontend from the same origin.

## Start here
- [Game Design Document](docs/game_design.md)
- [Working Gameplay Rules](docs/game_rules.md)
- [Technical Architecture](docs/architecture.md)
- [Character database](game_data/characters.json)
- [Preliminary Playing card database](game_data/playing_cards.json)
- [Tryal setup distribution](game_data/tryals.json)

## Verify reference data
From the project root:

```bash
python backend/tests/check_game_data.py
```

## Reference material and rights
Initial prototype uses Salem 1692 Standard / 2nd Edition rules as a research reference, along with a user-provided Town Hall ability image. This repository should use original or appropriately licensed artwork and game content for any public release. Do not commit copyrighted publisher rulebook PDFs/card assets without permission.
