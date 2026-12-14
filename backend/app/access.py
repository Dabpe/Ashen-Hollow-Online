"""Invite gate for a short-lived, single-instance friends playtest."""
from dataclasses import dataclass
import hashlib
import hmac
import os
import re
import time
from urllib.parse import urlsplit

COOKIE = "__Host-ashen-playtest"
MAX_AGE = 12 * 60 * 60
INVITE = re.compile(r"[A-Za-z0-9_-]{32,128}")
SIGNATURE = re.compile(r"[0-9]{1,12}\.[a-f0-9]{64}")


def checked_origin(value: str, scheme: str) -> str:
    parts = urlsplit(value.strip())
    if (parts.scheme != scheme or not parts.hostname or parts.username is not None
            or parts.password is not None or parts.query or parts.fragment or parts.path not in ("", "/")):
        raise ValueError(f"Expected an {scheme.upper()} origin, without a path or credentials.")
    # Browser Origin headers omit the default port.
    port = parts.port
    host = parts.hostname.lower()
    if ":" in host:
        host = f"[{host}]"
    if port is not None and port != (443 if scheme == "https" else 80):
        host += f":{port}"
    return f"{scheme}://{host}"


@dataclass(frozen=True)
class PlaytestAccess:
    key: str | None
    public_origin: str | None = None
    lan_origin: str | None = None

    @classmethod
    def from_env(cls) -> "PlaytestAccess":
        mode = os.getenv("ASHEN_MODE", "lan").lower()
        if mode == "lan":
            origin = os.getenv("ASHEN_LAN_ORIGIN")
            return cls(None, lan_origin=checked_origin(origin, "http") if origin else None)
        if mode != "friends":
            raise ValueError("ASHEN_MODE must be lan or friends.")
        key = os.getenv("ASHEN_PLAYTEST_KEY", "")
        if not INVITE.fullmatch(key):
            raise ValueError("Friends mode needs a randomly generated ASHEN_PLAYTEST_KEY (32–128 URL-safe characters).")
        return cls(key, checked_origin(os.getenv("ASHEN_PUBLIC_ORIGIN", ""), "https"))

    @property
    def required(self) -> bool:
        return self.key is not None

    def accepts_key(self, key: str) -> bool:
        return bool(self.key and INVITE.fullmatch(key) and hmac.compare_digest(key, self.key))

    def _signature(self, expires: int) -> str:
        assert self.key
        return hmac.new(self.key.encode("ascii"), f"ashen-playtest-v1:{expires}".encode("ascii"), hashlib.sha256).hexdigest()

    def issue(self, now: int | None = None) -> str:
        expires = (int(time.time()) if now is None else now) + MAX_AGE
        return f"{expires}.{self._signature(expires)}"

    def allowed(self, cookie: str | None, now: int | None = None) -> bool:
        if not self.required:
            return True
        if not cookie or not SIGNATURE.fullmatch(cookie):
            return False
        expiry, signature = cookie.split(".", 1)
        expires = int(expiry)
        now = int(time.time()) if now is None else now
        return now < expires <= now + MAX_AGE and hmac.compare_digest(signature, self._signature(expires))

    def socket_allowed(self, origin: str | None, cookie: str | None) -> bool:
        return not self.required or (origin == self.public_origin and self.allowed(cookie))
