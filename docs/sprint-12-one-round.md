# Sprint 12: One Round at the Table

One real four-seat Day round in the small-deck game. Keep the existing Night, Conspiracy, Tryal, deck and role rules. No new character powers or larger tables.

## Review the turn
1. Host the four-player small-deck match and join from three separate browser sessions, or use the scripted training round for a quick drag and lighting demonstration.
2. Draw two cards and end, or confirm one or more legal plays and select End turn. Tap or use Enter to inspect a card; choose a target with the seat button or drag the card onto a seat.
3. A valid drop parks a card on your side of the target's portrait. The visible preview is view-local and sends no request. Confirm play submits a revision-checked action; Cancel preview returns it to your hand. Curse still asks which Blue card to discard and Scapegoat still needs a separate source and destination.
4. The confirmed event sends the public card name/type, actor and target (and source when needed), never the private hand card ID through the event. Each live seat animates the confirmed card from actor to target. The log and the target's last move still read without motion, including on reconnect. Draws, private pending choices, Tryals, secrets and Night resolution keep their previous boundaries.
5. Day, Night, and Dawn use the same original clearing image and board positions. The public phase drives the lighting and label. Reduced motion skips the traveling animation and lighting transition.

## Acceptance
- Four separate browser contexts complete one round, including a play and pass plus three automatic draw-and-pass turns.
- Invalid drop and Cancel do not send a move. A valid drop parks the card only in the active seat's view. A fast repeated confirmation sends one command, removes one card and adds three accusations once; all seats agree.
- Test desktop, phone-width, keyboard inspection, and Chromium emulated touch drag. Physical touchscreen and remote internet playtests are separate. No hosting or merge in this sprint.
