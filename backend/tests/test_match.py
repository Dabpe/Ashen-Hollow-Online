import unittest
from uuid import uuid4
from backend.app.game import NIGHT_CARD, RuleError, Table
from backend.app.main import Action

class MatchTests(unittest.TestCase):
    def command(self, seat, verb, now=100, **kwargs):
        action = Action(type=verb, id=uuid4().hex, revision=self.table.revision, **kwargs)
        return self.table.apply(seat, action, now, 2000, 100, 500)

    def setUp(self):
        self.table = Table()
        for name in ("Moss","Fern","Rowan","Bramble"):
            self.table.add_seat(name,"test")
        self.command(0,"start",mode="match",now=0)
        self.witch=next(i for i,p in enumerate(self.table.seats) if p.witch_aligned)
        self.guard=next(i for i,p in enumerate(self.table.seats) if "Constable" in p.tryals)
        self.target=next(i for i in range(4) if i not in (self.guard,self.witch))
        self.command(self.witch,"dawn",target=self.target,now=20)
        self.table.finish_dawn()

    def enter(self, first=True):
        self.table.deck = [NIGHT_CARD] if first else [NIGHT_CARD,("pre-night","evidence")]
        self.table.discard = [("post-night","alibi")]
        self.command(self.target,"draw",now=200)
        self.assertEqual(self.table.phase,"night")
        self.assertEqual(self.table.pending_draws,int(first))
        self.assertEqual(self.table.interrupted_seat,self.target)

    def handoff(self,target=None, protect=None):
        if target is not None:
            self.command(self.witch,"night",target=target,now=250)
        self.table.tick_match_secret(100)
        if protect is not None:
            self.command(self.guard,"night",target=protect,now=750)
        self.table.tick_match_secret(100)

    def test_deck_contains_hidden_night_and_refill_resumes_only_one_draw(self):
        self.assertEqual(self.table.deck[0],NIGHT_CARD)
        self.assertEqual(len(self.table.deck),12)
        self.enter()
        before=len(self.table.seats[self.target].hand)
        self.handoff(self.target,self.target)
        self.table.resolve_match_night()
        self.assertEqual(self.table.outcome["kind"],"saved")
        self.assertEqual(self.table.snapshot(2)["phase"],"morning")
        self.command(0,"continue",now=1400)
        self.assertEqual(len(self.table.seats[self.target].hand),before+1)
        self.assertEqual(self.table.day_number,2)
        self.assertEqual(self.table.active,(self.target+1)%4)
        self.assertEqual(self.table.deck,[NIGHT_CARD])
        self.assertEqual(self.table.pending_draws,0)
        self.assertIsNone(self.table.interrupted_seat)

    def test_secret_window_does_not_update_an_observer_or_allow_cross_role_moves(self):
        self.enter()
        original=self.table.snapshot(self.target)
        self.assertEqual(self.table.snapshot(self.witch)["you"]["night"]["kind"],"choose")
        if self.guard!=self.witch:
            self.assertIsNone(self.table.snapshot(self.guard)["you"]["night"])
            with self.assertRaises(RuleError):
                self.command(self.guard,"night",target=self.target,now=250)
        self.assertFalse(self.command(self.witch,"night",target=self.target,now=250))
        self.assertEqual(original,self.table.snapshot(self.target))
        self.assertEqual(self.table.tick_match_secret(100),{self.witch,self.guard})
        self.assertEqual(original,self.table.snapshot(self.target))
        self.assertEqual(self.table.snapshot(self.guard)["you"]["night"]["kind"],"protect")
        with self.assertRaises(RuleError):
            self.command(self.guard,"night",target=self.guard,now=800)
        self.assertFalse(self.command(self.guard,"night",target=self.target,now=800))
        self.assertEqual(original,self.table.snapshot(self.target))

    def test_public_events_describe_only_confirmed_moves_and_dawn(self):
        actor = self.target
        other = (actor + 1) % 4
        self.table.seats[actor].hand = [("private-example-uid", "evidence")]
        self.command(actor, "play", target=other, card_id="private-example-uid")
        entry = self.table.snapshot(other)["log"][-1]
        self.assertEqual(entry, self.table.snapshot(actor)["log"][-1])
        self.assertEqual(
            {key: entry[key] for key in ("kind", "day", "actor", "target")},
            {"kind": "card", "day": 1, "actor": actor, "target": other},
        )
        self.assertEqual((entry["cardKind"], entry["cardName"]), ("evidence", "Evidence"))
        self.assertNotIn("private-example-uid", str(entry))
        self.command(actor, "end")
        self.table.deck = [NIGHT_CARD]
        self.command(other, "draw")
        observer_log = self.table.snapshot(actor)["log"]
        self.assertIsNone(self.table.snapshot(actor)["outcome"])
        self.handoff(actor, actor)
        self.assertFalse(any(e["kind"] == "dawn" for e in self.table.snapshot(actor)["log"]))
        self.assertEqual(observer_log, self.table.snapshot(actor)["log"][:-1])  # Public confession phase only.
        self.table.resolve_match_night()
        result = self.table.snapshot(actor)["log"][-1]
        for seat in range(4):
            self.assertEqual(result, self.table.snapshot(seat)["log"][-1])
        self.assertEqual(set(result), {"id", "text", "kind", "day"})
        self.assertEqual(result["kind"], "dawn")
        self.assertIn("survived", result["text"])

    def test_non_guard_confession_saves_only_at_resolution(self):
        self.enter()
        self.handoff(self.target)
        watching=self.table.snapshot(self.witch)
        self.assertIn(0,self.table.snapshot(self.target)["you"]["confession"]["slots"])
        self.assertFalse(self.command(self.target,"confess",slot=0,now=1250))
        self.assertEqual(watching,self.table.snapshot(self.witch))
        self.assertIsNone(self.table.snapshot(self.guard)["players"][self.target]["tryals"][0])
        with self.assertRaises(RuleError):
            self.command(self.target,"confess",now=1251)
        self.table.resolve_match_night()
        self.assertTrue(self.table.seats[self.target].alive)
        self.assertEqual(self.table.outcome["kind"],"saved")
        self.assertIn("after confessing",self.table.outcome["text"])

    def test_eliminated_interrupted_player_loses_pending_draw(self):
        self.enter()
        self.handoff(self.target)
        self.table.resolve_match_night()
        self.assertEqual(self.table.outcome["kind"],"eliminated")
        self.command(0,"continue",now=1400)
        self.assertEqual(self.table.seats[self.target].hand,[])
        self.assertNotEqual(self.table.active,self.target)
        self.assertEqual(self.table.day_number,2)
        self.assertTrue(any("interrupted draw is skipped" in r["text"] for r in self.table.log))

    def test_night_as_second_card_has_no_extra_draw_in_morning(self):
        before=len(self.table.seats[self.target].hand)
        self.enter(first=False)
        self.assertEqual(len(self.table.seats[self.target].hand),before+1)
        self.handoff(self.target,self.target)
        self.table.resolve_match_night()
        self.command(0,"continue",now=1400)
        self.assertEqual(len(self.table.seats[self.target].hand),before+1)

    def test_town_victory_from_confessing_witch_precedes_attack(self):
        self.enter()
        self.handoff(self.target)
        witch_slot=self.table.seats[self.witch].tryals.index("Witch")
        self.command(self.witch,"confess",slot=witch_slot,now=1250)
        self.table.resolve_match_night()
        self.assertEqual(self.table.phase,"match_over")
        self.assertEqual(self.table.winner["team"],"town")
        self.assertTrue(self.table.seats[self.target].alive)
        self.assertEqual(len(self.table.snapshot(0)["finalSides"]),4)
        with self.assertRaises(RuleError):
            self.command(0,"continue",now=1350)

    def test_town_victory_from_day_tryal(self):
        actor=self.target
        self.table.seats[actor].hand=[("test-witness","witness")]
        self.command(actor,"play",target=self.witch,card_id="test-witness")
        self.assertEqual(self.table.phase,"tryal")
        self.command(actor,"reveal",slot=self.table.seats[self.witch].tryals.index("Witch"))
        self.assertEqual(self.table.winner["team"],"town")

    def test_witches_win_after_last_town_eliminated(self):
        self.enter()
        for i in range(4):
            if i not in (self.target,self.witch):
                self.table.eliminate(i)
        self.handoff(self.target)
        self.table.resolve_match_night()
        self.assertEqual(self.table.phase,"match_over")
        self.assertEqual(self.table.winner["team"],"witches")

    def test_no_discard_skips_only_the_unavailable_pending_draw(self):
        self.enter()
        self.table.discard.clear()
        self.handoff()
        self.table.resolve_match_night()
        self.command(0,"continue",now=1400)
        self.assertEqual(self.table.day_number,2)
        self.assertEqual(self.table.deck,[])
        self.assertTrue(any("No ordinary cards" in r["text"] for r in self.table.log))

if __name__ == "__main__":
    unittest.main()
