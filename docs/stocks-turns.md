# Stocks: one card per skipped turn

A confirmed Stocks card stays face-up in front of the chosen player. The
standard match's small demo deck contains two copies. If both land on one seat,
the turn order skips that seat on the next two circuits, not twice immediately.

Every skipped turn discards exactly one Stocks card, updates the shared count
and records the skip in the public log. A skipped player does not draw or act.
When no Stocks remain, the player acts normally the next time the turn comes
around. An eliminated player discards unspent Stocks. Stocks moves with the
other face-up cards when moved by Scapegoat, but it is green, not a Curse target.

The scripted training mode and the existing four-seat online limit are
unchanged. The standalone 12-seat UI demo is separate from the match engine.
