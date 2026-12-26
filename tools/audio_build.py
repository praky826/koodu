"""Make the fixed audio once: the puppet's questions and the story questions, in the
languages that have a voice (SPEC Budget, `fixed_audio`).

    uv run python tools/audio_build.py          # print what it would cost
    uv run python tools/audio_build.py --yes    # spend it (needs SARVAM_MODE=live)

The files go to KOODU_DATA/audio/lines/<language>/<line>.wav, where the app reads them,
so run it where that folder is the app's. A line already made is not paid for again. A
language whose catalogue does not have a line yet is left out.
"""

from __future__ import annotations

import argparse
import asyncio
import shutil
import sys

from koodu import ai, config, db, i18n
from koodu.ai.spend import PRICES, RUPEE
from koodu.languages import LANGUAGES


def lines() -> list[tuple[str, str, str]]:
    """(language, line, words)."""
    keys = [k for k in i18n.english() if k.startswith(("setup.q_", "question."))]
    return [
        (code, key, i18n.text(code, key))
        for code, language in LANGUAGES.items()
        if language.set == "A"
        for key in keys
        if code == "en" or key in i18n.catalogue(code)
    ]


async def build(todo: list[tuple[str, str, str]]) -> int:
    data = config.settings().data
    failed = 0
    for code, key, words in todo:
        result = await ai.speak(words, code, "fixed_audio", ai.Ctx("fixed_audio"))
        if result.value is None:
            failed += 1
            continue
        target = data / "audio" / "lines" / code / f"{key}.wav"
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(data / result.value, target)
    print(f"{len(todo) - failed} of {len(todo)} lines ready, {failed} failed")
    return 1 if failed else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--yes", action="store_true", help="spend the money")
    args = parser.parse_args()
    todo = lines()
    rupees = sum(len(words) for _, _, words in todo) * PRICES["tts"] / RUPEE
    languages = len({code for code, _, _ in todo})
    print(f"{len(todo)} lines in {languages} languages, at most ₹{rupees:.2f}")
    if not args.yes:
        print("Nothing was spent or written. Run again with --yes to build.")
        return 0
    if config.settings().sarvam_mode != "live":
        print("--yes needs SARVAM_MODE=live: there is no fake audio.", file=sys.stderr)
        return 1
    db.init()
    return asyncio.run(build(todo))


if __name__ == "__main__":
    sys.exit(main())
