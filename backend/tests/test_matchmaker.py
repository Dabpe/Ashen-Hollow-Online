import unittest
from uuid import uuid4

from backend.app.game import NIGHT_CARD, RuleError, Table
from backend.app.main import Action


class MatchmakerTests(unittest.TestCase):
    def setUp(self):
        self.table = Table()
        for name in ("Reed", "Fern", "Rowan", "Bramble"):
            self.table.add_seat(name, "token")
        self.table.start_opening(100, "match")
        self.uid = next(cid for cid, kind in self.table.deck + [
            card for seat in self.table.seats for card in seat.hand
        ] if kind == "matchmaker")
        self.table.deck = [c for c in self.table.deck if c[0] != self.uid]
        for i, seat in enumerate(self.table.seats):
            seat.tryals = ["Not a Witch", "Witch" if i == 2 else "Constable" if i == 3 else "Not a Witch"]
            seat.witch_aligned = i == 2
            seat.hand = [c for c in seat.hand if c[0] != self.uid]
        self.table.dawn_pick = 0
        self.table.finish_dawn()
        self.table.seats[0].hand.append((self.uid, "matchmaker"))
        self.table.deck = [NIGHT_CARD]

    def cmd(self, kind, viewer=0, **kwargs):
        a = Action(type=kind, id=uuid4().hex, revision=self.table.revision, **kwargs)
        return self.table.apply(viewer, a, 0, 500, match_slot_ms=500)

    def play_pair(self):
        return self.cmd("play", source=1, target=2, card_id=self.uid)

    def night(self, protect=False, alibi=None):
        self.cmd("end")
        self.cmd("draw", 1)
        self.cmd("night", 2, target=1)
        self.table.tick_match_secret(100)
        if protect:
            self.cmd("night", 3, target=1)
        self.table.tick_match_secret(100)
        if alibi is not None:
            self.cmd("confess", 1, slot=alibi)
        self.table.resolve_match_night()

    def test_two_markers_reveal_pair_but_never_private_cards(self):
        before = self.table.snapshot(3)
        with self.assertRaises(RuleError):
            self.cmd("play", source=1, target=1, card_id=self.uid)
        with self.assertRaises(RuleError):
            self.cmd("play", source=0, target=2, card_id=self.uid)
        self.assertEqual(before, self.table.snapshot(3))
        self.play_pair()
        self.assertNotIn((self.uid, "matchmaker"), self.table.seats[0].hand)
        for viewer in range(4):
            state = self.table.snapshot(viewer)
            self.assertEqual(state["players"][1]["tableCards"][0]["linkedSeat"], 2)
            self.assertEqual(state["players"][2]["tableCards"][0]["linkedSeat"], 1)
            self.assertEqual(state["players"][2]["tableCards"][0]["id"], self.uid)
            self.assertEqual(state["players"][2]["tryals"], [None, None])
        self.assertNotIn((self.uid, "matchmaker"), self.table.discard)

    def test_direct_kill_eliminates_both_before_winner(self):
        self.play_pair()
        self.night()
        s = self.table.snapshot(3)
        self.assertFalse(s["players"][1]["alive"])
        self.assertFalse(s["players"][2]["alive"])
        self.assertIsNone(self.table.matchmaker)
        self.assertEqual(s["outcome"]["linkedTarget"], 2)
        self.assertEqual(s["winner"]["team"], "town")
        self.assertEqual(self.table.discard.count((self.uid, "matchmaker")), 1)

    def test_protection_keeps_pair_intact(self):
        self.play_pair()
        self.night(protect=True)
        self.assertEqual(self.table.outcome["kind"], "saved")
        self.assertNotIn("linkedTarget", self.table.outcome)
        self.assertEqual(self.table.linked_seat(1), 2)
        self.assertTrue(all(s.alive for s in self.table.seats))

    def test_confession_keeps_pair_intact(self):
        self.play_pair()
        self.night(alibi=0)
        self.assertEqual(self.table.outcome["kind"], "saved")
        self.assertEqual(self.table.linked_seat(1), 2)

    def test_asylum_keeps_pair_intact(self):
        self.play_pair()
        self.table.seats[1].blue_cards.append(("test-asylum", "asylum"))
        self.night()
        self.assertEqual(self.table.outcome["kind"], "saved")
        self.assertEqual(self.table.linked_seat(1), 2)

    def test_tryal_out_dissolves_pair_without_eliminating_partner(self):
        self.play_pair()
        self.table.seats[0].hand.append(("test-witness", "witness"))
        self.cmd("play", target=2, card_id="test-witness")
        self.cmd("reveal", slot=1)
        self.assertFalse(self.table.seats[2].alive)
        self.assertTrue(self.table.seats[1].alive)
        self.assertIsNone(self.table.matchmaker)
        self.assertEqual(self.table.discard.count((self.uid, "matchmaker")), 1)

    def test_curse_at_either_endpoint_removes_both_markers_once(self):
        self.play_pair()
        self.table.seats[0].hand.append(("test-curse", "curse"))
        self.cmd("play", target=2, card_id="test-curse", table_card_id=self.uid)
        self.assertIsNone(self.table.matchmaker)
        self.assertEqual(self.table.public_blues(1), [])
        self.assertEqual(self.table.public_blues(2), [])
        self.assertEqual(self.table.discard.count((self.uid, "matchmaker")), 1)

    def test_scapegoat_moves_one_endpoint(self):
        self.play_pair()
        self.table.seats[0].hand.append(("test-scapegoat", "scapegoat"))
        self.cmd("play", target=3, source=1, card_id="test-scapegoat")
        self.assertIsNone(self.table.linked_seat(1))
        self.assertEqual(self.table.linked_seat(2), 3)
        self.assertEqual(self.table.linked_seat(3), 2)
