# Launch readiness

**Decision:** Use the merged build for a closed four-player alpha after a
physical-device test. Don't call it a public 4–12-player release yet.

## What is in the game now

Four people can join a browser room and play the small-deck game from First
Dawn through a verdict. Confirmed card plays are public; pending choices,
hands and hidden Tryals remain private. The build has card inspection,
day/night table styling, drag-to-stage and confirm, public player profiles,
stacked Stocks and a grouped public discard pile. The dealer implements and
tests the 4–12 Tryal count table, but lobby capacity and action validation
still enforce four seats.

The [table design preview](design-preview/README.md) is a separate, offline
simulation. Its twelve seats, compact UI, portrait skill usage, guide and
some card effects are not a multiplayer feature claim.

## Release backlog, in order

| Priority | Gap | Done when |
| --- | --- | --- |
| P0 · Friends alpha | No stable hosted build or physical cross-network proof | Run an invite-only build over HTTPS and WebSockets at an approved cost. Complete a match with iPhone Safari, Android Chrome and desktop browsers across Wi-Fi and cellular. Join without coaching, refresh during play, and see the same Dawn and verdict on all screens. |
| P0 · Friends alpha | A missing player or host can stall the match; match state is in memory | Document same-tab recovery, then handle disconnects with a grace period and a clear timeout/host fallback. A tester must know if a restart ended play. Add recovery across a restart before relying on public hosting. |
| P0 · Public release | Actual 4–12 multiplayer | Remove four-seat assumptions in room creation, target validation, player roster and phase transitions. Check the 4–12 setup matrix; complete matches at 4, 8 and 12. Prove two Witches can coordinate privately at sizes where the deal adds a second Witch. |
| P0 · Public release | The intended rules and deck are not implemented | Freeze a launch deck and exact copy counts. Specify Matchmaker and limited-use powers before enabling them, including chained outcomes and how they interact with protection, Stocks, role transfers and victory. Test public/private information at each transition. |
| P0 · Public release | Operating a public service | Put room state and seat recovery on a durable path. Test simultaneous rooms and recoveries, add request limits and monitoring without logging private card faces or invite keys, and rehearse a rollback. Prepare a feedback route and verify art, fonts, and adapted content before release. |
| P1 · Player experience | The playable UI doesn't match the approved table | Port the shared table and phone hand first. Keep both tap and drag with explicit confirmation; place the public markers without hiding Tryal/accusation counts. Add the card guide, visible Night reactions, tutorial and same-room rematch. Verify touch, keyboard focus, reduced motion and low-end phone performance. |

## Next sprint: Four-player closed alpha

Use the merged game as the test build. Start with a trusted-Wi-Fi session
if no approved no-cost HTTPS host is available; treat a Wi-Fi success as
local-only proof. Fix the first failure that stops people joining or finishing.
Log the device/browser, first confusing action, any wrong or hidden information
shown, and whether the seat recovered. Then run the same checklist again on a
genuinely separate network. Do not purchase hosting or deploy from this checklist
without separate authorization.

Test full size and integrate the reviewed table after this alpha. Delay extra
animation and cosmetic polish until people can finish a real match unaided.

[Playtest instructions](playtest.md) · [Current rules](game_rules.md)
