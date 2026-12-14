from collections import Counter
import unittest

from backend.app.game import RuleError, Table
from backend.app.tryal_deal import deal_tryals, setup_for


class StandardTryalDealTests(unittest.TestCase):
    def test_all_supported_sizes_select_official_card_counts(self):
        expected = {
            4: (5, 18, 1), 5: (5, 23, 1), 6: (5, 27, 2),
            7: (5, 32, 2), 8: (4, 29, 2), 9: (4, 33, 2),
            10: (3, 27, 2), 11: (3, 30, 2), 12: (3, 33, 2),
        }
        for players, (width, towns, witches) in expected.items():
            with self.subTest(players=players):
                self.assertEqual(setup_for(players).tryals_per_player, width)
                hands = deal_tryals(players)
                self.assertEqual(len(hands), players)
                self.assertTrue(all(len(hand) == width for hand in hands))
                self.assertEqual(
                    Counter(card for hand in hands for card in hand),
                    {"Not a Witch": towns, "Witch": witches, "Constable": 1},
                )
                self.assertEqual(len({id(hand) for hand in hands}), players)

    def test_unsupported_sizes_are_rejected(self):
        for players in (0, 3, 13):
            with self.subTest(players=players), self.assertRaises(ValueError):
                deal_tryals(players)

    def test_current_match_deals_five_from_size_and_keeps_public_faces_hidden(self):
        t = Table()
        for i in range(4):
            t.add_seat(f"Seat {i+1}", f"token-{i}")
        self.assertEqual(t.snapshot(0)["tryalsPerPlayer"], 5)
        with self.assertRaises(RuleError):
            t.add_seat("Another seat", "fifth")
        t.start_opening(100, mode="match")
        for i in range(4):
            state = t.snapshot(i)
            self.assertEqual(state["tryalsPerPlayer"], 5)
            self.assertEqual(len(state["you"]["tryals"]), 5)
            self.assertTrue(all(p["tryals"] == [None] * 5 for p in state["players"]))

    def test_training_still_uses_two_tryal_cards(self):
        t = Table()
        t.add_seat("Reed", "training")
        t.start(fill=True, preset="guard_save")
        self.assertEqual(len(t.snapshot(0)["you"]["tryals"]), 2)
        self.assertIsNone(t.snapshot(0)["tryalsPerPlayer"])
