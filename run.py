from __future__ import annotations

import argparse
import threading
import time
import webbrowser

import uvicorn

from backend.config import DEFAULT_HOST, DEFAULT_PORT


def main() -> None:
    parser = argparse.ArgumentParser(description="Radar de Empleos · Zona Noroeste")
    parser.add_argument("--host", default=DEFAULT_HOST)
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("--no-browser", action="store_true", help="No abrir el navegador automáticamente")
    args = parser.parse_args()

    url = f"http://{args.host}:{args.port}"
    print(f"\n  Radar de Empleos · San Miguel, Bella Vista y Pilar")
    print(f"  Servidor activo en: {url}\n")

    if not args.no_browser:
        def _open() -> None:
            time.sleep(1.2)
            webbrowser.open(url)
        threading.Thread(target=_open, daemon=True).start()

    uvicorn.run("backend.main:app", host=args.host, port=args.port, log_level="info")


if __name__ == "__main__":
    main()
