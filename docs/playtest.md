# Sprint 6: friends playtest

## First, confirm Wi-Fi joining
1. Follow the README launcher instructions on the host computer. Start a four-player small-deck room and copy the displayed Wi-Fi invite.
2. Open the invite on a phone on the same private Wi-Fi. Check that the code is already filled in. Choose a unique display name, join, and see the same player count on both devices.
3. For a single-household test, use different browser tabs for the other two players. A tab refresh restores the same seat while the host process is still running. It does not recover a closed tab, a different browser, or a match erased by a server restart.

Plain HTTP is appropriate only on trusted Wi-Fi. If the phone cannot reach the host, check that it isn't on cellular, a guest network, or a network requiring device isolation; confirm the printed address belongs to the Wi-Fi adapter. Allow the server on the private firewall profile, not on public networks. Do not forward a router port.

## When friends are on different networks
Use a host that supports a Docker container, one long-running process, **HTTPS and WebSocket upgrades**. Keep the client and API on one origin. Run one replica and one worker: rooms and seat keys live in that process. A restart or scale-to-zero ends the match. Prefer a host that stays awake through the whole test.

```text
docker build -t ashen-hollow-playtest .
```

Set these as **runtime** variables in the hosting dashboard or a private environment file:
- `ASHEN_MODE=friends` (the image default). This mode fails to start if its key or HTTPS origin is missing. Never use `lan` on the public internet.
- `ASHEN_PLAYTEST_KEY`: generate a unique random key once with `python -c "import secrets; print(secrets.token_urlsafe(32))"`. Don't commit it or send it separately to a public room.
- `ASHEN_PUBLIC_ORIGIN`: the exact browser HTTPS origin, e.g. `https://playtest.example.com`, with no path.
- `PORT`: internal listening port (default 8000), if your host needs another port. Health check: `GET /api/health`.

If operating your own HTTPS reverse proxy, keep the container port private. For a proxy on the same machine, a Docker port mapping such as `127.0.0.1:8000:8000` exposes it only to the proxy. Configure the proxy to serve the site over HTTPS, preserve browser Origin, and forward WebSocket upgrades to the same process as HTTP. Do not place it behind a public HTTP-only URL. The hosted access cookie is deliberately Secure and will not work over public HTTP.

To host, open the site’s origin and enter the playtest key. Create a table and share the full invite link only with your testers. It pre-fills the code and quietly exchanges the key for a session cookie; the key is in the link fragment, not the URL sent to the server. Anyone you give the invite to can enter this test build, so treat the link as private and rotate the key when the testing window ends. This is a shared invite, not per-person identity. Opening the invite in a browser without a match session grants entry but does not let that browser take someone else’s seat.

## First four-person acceptance run
- **Devices:** One iPhone/Safari and one Android/Chrome if available, plus two desktop browsers. For the online pass put at least one phone on cellular. Compare the same room code on all four devices.
- **Join:** Send the link, let everyone join without coaching, and note any trouble. Stop if a room can be opened without the playtest credential.
- **Take turns:** Open **Your hand**, tap or click a card to read its effect, then use **Choose a target** and **Confirm play** for a move. On a keyboard, focus the card and use Enter or Space; Escape closes the detail. Try reading a card off-turn and closing it without changing the table. Observers can see only confirmed public actions.
- **Read the table:** The top status and seat badge identify who is acting. Use **Action log → Targeted moves** to see only confirmed plays and Tryal reveals, with source and destination when relevant. While choosing a card or during secret Night choices, other players should see no new targeted move. At the bell, compare the **Dawn report** on both devices.
- **Reconnect:** During a public move, refresh a phone or briefly turn its Wi-Fi off. Return on the same tab and confirm the same name, hand and role, plus the newest confirmed move. Don’t close the host process.
- **Finish:** Reach either victory. Before adding more cards, collect the first confusing step, any missed public action, and any failure to resume a seat.

The automated suite covers separate browser sessions and an emulated phone, including a private HTTPS join and a match result. It does not replace this physical-device, different-network run.

## Sprint 10: the home Wi-Fi kit
- On the build computer, run `npm --prefix frontend ci`, then `python scripts/package_wifi.py <new-path>.zip` from a clean checkout. The ZIP contains the production Python app and the built frontend, not the test server or development tools. `BUILD.txt` records the exact source revision.
- Extract on the Windows host and follow `START HERE.txt`. The host needs Python 3.12 or newer and Internet access for its first dependency install; players do not install anything. Keep the host awake on trusted Wi-Fi. Use this kit for same-network testing only.
- The no-card home test needs four separate seats for the full match. With only one PC and one phone, open the invite in two new PC tabs for the spare seats. Use the scripted round only for a quick two-device demonstration. It cannot replace the full-match run.
- Before the art pass, record the device/browser, room step, and first confusing or broken interaction. The pass bar is: all four join from the invite, phone card text fits and can be dismissed, active seat is obvious, only confirmed moves are public, a temporary phone outage preserves seat/hand/role, both screens agree at Dawn, and all seats see the same verdict. Never post private roles or cards in a bug report.
- To validate the extracted production kit without the test server, start the launcher on a trusted test network and set `ASHEN_WIFI_TEST_URL` to its printed address on the test runner. Run `npm --prefix frontend run test:e2e -- match.spec.ts`. This exercises the actual built frontend and server included in the ZIP. These browser runs do not count as a physical iPhone/Android test.
