"""Read the same locally published image pair as the PHP document renderers."""

import json
from pathlib import Path
import re


def document_brand(root: Path) -> tuple[Path, Path]:
    api = root / "shop-api"
    uploads = api / "uploads" / "branding"
    try:
        data = json.loads((uploads / "current.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        data = {}

    def image(slot: str) -> Path:
        version = data.get(slot) if isinstance(data, dict) else None
        if isinstance(version, str) and re.fullmatch(r"[a-f0-9]{32}", version):
            uploaded = uploads / f"{slot}-{version}.png"
            if uploaded.is_file():
                return uploaded
        for folder in ("assets", "assets/images", "website/assets"):
            default = root / folder / f"cubis-shop-{slot}.png"
            if default.is_file():
                return default
        return api / "pdf-assets" / f"cubis-shop-{slot}.jpg"

    return image("logo"), image("icon")
