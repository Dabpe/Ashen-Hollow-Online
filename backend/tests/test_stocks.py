"""Stocks are consumed once per missed turn, at the server turn boundary."""
import unittest
from uuid import uuid4

from backend.app.game import Table
from backend.app.main import Action


class StocksTests(unittest.TestCase):
    def setUp(self):
        self.t = Table()
        for i in range(4):
            self.t.add_seat(f"Seat {i}", f"token-{i}")
        self.t.start_opening(100, mode="match")
        self.t.dawn_pick = 0
        self.t.finish_dawn()

    def action(self, player, kind, **data):
        action = Action(type=kind, id=uuid4().hex, revision=self.t.revision, **data)
        self.t.apply(player, action, 200, 2000)

    def test_stack_spends_one_on_each_circuit_not_two_at_once(self):
        stocks = [("stocks-first", "stocks"), ("stocks-second", "stocks")]
        self.t.seats[0].hand = stocks.copy()
        for cid, _ in stocks:
            self.action(0, "play", target=1, card_id=cid)
        self.assertEqual(self.t.seats[1].stocks_cards, stocks)
        for i in range(4):
            self.assertEqual(len(self.t.snapshot(i)["players"][1]["tableCards"]), 2)
        self.action(0, "end")
        self.assertEqual(self.t.active, 2)
        self.assertEqual(self.t.seats[1].stocks_cards, stocks[1:])
        self.assertIn(stocks[0], self.t.discard)
        self.assertIn("1 skip left.", str(self.t.log))
        # Make a full circuit so only Seat 1's next scheduled turn spends its next card.
        for target in (3, 0, 2):
            self.t.finish_day_turn()
            self.assertEqual(self.t.active, target)
        self.assertEqual(self.t.seats[1].stocks_cards, [])
        self.assertEqual([c for c in self.t.discard if c[1] == "stocks"], stocks)
        for target in (3, 0, 1):
            self.t.finish_day_turn()
            self.assertEqual(self.t.active, target)
        self.assertTrue(self.t.snapshot(1)["you"]["canPlay"])
        self.assertEqual(len([e for e in self.t.log if "skipped a turn because of Stocks" in e["text"]]), 2)

    def test_every_living_seat_stocked_wraps_without_infinite_loop(self):
        self.t.seats[2].alive = self.t.seats[3].alive = False
        self.t.seats[0].stocks_cards = [("left", "stocks")]
        self.t.seats[1].stocks_cards = [("right", "stocks")]
        self.t.finish_day_turn()
        self.assertEqual(self.t.active, 1)
        self.assertEqual(self.t.discard[-2:], [("right", "stocks"), ("left", "stocks")])

    def test_elimination_discards_pending_stocks(self):
        pending = [("a", "stocks"), ("b", "stocks")]
        self.t.seats[1].stocks_cards = pending.copy()
        self.t.eliminate(1)
        self.assertEqual(self.t.seats[1].stocks_cards, [])
        self.assertTrue(all(card in self.t.discard for card in pending))
        self.t.finish_day_turn()
        self.assertEqual(self.t.active, 2)
        self.assertFalse(any("skipped a turn because of Stocks" in e["text"] for e in self.t.log))

    def test_moving_cards_moves_the_stack_without_spending_it(self):
        self.t.seats[1].stocks_cards = [("a", "stocks"), ("b", "stocks")]
        self.t.seats[0].hand = [("move", "scapegoat")]
        self.action(0, "play", target=2, source=1, card_id="move")
        self.assertEqual(self.t.seats[1].stocks_cards, [])
        self.assertEqual(len(self.t.seats[2].stocks_cards), 2)
        self.action(0, "end")
        self.assertEqual(self.t.active, 1)
        self.t.finish_day_turn()
        self.assertEqual(self.t.active, 3)
        self.assertEqual(len(self.t.seats[2].stocks_cards), 1)
