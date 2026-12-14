# Ashen Hollow Online

A browser-based multiplayer social deduction card game project focused on allowing friends to play remotely.

## Stack
- React + TypeScript + Vite (responsive web client). Phaser is deferred until the table flow is tested.
- Python + FastAPI + WebSockets (authoritative rules server)
- PostgreSQL later, for persistence

## Status
**First Playable v0.1.** The branch includes one scripted four-seat Day-to-Night round, not a complete game.

## Run the prototype

Prerequisites: Python 3.12 and Node.js 22 or newer (a supported Node release). From the repository root:

```bash
python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
```

Open **http://127.0.0.1:8000**. To play from a phone on the same network, open `http://<computer-LAN-IP>:8000` on the phone instead, and allow the local port through your firewall if prompted. This is a local preview; do not expose the development server directly to the Internet. A remote deployment should use HTTPS and WebSockets over TLS.

1. Host a table. Join with the room code from a second browser session or phone, or play alone with demo seats.
2. Leave **Fill empty seats** on for fewer than four humans. Select a scripted Guard outcome and start.
3. On the host turn, select **Evidence**, choose the player starting with **4 accusations**, confirm, and reveal a Tryal. The public log updates without exposing the players' remaining cards. End your turn to enter Night. For a shorter run, **Draw 2 and end** enters Night without a Tryal.
4. If a human occupies a secret seat, they can lock a choice during Night. Otherwise the demo Witch and Guard provide choices. Run once per scripted outcome to compare a save against an elimination.
5. After the bell, the host continues to Day 2. The prototype stops there. Refreshing restores your seat **in the same browser tab** while the server is running.

This runs a deterministic teaching fixture on purpose: the host takes the only daytime turn, the trial slots are reduced, and the deck is not a full rules simulation. No database, account login, Dawn, Black Cat, Conspiracy, confession, full character abilities, full victory rules, or rematch yet. The host can preview both scripted Night branches by creating another room.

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

The browser tests use separate desktop and Pixel-sized sessions, then test a shared move, distinct private views, seat refresh, and both Night outcomes. Deployment, physical phones, and multi-worker persistence are not part of this check.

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
