from collections import Counter
import unittest
from uuid import uuid4

from backend.app.game import RuleError, Table
from backend.app.main import Action


class OpeningTests(unittest.TestCase):
    def command(self, seat: int, verb: str, now: int = 1000, **kwargs):
        action = Action(type=verb, id=uuid4().hex, revision=self.table.revision, **kwargs)
        return self.table.apply(seat, action, now, 24000, 10000)

    def setUp(self):
        self.table = Table()
        for name in ("Moss", "Fern", "Rowan", "Bramble"):
            self.table.add_seat(name, "test")

    def start(self):
        self.table.start_opening(11000, "opening")
        return next(i for i, s in enumerate(self.table.seats) if "Witch" in s.tryals)

    def test_opening_deal_and_hidden_cat(self):
        witch = self.start()
        other = (witch + 1) % 4
        everyone = self.table.seats
        self.assertEqual(Counter(t for s in everyone for t in s.tryals),
                         {"Not a Witch":18,"Witch":1,"Constable":1})
        self.assertEqual([len(s.hand) for s in everyone], [3, 3, 3, 3])
        self.assertEqual([len(s.tryals) for s in everyone], [5, 5, 5, 5])
        self.assertEqual(len({c[0] for s in everyone for c in s.hand}),12)
        before = self.table.snapshot(other)
        self.assertIsNone(before["blackCat"])
        self.assertIsNone(before["you"]["dawn"])
        self.assertTrue(all(t is None for x in before["players"] for t in x["tryals"]))
        with self.assertRaises(RuleError):
            self.command(other, "dawn", target=1)
        self.assertFalse(self.command(witch, "dawn", target=witch))
        self.assertEqual(self.table.snapshot(other), before)
        with self.assertRaises(RuleError):
            self.command(witch, "dawn", target=other)
        self.table.finish_dawn()
        after = self.table.snapshot(other)
        self.assertEqual(after["blackCat"], witch)
        self.assertEqual(after["active"], witch)
        self.assertNotIn("Witch chose", str(after["log"]))
        self.assertNotIn("dawn_pick", after)

    def test_only_locking_witch_can_end_dawn_without_waiting(self):
        t = self.table = Table(capacity=6)
        for i in range(6):
            t.add_seat(f"Player {i}", "test")
        t.start_opening(11000, "match")
        witch, ally = [i for i, s in enumerate(t.seats) if s.witch_aligned]
        villager = next(i for i, s in enumerate(t.seats) if not s.witch_aligned)
        with self.assertRaisesRegex(RuleError, "who locked"):
            self.command(witch, "end_dawn")
        before = t.snapshot(villager)
        self.assertFalse(self.command(witch, "dawn", target=villager))
        self.assertEqual(t.snapshot(villager), before)
        self.assertTrue(t.snapshot(witch)["you"]["dawn"]["canEnd"])
        self.assertFalse(t.snapshot(ally)["you"]["dawn"]["canEnd"])
        for other in (ally, villager):
            with self.assertRaisesRegex(RuleError, "who locked"):
                self.command(other, "end_dawn")
        self.assertTrue(self.command(witch, "end_dawn", now=2000))
        self.assertIsNone(t.deadline())
        self.assertEqual(t.turns_finished, set())
        for i in range(6):
            view = t.snapshot(i)
            self.assertEqual((view["phase"], view["blackCat"], view["active"]), ("day", villager, villager))
            self.assertIsNone(view["you"]["dawn"])
            self.assertNotIn("actor", view["log"][-1])
            self.assertEqual(view["you"]["canDraw"], i == villager)

    def test_clockwise_opening_ends_only_after_four_turns(self):
        witch = self.start()
        self.command(witch, "dawn", target=2)
        self.table.finish_dawn()
        deck_start = len(self.table.deck)
        for who in (2, 3, 0, 1):
            self.assertEqual(self.table.active, who)
            with self.assertRaises(RuleError):
                self.command((who + 1) % 4, "draw")
            self.command(who, "draw")
        self.assertEqual(self.table.phase, "complete")
        self.assertIsNone(self.table.active)
        self.assertEqual(self.table.turns_finished, {0,1,2,3})
        self.assertEqual(len(self.table.deck), deck_start - 8)

    def test_play_resets_on_next_seat_and_skips_eliminated(self):
        witch = self.start()
        actor = (witch - 1) % 4
        self.command(witch, "dawn", target=actor)
        self.table.finish_dawn()
        self.table.seats[actor].hand = [("only-card","witness")]
        slot = self.table.seats[witch].tryals.index("Witch")
        self.command(actor,"play",target=witch,card_id="only-card")
        self.assertEqual(self.table.snapshot(actor)["phase"], "tryal")
        with self.assertRaises(RuleError):
            self.command(witch,"reveal",slot=slot)
        self.command(actor,"reveal",slot=slot)
        self.assertFalse(self.table.seats[witch].alive)
        self.assertEqual(len(self.table.snapshot(actor)["players"][witch]["tryals"]),5)
        self.assertNotIn(None,self.table.snapshot(actor)["players"][witch]["tryals"])
        self.command(actor,"end")
        self.assertEqual(self.table.active,(witch+1)%4)
        self.assertTrue(self.table.snapshot((witch+1)%4)["you"]["canDraw"])
        self.assertFalse(self.table.snapshot((witch+1)%4)["you"]["canEnd"])

    def test_dawn_timeout_and_lobby_requirements(self):
        self.table.seats.pop()
        with self.assertRaises(RuleError):
            self.command(0,"start",mode="opening",fill=True)
        self.table.add_seat("Bramble","test")
        witch = self.start()
        with self.assertRaises(RuleError):
            self.command(witch,"dawn",now=11000,target=1)
        self.table.finish_dawn()
        self.assertIn(self.table.black_cat, range(4))
        self.assertEqual(self.table.active, self.table.black_cat)


if __name__ == "__main__":
    unittest.main()
