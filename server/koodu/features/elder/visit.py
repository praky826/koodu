"""The grandparent call inside a demo sandbox: the visitor answers it as the grandmother.

A sandbox never rings a phone. With live Sarvam the call is held by Koodu itself, whatever
VOICE_MODE the site has. The visitor may not know her language or have a microphone, so
the lines come in their own language too, and there are answers ready to tap.
"""

from __future__ import annotations

from koodu import ai, config, i18n
from koodu.ai import spend
from koodu.features.elder import news

CALL_COSTS = 3 * spend.RUPEE  # about what one spoken call takes

# What someone might say at each step of talk.py, in the sample grandmother's language.
ANSWERS = {
    "ta": {
        "greet": (("ஆமாம், சொல்லு.", "Yes, tell me."),),
        "message": (
            ("நேரத்துக்குச் சாப்பிடச் சொல்லு.", "Tell them to eat on time."),
            ("போட்டோ ரொம்ப நல்லா இருக்குன்னு சொல்லு.", "Tell them the photo is lovely."),
        ),
        "confirm": (("ஆமாம், அனுப்பு.", "Yes, send it."),),
        "call": (("ஆமாம், போன் பண்ணச் சொல்லு.", "Yes, ask them to phone me."), ("வேண்டாம்.", "No.")),
        "time": (("சாயங்காலம் ஏழு மணிக்கு மேல.", "After seven in the evening."),),
    }
}


def mode(user_id: str, world_id: str) -> str:
    """`models` when Sarvam is live and what is left of the budget can pay for a call."""
    if config.settings().sarvam_mode != "live":
        return "fake"
    ctx = ai.Ctx("agent", user_id, world_id)
    room = spend.hold("agent", CALL_COSTS, ctx)
    if room is None:
        return "fake"
    spend.settle(room, 0)  # only asking: the call's own requests are booked one by one
    return "models"


def answers(lang: str, step: str) -> list[dict]:
    return [{"text": text, "means": means} for text, means in ANSWERS.get(lang, {}).get(step, ())]


async def subtitles(call: dict, first: str, found, values: dict, lang: str, ctx: ai.Ctx) -> dict:
    """The lines of `call` in the visitor's language. `first`: the key of the greeting."""
    if ai._live():
        read = await ai.translate(call["news"], call["lang"], lang, "translate_user", ctx)
        told = read.value or ""
    else:
        told = await news.script(found, lang, ctx)
    return {
        "lang": lang,
        "first_message": i18n.text(lang, first, values),
        "news": told,
        "lines": {key: i18n.text(lang, f"elder.{key}", values) for key in call["lines"]},
    }
