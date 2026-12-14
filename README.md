# Ashen Hollow Online

A browser-based multiplayer social deduction card game project focused on allowing friends to play remotely.

## Stack
- React + TypeScript + Vite (responsive web client). Phaser is deferred until the table flow is tested.
- Python + FastAPI + WebSockets (authoritative rules server)
- PostgreSQL later, for persistence

## Status
**Opening Playtest v0.2.** Four humans can play First Dawn through one clockwise Day. The earlier scripted Day-to-Night training round is still available.

## Run the prototype

Prerequisites: Python 3.12 and Node.js 22 or newer (a supported Node release). From the repository root:

```bash
python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
```

Open **http://127.0.0.1:8000**. To play from a phone on the same network, open `http://<computer-LAN-IP>:8000` on the phone instead, and allow the local port through your firewall if prompted. This is a local preview; do not expose the development server directly to the Internet. A remote deployment should use HTTPS and WebSockets over TLS.

### Four-player opening
1. Host a table. Fill the other three seats from separate tabs, browsers, or devices. Each tab has its own seat.
2. Leave **Playtest mode → Four-player opening** selected, then choose **Start first Dawn**.
3. Check **Only you** for your hand and Tryals. The Witch privately places the Black Cat on a seat, including their own if desired. The shared clock completes before the table sees the result. If no choice is locked, the server makes a random placement.
4. The Cat holder acts first. Take turns clockwise: either **Draw 2 and end** or play at least one card and **End turn**. A threshold crossing prompts the current actor to choose an unrevealed Tryal.
5. The opening playtest stops after the first circuit of living seats. Refreshing the same tab restores that seat while the server is running.

The opening uses the standard four-player Tryal distribution (five per player), an original woodland vector treatment, and a limited deck of Accusation, Evidence, Witness and Alibi. It does not begin Night, resolve Conspiracy, use full character abilities, declare victory, or offer a rematch.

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

The browser suite verifies a four-seat Dawn, a private Cat placement, clockwise turns, and the separate training round with both Night outcomes. It uses independent desktop and Pixel-sized browser sessions and checks seat refresh and private views. Deployment, physical phones, and multi-worker persistence are not part of this check.

For development: run FastAPI on port 8000 and `npm --prefix frontend run dev` in another terminal. Expect unmerged changes on a review branch.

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
