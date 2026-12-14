"""Run the built Ashen Hollow client and shared game server."""
import argparse
import ipaddress
import os
from pathlib import Path
import socket
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


def wifi_address() -> str | None:
    # Ask the OS which local route it would use without sending a packet.
    # The explicit option can override VPNs or ambiguous adapter settings.
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(("192.0.2.1", 9))
            address = ipaddress.IPv4Address(probe.getsockname()[0])
            if not (address.is_unspecified or address.is_loopback or address.is_link_local):
                return str(address)
    except OSError:
        pass
    try:
        for item in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            candidate = ipaddress.IPv4Address(item[4][0])
            if not (candidate.is_unspecified or candidate.is_loopback or candidate.is_link_local):
                return str(candidate)
    except OSError:
        pass
    return None


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", default=os.getenv("PORT", "8000"), type=int)
    parser.add_argument("--wifi-address", type=ipaddress.IPv4Address, help="Override the LAN address shown in links.")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("port must be between 1 and 65535")
    if not (ROOT / "frontend" / "dist" / "index.html").is_file():
        parser.error("Build the client first: npm --prefix frontend run build")

    mode = os.getenv("ASHEN_MODE", "lan").lower()
    os.environ["ASHEN_MODE"] = mode
    if mode == "lan":
        address = str(args.wifi_address) if args.wifi_address else wifi_address()
        if address:
            os.environ.setdefault("ASHEN_LAN_ORIGIN", f"http://{address}:{args.port}")

    import uvicorn
    from backend.app.access import PlaytestAccess

    try:
        access = PlaytestAccess.from_env()
    except ValueError as exc:
        parser.error(str(exc))
    if access.required:
        print("Friends preview: use the configured HTTPS origin and invite key.", flush=True)
    else:
        print(f"This computer: http://127.0.0.1:{args.port}", flush=True)
        if access.lan_origin:
            print(f"Other devices on your Wi-Fi: {access.lan_origin}", flush=True)
        else:
            print("No Wi-Fi address detected. Look up your IPv4 address and restart with --wifi-address.", flush=True)
    uvicorn.run("backend.app.main:app", host="0.0.0.0", port=args.port, workers=1)


if __name__ == "__main__":
    main()
