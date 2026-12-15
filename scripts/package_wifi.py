"""Build a friends-on-the-same-Wi-Fi Windows kit from a clean checkout."""
import argparse
from io import BytesIO
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import tarfile
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
PREFIX = PurePosixPath("AshenHollowWiFi")
ASSETS = ("backend/__init__.py", "backend/app", "backend/requirements.txt", "game_data", "scripts/wifi_playtest")


def git(*args):
    return subprocess.check_output(("git", *args), cwd=ROOT)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Destination ZIP; won't replace an existing file.")
    args = parser.parse_args()
    dest = args.output.resolve()
    if dest.exists() or dest.suffix.lower() != ".zip":
        parser.error("Provide a new .zip destination.")
    if git("status", "--porcelain", "--untracked-files=no").strip():
        parser.error("Commit or stash tracked changes so the build can be reproduced.")
    revision = git("rev-parse", "HEAD").decode().strip()
    npm = shutil.which("npm")
    if not npm:
        parser.error("Install Node.js and npm on the build computer.")
    subprocess.run((npm, "run", "build"), cwd=ROOT / "frontend", check=True)
    dist = ROOT / "frontend" / "dist"
    if not (dist / "index.html").is_file():
        parser.error("The frontend build did not produce index.html.")
    tar = git("archive", "HEAD", "--", *ASSETS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=BytesIO(tar), mode="r:") as source, ZipFile(dest, "x", ZIP_DEFLATED) as kit:
        for member in source.getmembers():
            if not member.isfile() or PurePosixPath(member.name).name == ".gitkeep":
                continue
            name = member.name.removeprefix("scripts/wifi_playtest/")
            data = source.extractfile(member).read()
            if name.endswith(".cmd"):
                data = data.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
            kit.writestr((PREFIX / name).as_posix(), data)
        for file in sorted(dist.rglob("*")):
            if file.is_file() and not file.is_symlink():
                kit.write(file, (PREFIX / "frontend/dist" / PurePosixPath(file.relative_to(dist).as_posix())).as_posix())
        kit.writestr((PREFIX / "BUILD.txt").as_posix(),
                     f"Ashen Hollow Online: Shared Table Wi-Fi Playtest\n"
                     f"Source: https://github.com/Dabpe/Ashen-Hollow-Online/tree/{revision}\n")
    with ZipFile(dest) as kit:
        if bad := kit.testzip():
            raise RuntimeError(f"Package integrity check failed: {bad}")
    print(f"{dest}: {dest.stat().st_size:,} bytes from {revision}")


if __name__ == "__main__":
    main()
