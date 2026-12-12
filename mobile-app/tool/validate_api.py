"""Validate the public HTTPS base address before building a staging artifact."""
import base64
import ipaddress
import os
import re
import sys
from urllib.parse import urlsplit


def validate(value):
    if not re.fullmatch(r"https://[A-Za-z0-9.-]+(?::[0-9]+)?(?:/[\w.-]+)*/?", value, re.ASCII):
        raise ValueError()
    url = urlsplit(value)
    host = url.hostname or ""
    if url.port == 0 or "." not in host or host.endswith((".localhost", ".local", ".internal")):
        raise ValueError()
    if any(part in (".", "..") for part in url.path.split("/")):
        raise ValueError()
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        label = r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
        if (len(host) > 253 or not all(re.fullmatch(label, s) for s in host.split("."))
                or not re.fullmatch("[a-z]{2,63}", host.split(".")[-1])):
            raise ValueError() from None
    else:
        if not address.is_global or address.is_multicast:
            raise ValueError()


def main():
    if "--xcode" in sys.argv:
        if os.environ.get("CONFIGURATION", "").lower().startswith("debug"):
            return
        defines = [base64.b64decode(item, validate=True).decode()
                   for item in os.environ.get("DART_DEFINES", "").split(",")]
        values = [d.partition("=")[2] for d in defines if d.startswith("API_BASE_URL=")]
        if len(values) != 1:
            raise ValueError()
        validate(values[0])
    else:
        validate(os.environ.get("API_BASE_URL", ""))


if __name__ == "__main__":
    try:
        main()
    except ValueError:
        sys.exit("Configure API_BASE_URL com HTTPS externo, sem credenciais ou parâmetros.")
