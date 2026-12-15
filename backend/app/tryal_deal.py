"""Standard Tryal setup. The number of seated players selects the deal."""
import json
from dataclasses import dataclass
from pathlib import Path
from random import SystemRandom

_DATA = Path(__file__).resolve().parents[2] / "game_data" / "tryals.json"
_RNG = SystemRandom()


@dataclass(frozen=True)
class TryalSetup:
    players: int
    not_a_witch: int
    witch: int
    constable: int
    tryals_per_player: int


def _load_setups() -> dict[int, TryalSetup]:
    rows = json.loads(_DATA.read_text(encoding="utf-8"))["distribution"]
    setups = {}
    for row in rows:
        rule = TryalSetup(**row)
        if (rule.players in setups or rule.tryals_per_player <= 0
                or min(rule.not_a_witch, rule.witch, rule.constable) < 0
                or rule.not_a_witch + rule.witch + rule.constable
                != rule.players * rule.tryals_per_player):
            raise ValueError(f"Invalid Tryal setup for {rule.players} players")
        setups[rule.players] = rule
    if set(setups) != set(range(4, 13)):
        raise ValueError("Standard Tryal setup must cover 4–12 players")
    return setups


_SETUPS = _load_setups()


def setup_for(players: int) -> TryalSetup:
    """Return the published setup for a seated player count."""
    if players not in _SETUPS:
        raise ValueError("Standard Tryal setup requires 4–12 players")
    return _SETUPS[players]


def deal_tryals(players: int) -> list[list[str]]:
    """Shuffle all role cards and return a separate, equally sized hand per seat."""
    rule = setup_for(players)
    # Give each starting Witch card a different seat, then randomly deal
    # the remaining cards; Guard may share allegiance with a Witch.
    width = rule.tryals_per_player
    cards = ["Not a Witch"] * rule.not_a_witch + ["Constable"] * rule.constable
    witch_seats = set(_RNG.sample(range(players), rule.witch))
    _RNG.shuffle(cards)
    hands = []
    for seat in range(players):
        hand = ["Witch"] if seat in witch_seats else []
        hand.extend(cards.pop() for _ in range(width - len(hand)))
        _RNG.shuffle(hand)
        hands.append(hand)
    return hands
