"""Local browser test entry point; production always uses backend.app.main:app."""
from backend.app.game import CONSPIRACY_CARD, NIGHT_CARD, Table
from backend.app.main import app

TABLE_CARD_NAMES = ("Alder", "Fern", "Rowan", "Bramble")
start_opening = Table.start_opening


def start_with_browser_fixture(self, deadline_ms, mode="opening", **kw):
    start_opening(self, deadline_ms, mode, **kw)
    if mode == "match" and tuple(seat.name for seat in self.seats) == ("Reed", "Fern", "Rowan", "Bramble"):
        # Production game logic, with a predictable Day round and no early interruption.
        for i, seat in enumerate(self.seats):
            seat.tryals = ["Not a Witch"] * 5
            seat.witch_aligned = i == 3
            seat.hand = [(f"round-only-{i}-{j}", k) for j, k in enumerate(("evidence","alibi","accusation"))]
        self.seats[3].tryals[0] = "Witch"
        self.seats[1].tryals[0] = "Constable"
        self.deck = [NIGHT_CARD, CONSPIRACY_CARD] + [(f"round-draw-{i}", "alibi") for i in range(9)]
        return
    if mode == "match" and tuple(seat.name for seat in self.seats) == ("Reed", "Pip", "Moss", "Hazel"):
        for i, seat in enumerate(self.seats):
            seat.tryals = ["Not a Witch"] * 5
            seat.witch_aligned = i == 3
            kinds = ("stocks", "stocks", "alibi") if i == 0 else ("evidence", "alibi", "accusation")
            seat.hand = [(f"stocks-test-{i}-{j}", kind) for j, kind in enumerate(kinds)]
        self.seats[3].tryals[0] = "Witch"
        self.seats[2].tryals[0] = "Constable"
        self.deck = [NIGHT_CARD] + [(f"stocks-draw-{i}", "alibi") for i in range(15)]
        return
    if mode == "match" and tuple(seat.name for seat in self.seats) == ("Reed", "Fern", "Moss", "Hazel"):
        for i, seat in enumerate(self.seats):
            seat.tryals = ["Not a Witch"] * 5
            seat.witch_aligned = i == 3
            kinds = ("evidence", "evidence", "accusation") if i == 0 else ("alibi", "evidence", "accusation")
            seat.hand = [(f"discard-test-{i}-{j}", kind) for j, kind in enumerate(kinds)]
        self.seats[3].tryals[0] = "Witch"
        self.seats[2].tryals[0] = "Constable"
        self.deck = [NIGHT_CARD] + [(f"discard-draw-{i}", "alibi") for i in range(10)]
        return
    if mode == "match" and tuple(seat.name for seat in self.seats) == ("Reed", "Juniper", "Alder", "Willow"):
        for i, seat in enumerate(self.seats):
            seat.tryals = ["Not a Witch"] * 5
            seat.witch_aligned = i == 3
            kinds = ("matchmaker", "alibi", "evidence") if i == 0 else ("evidence", "alibi", "accusation")
            seat.hand = [(f"links-test-{i}-{j}", kind) for j, kind in enumerate(kinds)]
        self.seats[3].tryals[0] = "Witch"
        self.seats[2].tryals[0] = "Constable"
        return
    if mode != "match" or tuple(seat.name for seat in self.seats) != TABLE_CARD_NAMES:
        return
    for i, (seat, kinds) in enumerate(zip(self.seats, (
        ("curse", "alibi", "evidence"),
        ("asylum", "piety", "accusation"),
        ("scapegoat", "accusation", "witness"),
        ("evidence", "accusation", "alibi"),
    ))):
        seat.tryals = ["Not a Witch"] * 5
        seat.witch_aligned = i == 2
        seat.hand = [(f"test-{i}-{n}", kind) for n, kind in enumerate(kinds)]
    self.seats[2].tryals[0] = "Witch"
    self.seats[3].tryals[0] = "Constable"
    self.seats[3].revealed.add(4)  # A past reveal stays face-up in the shared popup.
    self.deck = [NIGHT_CARD, ("test-draw", "evidence"), CONSPIRACY_CARD]


Table.start_opening = start_with_browser_fixture
