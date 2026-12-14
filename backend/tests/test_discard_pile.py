from uuid import uuid4
import unittest

from backend.app.game import CONSPIRACY_CARD, BLACK_CAT_CARD, Table
from backend.app.main import Action


class DiscardPileTests(unittest.TestCase):
    def setUp(self):
        self.t = Table()
        for i in range(4):
            self.t.add_seat(f"Seat {i}", f"token-{i}")
        self.t.start_opening(100, mode="match")
        self.t.dawn_pick = 0
        self.t.finish_dawn()
        self.t.seats[1].tryals = ["Not a Witch"] * 5

    def action(self, verb, **extra):
        cmd = Action(type=verb, id=uuid4().hex, revision=self.t.revision, **extra)
        self.t.apply(0, cmd, 150, 2000)

    def test_threshold_keeps_accusations_until_reveal_and_groups_copies(self):
        self.t.seats[0].hand = [("r1","evidence"),("r2","evidence"),("r3","accusation")]
        for cid, _ in self.t.seats[0].hand[:]:
            self.action("play", target=1, card_id=cid)
        self.assertEqual(self.t.phase, "tryal")
        self.assertEqual(self.t.snapshot(2)["discardPile"], {"total":0,"cards":[]})
        self.action("reveal", target=1, slot=0)
        expected = {"total":3,"cards":[
            {"kind":"accusation","name":"Accusation","count":1},
            {"kind":"evidence","name":"Evidence","count":2},
        ]}
        for i in range(4):
            self.assertEqual(self.t.snapshot(i)["discardPile"], expected)
        self.assertEqual(self.t.seats[1].accusations,0)
        self.assertEqual(self.t.seats[1].red_cards,[])

    def test_alibi_counts_only_full_cards_removed_and_curse_counts_both_cards(self):
        self.t.seats[1].red_cards = [("a","accusation",1),("e","evidence",3)]
        self.t.seats[1].accusations = 4
        self.t.seats[1].blue_cards = [("p","piety")]
        self.t.seats[0].hand = [("l","alibi"),("c","curse")]
        self.action("play", target=1, card_id="l")
        self.assertEqual(self.t.seats[1].red_cards, [("e","evidence",1)])
        self.assertEqual(self.t.public_discard_pile()["total"], 2)
        self.action("play", target=1, card_id="c", table_card_id="p")
        self.assertEqual(self.t.public_discard_pile()["total"], 4)
        self.assertEqual([c["kind"] for c in self.t.public_discard_pile()["cards"]],
                         ["accusation","alibi","curse","piety"])

    def test_set_aside_not_counted_and_reshuffle_updates_pile(self):
        self.t.discard = [("public1","accusation"), CONSPIRACY_CARD]
        self.t.set_aside = [BLACK_CAT_CARD]
        self.assertEqual(self.t.public_discard_pile()["total"],2)
        self.assertEqual(self.t.public_discard_pile()["cards"][1]["name"],"Conspiracy")
        self.t.deck = []
        self.t.refill()
        self.assertEqual(self.t.public_discard_pile(), {"total":0,"cards":[]})
        self.assertIn(CONSPIRACY_CARD,self.t.deck)

    def test_stocks_appear_only_after_skipping(self):
        self.t.seats[0].hand = [("s","stocks")]
        self.action("play",target=1,card_id="s")
        self.assertEqual(self.t.public_discard_pile()["total"], 0)
        self.action("end")
        self.assertEqual(self.t.public_discard_pile()["cards"],[{"kind":"stocks","name":"Stocks","count":1}])
