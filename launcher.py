"""Launch the local application quietly and open its browser entry."""
from __future__ import annotations
import json
import os
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
URL = "http://127.0.0.1:8765"


def healthy():
    try:
        with urllib.request.urlopen(URL + "/api/health", timeout=1) as response:
            result = json.load(response)
        return result.get("app") == "知间" and result.get("status") == "ok"
    except Exception:
        return False


def main():
    if not (ROOT / "dist" / "index.html").exists():
        raise RuntimeError("Build the frontend first: npm run build")
    if not healthy():
        data = ROOT / "data"
        data.mkdir(exist_ok=True)
        environment = {**os.environ, "PYTHONUTF8": "1"}
        with (data / "server.log").open("a", encoding="utf-8") as output, (data / "server-error.log").open("a", encoding="utf-8") as error:
            process = subprocess.Popen(
                [sys.executable, str(ROOT / "backend" / "server.py")],
                cwd=ROOT, env=environment, stdout=output, stderr=error,
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
            )
        for _ in range(40):
            if healthy():
                break
            if process.poll() is not None:
                raise RuntimeError("Server could not start. See data/server-error.log")
            time.sleep(0.25)
        else:
            raise RuntimeError("Server startup timed out. See data/server-error.log")
    print("Knowledge library: " + URL)
    if "--no-browser" not in sys.argv:
        webbrowser.open(URL)


if __name__ == "__main__":
    main()
