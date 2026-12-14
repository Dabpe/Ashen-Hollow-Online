"""Test-only HTTPS wrapper; the public container does not include this file."""
import os
import subprocess
import tempfile

import uvicorn

PORT = 8012
os.environ["ASHEN_MODE"] = "friends"
os.environ["ASHEN_PUBLIC_ORIGIN"] = f"https://127.0.0.1:{PORT}"
os.environ["ASHEN_PLAYTEST_KEY"] = "test-only-playtest-key-change-before-use"

if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        key = f"{directory}/key.pem"
        cert = f"{directory}/cert.pem"
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes",
                        "-keyout", key, "-out", cert, "-days", "1", "-subj", "/CN=127.0.0.1",
                        "-addext", "subjectAltName=IP:127.0.0.1"], check=True, capture_output=True)
        uvicorn.run("backend.tests.browser_server:app", host="127.0.0.1", port=PORT,
                    ssl_keyfile=key, ssl_certfile=cert, workers=1)
