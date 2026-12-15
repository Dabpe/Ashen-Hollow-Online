import unittest
from uuid import uuid4

from backend.app.game import NIGHT_CARD, RuleError, Table
from backend.app.main import Action


class QuietLanternTests(unittest.TestCase):
    def setUp(self):
        self.t = Table()
        for i, name in enumerate(("REED", "Fern", "Rowan", "Bramble")):
            self.t.add_seat(name, str(i))
        self.t.seats[0].character = "reed"
        self.t.start_opening(100, "match")
        self.t.dawn_pick = 0
        self.t.finish_dawn()

    def command(self, seat, kind, **fields):
        a = Action(type=kind, id=uuid4().hex, revision=self.t.revision, **fields)
        return self.t.apply(seat, a, 0, 100, match_slot_ms=100)

    def to_confession(self, target):
        self.t.deck = [NIGHT_CARD]
        self.command(self.t.active, "draw")
        witch = next(i for i, s in enumerate(self.t.seats) if s.witch_aligned)
        if target is not None:
            self.command(witch, "night", target=target)
        self.t.tick_match_secret(100)
        self.t.tick_match_secret(100)
        self.assertEqual(self.t.phase, "confession")

    def test_use_is_private_until_resolution_and_saves_without_revealing(self):
        self.to_confession(0)
        before_other = self.t.snapshot(1)
        before_reed = self.t.snapshot(0)
        self.assertNotIn("skill", before_other["players"][1])
        self.assertTrue(before_reed["you"]["confession"]["canUseSkill"])
        self.assertFalse(self.command(0, "confess", use_skill=True))
        self.assertEqual(self.t.snapshot(1), before_other)
        pending = self.t.snapshot(0)
        self.assertTrue(pending["you"]["confession"]["locked"])
        self.assertTrue(pending["you"]["confession"]["usingSkill"])
        self.assertFalse(pending["you"]["confession"]["canUseSkill"])
        self.assertEqual(pending["players"][0]["skill"]["remaining"], 1)
        with self.assertRaises(RuleError):
            self.command(0, "confess")
        self.t.resolve_match_night()
        self.assertTrue(self.t.seats[0].alive)
        self.assertEqual(self.t.outcome["kind"], "saved")
        self.assertIn("Quiet Lantern", self.t.outcome["text"])
        for i in range(4):
            state = self.t.snapshot(i)
            self.assertEqual(state["players"][0]["skill"]["remaining"], 0)
            self.assertEqual(state["players"][0]["tryals"], [None] * 5)
        self.command(0, "continue")
        self.to_confession(0)
        with self.assertRaises(RuleError):
            self.command(0, "confess", use_skill=True)
        self.t.resolve_match_night()
        self.assertFalse(self.t.seats[0].alive)

    def test_non_reed_cannot_use_and_reed_cannot_combine_with_tryal(self):
        with self.assertRaises(RuleError):
            self.command(0, "draw", use_skill=True)
        self.to_confession(None)
        with self.assertRaises(RuleError):
            self.command(1, "confess", use_skill=True)
        with self.assertRaises(RuleError):
            self.command(0, "confess", use_skill=True, slot=0)
        self.command(0, "confess", use_skill=True)
        self.t.resolve_match_night()
        self.assertEqual(self.t.outcome["kind"], "quiet")
        self.assertEqual(self.t.snapshot(1)["players"][0]["skill"]["remaining"], 0)

    def test_opt_in_is_match_only(self):
        t = Table()
        t.add_seat("Reed", "training")
        t.start(True, "guard_save")
        self.assertNotIn("skill", t.snapshot(0)["players"][0])
