"""Run the prebuilt Ashen Hollow game on your trusted home Wi-Fi only."""
import argparse
from ipaddress import IPv4Address, IPv4Network
import os
import signal
from pathlib import Path
import socket
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
HOME_NETWORKS = tuple(map(IPv4Network, ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")))


def private_ipv4(value):
    return any(IPv4Address(value) in net for net in HOME_NETWORKS)


def wifi_ipv4():
    # Select the local interface without sending any data.
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as route:
            route.connect(("192.0.2.1", 9))
            addr = route.getsockname()[0]
            if private_ipv4(addr):
                return addr
    except OSError:
        pass
    try:
        addrs = {
            item[4][0] for item in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)
            if private_ipv4(item[4][0])
        }
        if len(addrs) == 1:
            return addrs.pop()
    except OSError:
        pass
    return None


def host_python():
    if sys.version_info < (3, 12):
        raise RuntimeError("Install Python 3.12 or newer from python.org, then run this again.")
    folder = ROOT / ".venv"
    python = folder / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if not python.is_file():
        print("Preparing Python in this folder. First run only.", flush=True)
        subprocess.run([sys.executable, "-m", "venv", str(folder)], check=True)
    check = subprocess.run([str(python), "-c", "import fastapi,uvicorn,websockets"], capture_output=True)
    if check.returncode:
        print("Installing the game’s free Python dependencies. First run only.", flush=True)
        subprocess.run([str(python), "-m", "pip", "install", "-r", str(ROOT / "backend/requirements.txt")], check=True)
    return python


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--wifi-address", type=IPv4Address, help="Choose a specific private IPv4 address on this PC.")
    p.add_argument("--port", type=int, default=8000, help="Local-only TCP port (default: 8000).")
    args = p.parse_args()
    address = str(args.wifi_address) if args.wifi_address else wifi_ipv4()
    if address is None or not private_ipv4(address):
        p.error("No private IPv4 address selected. Connect to your home Wi-Fi first.")
    if not 1024 <= args.port <= 65535:
        p.error("Pick a local port from 1024 to 65535.")
    python = host_python()
    origin = f"http://{address}:{args.port}"
    env = dict(os.environ, ASHEN_MODE="lan", ASHEN_LAN_ORIGIN=origin)
    env.pop("ASHEN_PLAYTEST_KEY", None)
    env.pop("ASHEN_PUBLIC_ORIGIN", None)
    # Bind just this private address, not every adapter on the PC.
    print(f"WI-FI PLAYTEST ADDRESS: {origin}", flush=True)
    print("Open the address on this PC and devices on your trusted home Wi-Fi.", flush=True)
    print("Choose Host a table, then Copy invite link. Press Ctrl+C when finished.", flush=True)
    process = subprocess.Popen([str(python), "-m", "uvicorn", "backend.app.main:app",
                                "--host", address, "--port", str(args.port), "--workers", "1"],
                               cwd=ROOT, env=env)
    try:
        return process.wait()
    finally:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()



def stop_on_signal(*_):
    raise KeyboardInterrupt


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, stop_on_signal)
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("\nStopped the Wi-Fi playtest.")
    except (RuntimeError, OSError, subprocess.CalledProcessError) as exc:
        sys.exit(str(exc))
