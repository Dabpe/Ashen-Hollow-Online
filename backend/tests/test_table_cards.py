from collections import Counter
from unittest import TestCase
from uuid import uuid4

from backend.app.game import BLACK_CAT_CARD, CONSPIRACY_CARD, NIGHT_CARD, RuleError, Table
from backend.app.main import Action


class TableCardTests(TestCase):
    def setUp(self):
        self.table = Table()
        for name in ("Moss", "Fern", "Rowan", "Bramble"):
            self.table.add_seat(name, "test")
        self.act(0, "start", now=0, mode="match")
        for i, seat in enumerate(self.table.seats):
            seat.tryals = ["Not a Witch"] * 5
            seat.witch_aligned = i == 2
            seat.hand.clear()
        self.table.seats[2].tryals[0] = "Witch"
        self.table.seats[3].tryals[0] = "Constable"
        self.table.dawn_pick = 1
        self.table.finish_dawn()
        self.table.deck = [NIGHT_CARD, CONSPIRACY_CARD]

    def act(self, seat, verb, now=100, **kwargs):
        action = Action(type=verb, id=uuid4().hex, revision=self.table.revision, **kwargs)
        return self.table.apply(seat, action, now, 2000, 100, 500, 700)

    def deal(self, owner, kind):
        card = (uuid4().hex, kind)
        self.table.seats[owner].hand.append(card)
        return card

    def play(self, seat, card, target, **kwargs):
        return self.act(seat, "play", card_id=card[0], target=target, **kwargs)

    def test_actual_small_deck_deals_one_of_each_new_tactical_card(self):
        self.table = Table()
        for name in ("Moss", "Fern", "Rowan", "Bramble"):
            self.table.add_seat(name, "test")
        self.act(0, "start", now=0, mode="match")
        distributed = Counter(k for _, k in self.table.deck + [c for s in self.table.seats for c in s.hand])
        for kind in ("piety", "asylum", "curse", "scapegoat", "conspiracy", "night"):
            self.assertEqual(distributed[kind], 1)
        self.assertNotIn("black_cat", distributed)

    def test_piety_is_public_blocks_direct_red_and_does_not_consume_invalid_card(self):
        piety = self.deal(1, "piety")
        witness = self.deal(2, "witness")
        self.play(1, piety, 0)
        self.assertEqual(self.table.snapshot(3)["players"][0]["tableCards"][0]["kind"], "piety")
        self.act(1, "end")
        rev = self.table.revision
        self.assertNotIn(0, self.table.snapshot(2)["you"]["hand"][0]["targets"])
        with self.assertRaisesRegex(RuleError, "Piety"):
            self.play(2, witness, 0)
        self.assertIn(witness, self.table.seats[2].hand)
        self.assertEqual((self.table.seats[0].accusations, self.table.revision), (0, rev))
        self.assertFalse(self.table.played)
        self.play(2, witness, 3)
        self.assertEqual(self.table.trial_target, 3)

    def test_scapegoat_moves_cat_and_all_table_cards_but_not_hand_or_tryals(self):
        self.table.black_cat = 0
        shelter = ("old-asylum", "asylum")
        self.table.seats[0].blue_cards.append(shelter)
        self.table.update_pressure(self.table.seats[0], ("old-red", "evidence"), 3)
        hand = self.deal(0, "accusation")
        goat = self.deal(1, "scapegoat")
        own_tryals = self.table.seats[0].tryals[:]
        for source, target in ((1, 3), (0, 1), (0, 0), (2, 3)):
            with self.assertRaises(RuleError):
                self.play(1, goat, target, source=source)
        self.assertIn(goat, self.table.seats[1].hand)
        self.play(1, goat, 3, source=0)
        self.assertEqual(self.table.black_cat, 3)
        self.assertEqual(self.table.seats[3].blue_cards, [shelter])
        self.assertEqual(self.table.seats[3].accusations, 3)
        self.assertEqual(self.table.seats[0].accusations, 0)
        self.assertEqual(self.table.seats[0].hand, [hand])
        self.assertEqual(self.table.seats[0].tryals, own_tryals)
        self.assertIn(goat, self.table.discard)
        self.act(1, "end")
        self.act(2, "draw")
        self.assertEqual(self.table.phase, "conspiracy_reveal")
        self.assertEqual(self.table.snapshot(2)["you"]["conspiracy"]["target"], 3)
        with self.assertRaises(RuleError):
            self.act(2, "conspiracy_reveal", target=0, slot=1)
        self.act(2, "conspiracy_reveal", target=3, slot=1)
        self.assertEqual(self.table.snapshot(0)["players"][3]["tryals"][1], "Not a Witch")

    def test_moved_red_counts_toward_tryal_even_when_recipient_has_piety(self):
        self.table.seats[3].blue_cards = [("p", "piety")]
        self.table.update_pressure(self.table.seats[3], ("r1", "evidence"), 3)
        self.table.update_pressure(self.table.seats[0], ("r2", "evidence"), 3)
        self.table.update_pressure(self.table.seats[0], ("r3", "accusation"), 1)
        self.play(1, self.deal(1, "scapegoat"), 3, source=0)
        self.assertEqual((self.table.phase, self.table.trial_target), ("tryal", 3))
        self.assertEqual(self.table.seats[3].accusations, 7)
        self.act(1, "reveal", slot=1)
        self.assertTrue(self.table.has_blue(3, "piety"))
        self.assertEqual(self.table.seats[3].accusations, 0)

    def test_curse_selects_exactly_one_blue_then_conspiracy_skips_cat_reveal(self):
        self.table.black_cat = 0
        self.table.seats[0].blue_cards = [("shelter", "asylum")]
        self.table.update_pressure(self.table.seats[0], ("public-red", "evidence"), 3)
        curse = self.deal(1, "curse")
        with self.assertRaises(RuleError):
            self.play(1, curse, 2, table_card_id=BLACK_CAT_CARD[0])
        with self.assertRaises(RuleError):
            self.play(1, curse, 0, table_card_id="public-red")
        self.play(1, curse, 0, table_card_id=BLACK_CAT_CARD[0])
        self.assertIsNone(self.table.black_cat)
        self.assertTrue(self.table.has_blue(0, "asylum"))
        self.assertEqual(self.table.seats[0].accusations, 3)
        self.assertIn(BLACK_CAT_CARD, self.table.discard)
        self.act(1, "end")
        self.act(2, "draw")
        self.assertEqual(self.table.phase, "conspiracy_pass")
        self.assertEqual(self.table.seats[0].revealed, set())

    def test_discarded_cat_can_return_to_hand_then_to_a_different_seat(self):
        self.table.black_cat = 0
        curse = self.deal(1, "curse")
        self.play(1, curse, 0, table_card_id=BLACK_CAT_CARD[0])
        self.act(1, "end")
        self.table.deck.clear()
        self.act(2, "draw")
        self.assertIn(BLACK_CAT_CARD, self.table.seats[2].hand)
        self.assertIsNone(self.table.black_cat)
        self.table.active = 2
        self.play(2, BLACK_CAT_CARD, 3)
        self.assertEqual(self.table.black_cat, 3)
        self.assertNotIn(BLACK_CAT_CARD, self.table.seats[2].hand)
        self.assertNotIn(BLACK_CAT_CARD, self.table.discard)

    def test_asylum_saves_from_night_but_curse_removal_leaves_target_vulnerable(self):
        for removed in (False, True):
            with self.subTest(removed=removed):
                self.setUp()
                asylum = self.deal(1, "asylum")
                self.play(1, asylum, 0)
                if removed:
                    self.play(1, self.deal(1, "curse"), 0, table_card_id=asylum[0])
                self.act(1, "end")
                self.table.deck = [NIGHT_CARD]
                self.act(2, "draw")
                self.act(2, "night", target=0, now=200)
                self.table.tick_match_secret(100)
                self.table.tick_match_secret(100)
                self.table.resolve_match_night()
                self.assertEqual(self.table.seats[0].alive, not removed)
                if not removed:
                    self.assertIn("Asylum stopped the attack", self.table.outcome["text"])

    def test_last_two_lose_public_blue_cards_and_replace_disallowed_draws(self):
        self.table.black_cat = 1
        self.table.seats[1].blue_cards = [("loyal", "piety")]
        self.table.eliminate(0)
        self.assertTrue(self.table.has_blue(1, "piety"))
        self.table.eliminate(3)
        self.assertIsNone(self.table.black_cat)
        self.assertFalse(self.table.has_blue(1, "piety"))
        self.assertIn(BLACK_CAT_CARD, self.table.set_aside)
        self.table.deck = [NIGHT_CARD, ("second", "evidence"), ("first", "alibi"),
                           ("late-blue", "asylum"), ("late-goat", "scapegoat")]
        self.act(1, "draw")
        self.assertEqual(self.table.seats[1].hand, [("first", "alibi"), ("second", "evidence")])
        self.assertIn(("late-blue", "asylum"), self.table.set_aside)
        self.assertIn(("late-goat", "scapegoat"), self.table.set_aside)
        self.assertEqual(self.table.deck, [NIGHT_CARD])

    def test_passing_works_when_only_an_unplayable_curse_remains(self):
        self.table.black_cat = None
        self.table.deck.clear()
        self.deal(1, "curse")
        self.assertTrue(self.table.snapshot(1)["you"]["canPass"])
        self.act(1, "pass")
        self.assertEqual(self.table.active, 2)
