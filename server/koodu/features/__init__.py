"""Server features, discovered at start-up so no shared file is edited (CONTRACTS 1).

A feature is a package here that exports `router` (an APIRouter whose paths are
mounted under /api, e.g. "/photos") and optionally `jobs` (see koodu.scheduler).
`notify` also exports `on_push(item_ids)`.
"""

import importlib
import pkgutil


def discover() -> list:
    return [
        importlib.import_module(f"{__name__}.{info.name}")
        for info in sorted(pkgutil.iter_modules(__path__), key=lambda i: i.name)
    ]
