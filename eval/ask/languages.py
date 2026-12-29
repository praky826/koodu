"""One small invented family in each of eight languages: five echoes and five questions each.
A smoke test that asking works in a language, not a measure of how well. Tamil, Hindi and
English have the three bigger families. Nobody here is real.

    uv run python eval/ask/languages.py [code ...] --yes     # about ₹1 a language

Meera asks. Suresh is her father, Kamala her grandmother and Ravi her mother's brother; she has
said so in the app, and calls them by the words below."""

import asyncio
import os
import sys
import tempfile
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))

from koodu import ai, clock, config, db  # noqa: E402
from koodu.ai import words  # noqa: E402
from koodu.features.ask import agent, index  # noqa: E402
from koodu.features.ask.graph import Graph  # noqa: E402

TODAY = "2026-12-29T09:30:00+00:00"
TELLERS = ("suresh", "kamala", "ravi", "meera", "suresh")
DAYS = ("03-08", "03-21", "05-10", "03-28", "07-02")
# {language: (what she calls father, grandmother, uncle; the echoes; the questions)}
# The questions: when did Appa buy it, who repaired it, what happened in March, what did it cost
# (nobody told), what did my grandmother plant.
FAMILIES = {
    "te": (
        ("నాన్న", "అమ్మమ్మ", "మామయ్య"),
        (
            "ఈరోజు నేను నీలం రంగు స్కూటర్ కొన్నాను.",
            "నిన్న మేము ఇంటి వెనుక మామిడి మొక్క నాటాము.",
            "నేను మైసూరులో నా టీ దుకాణం తెరిచాను.",
            "అమ్మమ్మ నాకు లడ్డూ చేయడం నేర్పింది.",
            "వర్షంలో స్కూటర్ ఆగిపోయింది. రవి దాన్ని బాగు చేశాడు.",
        ),
        (
            "నాన్న స్కూటర్ ఎప్పుడు కొన్నారు?",
            "స్కూటర్‌ను ఎవరు బాగు చేశారు?",
            "మార్చి నెలలో మన కుటుంబంలో ఏం జరిగింది?",
            "స్కూటర్ ధర ఎంత?",
            "మా అమ్మమ్మ ఏ మొక్క నాటింది?",
        ),
        ("8", "రవి", "మామిడి"),
    ),
    "kn": (
        ("ಅಪ್ಪ", "ಅಜ್ಜಿ", "ಮಾವ"),
        (
            "ಇವತ್ತು ನಾನು ನೀಲಿ ಸ್ಕೂಟರ್ ಕೊಂಡೆ.",
            "ನಿನ್ನೆ ನಾವು ಮನೆಯ ಹಿಂದೆ ಮಾವಿನ ಗಿಡ ನೆಟ್ಟೆವು.",
            "ನಾನು ಮೈಸೂರಿನಲ್ಲಿ ನನ್ನ ಚಹಾ ಅಂಗಡಿ ತೆರೆದೆ.",
            "ಅಜ್ಜಿ ನನಗೆ ಲಡ್ಡು ಮಾಡುವುದನ್ನು ಕಲಿಸಿದರು.",
            "ಮಳೆಯಲ್ಲಿ ಸ್ಕೂಟರ್ ನಿಂತುಹೋಯಿತು. ರವಿ ಅದನ್ನು ಸರಿ ಮಾಡಿದ.",
        ),
        (
            "ಅಪ್ಪ ಸ್ಕೂಟರ್ ಯಾವಾಗ ಕೊಂಡರು?",
            "ಸ್ಕೂಟರ್ ಅನ್ನು ಯಾರು ಸರಿ ಮಾಡಿದರು?",
            "ಮಾರ್ಚ್ ತಿಂಗಳಲ್ಲಿ ನಮ್ಮ ಕುಟುಂಬದಲ್ಲಿ ಏನಾಯಿತು?",
            "ಸ್ಕೂಟರ್ ಬೆಲೆ ಎಷ್ಟು?",
            "ನನ್ನ ಅಜ್ಜಿ ಯಾವ ಗಿಡ ನೆಟ್ಟರು?",
        ),
        ("8", "ರವಿ", "ಮಾವಿನ"),
    ),
    "ml": (
        ("അച്ഛൻ", "അമ്മമ്മ", "അമ്മാവൻ"),
        (
            "ഇന്ന് ഞാൻ ഒരു നീല സ്കൂട്ടർ വാങ്ങി.",
            "ഇന്നലെ ഞങ്ങൾ വീടിന്റെ പിന്നിൽ ഒരു മാവ് നട്ടു.",
            "ഞാൻ മൈസൂരിൽ എന്റെ ചായക്കട തുറന്നു.",
            "അമ്മമ്മ എന്നെ ലഡ്ഡു ഉണ്ടാക്കാൻ പഠിപ്പിച്ചു.",
            "മഴയത്ത് സ്കൂട്ടർ നിന്നുപോയി. രവി അത് നന്നാക്കി.",
        ),
        (
            "അച്ഛൻ എപ്പോഴാണ് സ്കൂട്ടർ വാങ്ങിയത്?",
            "സ്കൂട്ടർ ആരാണ് നന്നാക്കിയത്?",
            "മാർച്ച് മാസത്തിൽ നമ്മുടെ കുടുംബത്തിൽ എന്താണ് നടന്നത്?",
            "സ്കൂട്ടറിന് എത്ര രൂപയായി?",
            "എന്റെ അമ്മമ്മ എന്ത് മരമാണ് നട്ടത്?",
        ),
        ("8", "രവി", "മാവ"),
    ),
    "bn": (
        ("বাবা", "দিদিমা", "মামা"),
        (
            "আজ আমি একটা নীল স্কুটার কিনলাম।",
            "গতকাল আমরা বাড়ির পিছনে একটা আমগাছ লাগিয়েছি।",
            "আমি মাইসোরে আমার চায়ের দোকান খুলেছি।",
            "দিদিমা আমাকে লাড্ডু বানানো শিখিয়েছেন।",
            "বৃষ্টিতে স্কুটারটা বন্ধ হয়ে গিয়েছিল। রবি সেটা সারিয়ে দিয়েছে।",
        ),
        (
            "বাবা কবে স্কুটার কিনেছিলেন?",
            "স্কুটারটা কে সারিয়েছিল?",
            "মার্চ মাসে আমাদের পরিবারে কী হয়েছিল?",
            "স্কুটারটার দাম কত ছিল?",
            "আমার দিদিমা কী গাছ লাগিয়েছিলেন?",
        ),
        ("8", "রবি", "আম"),
    ),
    "mr": (
        ("बाबा", "आजी", "मामा"),
        (
            "आज मी निळी स्कूटर विकत घेतली.",
            "काल आम्ही घरामागे आंब्याचे झाड लावले.",
            "मी म्हैसूरमध्ये माझे चहाचे दुकान उघडले.",
            "आजीने मला लाडू करायला शिकवले.",
            "पावसात स्कूटर बंद पडली. रवीने ती दुरुस्त केली.",
        ),
        (
            "बाबांनी स्कूटर कधी विकत घेतली?",
            "स्कूटर कोणी दुरुस्त केली?",
            "मार्च महिन्यात आपल्या कुटुंबात काय घडले?",
            "स्कूटरची किंमत किती होती?",
            "माझ्या आजीने कोणते झाड लावले?",
        ),
        ("8", "रवी", "आंब"),
    ),
    "gu": (
        ("પપ્પા", "નાની", "મામા"),
        (
            "આજે મેં વાદળી સ્કૂટર ખરીદ્યું.",
            "ગઈકાલે અમે ઘરની પાછળ આંબાનું ઝાડ વાવ્યું.",
            "મેં મૈસૂરમાં મારી ચાની દુકાન ખોલી.",
            "નાનીએ મને લાડુ બનાવતા શીખવ્યું.",
            "વરસાદમાં સ્કૂટર બંધ પડી ગયું. રવિએ તેને રિપેર કર્યું.",
        ),
        (
            "પપ્પાએ સ્કૂટર ક્યારે ખરીદ્યું?",
            "સ્કૂટર કોણે રિપેર કર્યું?",
            "માર્ચ મહિનામાં આપણા પરિવારમાં શું થયું?",
            "સ્કૂટરની કિંમત કેટલી હતી?",
            "મારી નાનીએ કયું ઝાડ વાવ્યું?",
        ),
        ("8", "રવિ", "આંબા"),
    ),
    "pa": (
        ("ਪਾਪਾ", "ਨਾਨੀ", "ਮਾਮਾ"),
        (
            "ਅੱਜ ਮੈਂ ਨੀਲਾ ਸਕੂਟਰ ਖਰੀਦਿਆ।",
            "ਕੱਲ੍ਹ ਅਸੀਂ ਘਰ ਦੇ ਪਿੱਛੇ ਅੰਬ ਦਾ ਰੁੱਖ ਲਾਇਆ।",
            "ਮੈਂ ਮੈਸੂਰ ਵਿੱਚ ਆਪਣੀ ਚਾਹ ਦੀ ਦੁਕਾਨ ਖੋਲ੍ਹੀ।",
            "ਨਾਨੀ ਨੇ ਮੈਨੂੰ ਲੱਡੂ ਬਣਾਉਣੇ ਸਿਖਾਏ।",
            "ਮੀਂਹ ਵਿੱਚ ਸਕੂਟਰ ਬੰਦ ਹੋ ਗਿਆ। ਰਵੀ ਨੇ ਉਸਨੂੰ ਠੀਕ ਕੀਤਾ।",
        ),
        (
            "ਪਾਪਾ ਨੇ ਸਕੂਟਰ ਕਦੋਂ ਖਰੀਦਿਆ?",
            "ਸਕੂਟਰ ਕਿਸ ਨੇ ਠੀਕ ਕੀਤਾ?",
            "ਮਾਰਚ ਮਹੀਨੇ ਵਿੱਚ ਸਾਡੇ ਪਰਿਵਾਰ ਵਿੱਚ ਕੀ ਹੋਇਆ?",
            "ਸਕੂਟਰ ਦੀ ਕੀਮਤ ਕਿੰਨੀ ਸੀ?",
            "ਮੇਰੀ ਨਾਨੀ ਨੇ ਕਿਹੜਾ ਰੁੱਖ ਲਾਇਆ?",
        ),
        ("8", "ਰਵੀ", "ਅੰਬ"),
    ),
    "od": (
        ("ବାପା", "ଆଈ", "ମାମୁଁ"),
        (
            "ଆଜି ମୁଁ ଗୋଟିଏ ନୀଳ ସ୍କୁଟର କିଣିଲି।",
            "ଗତକାଲି ଆମେ ଘର ପଛରେ ଆମ୍ବ ଗଛ ଲଗାଇଲୁ।",
            "ମୁଁ ମହୀଶୂରରେ ମୋର ଚା ଦୋକାନ ଖୋଲିଲି।",
            "ଆଈ ମୋତେ ଲଡ଼ୁ ତିଆରି କରିବା ଶିଖାଇଲେ।",
            "ବର୍ଷାରେ ସ୍କୁଟର ବନ୍ଦ ହୋଇଗଲା। ରବି ତାକୁ ସଜାଡ଼ିଦେଲା।",
        ),
        (
            "ବାପା ସ୍କୁଟର କେବେ କିଣିଥିଲେ?",
            "ସ୍କୁଟରକୁ କିଏ ସଜାଡ଼ିଥିଲା?",
            "ମାର୍ଚ୍ଚ ମାସରେ ଆମ ପରିବାରରେ କ'ଣ ହୋଇଥିଲା?",
            "ସ୍କୁଟରର ଦାମ କେତେ ଥିଲା?",
            "ମୋ ଆଈ କେଉଁ ଗଛ ଲଗାଇଥିଲେ?",
        ),
        ("8", "ରବି", "ଆମ୍ବ"),
    ),
}
RELATIONS = (("suresh", "father"), ("kamala", "grandmother"), ("ravi", "mothers_brother"))


def build(code: str) -> None:
    calls, told, *_ = FAMILIES[code]
    now = "2026-01-01T00:00:00.000000Z"
    with db.write() as conn:
        for who in ("meera", "suresh", "kamala", "ravi"):
            id = f"{code}-{who}"
            conn.execute(
                "INSERT INTO app_user(id, handle, name, created_at) VALUES (?1, ?1, ?2, ?3)",
                (id, who.title(), now),
            )
            conn.execute("INSERT INTO ask_agree(user_id, yes, at) VALUES (?, 1, ?)", (id, now))
            if who == "meera":
                conn.execute(
                    "INSERT INTO grp(id, name, type, creator_id) VALUES (?, 'G', 'family', ?)",
                    (code, id),
                )
            conn.execute("INSERT INTO member(group_id, user_id) VALUES (?, ?)", (code, id))
        for (who, kin), word in zip(RELATIONS, calls, strict=True):
            conn.execute(
                "INSERT INTO kin VALUES (?, ?, ?)", (f"{code}-meera", f"{code}-{who}", kin)
            )
            conn.execute(
                "INSERT INTO called VALUES (?, ?, ?)", (f"{code}-meera", f"{code}-{who}", word)
            )
        for n, (who, day, text) in enumerate(zip(TELLERS, DAYS, told, strict=True), 1):
            conn.execute(
                "INSERT INTO memory(id, client_id, author_id, group_id, kind, lang, text, state,"
                " visibility, created_at) VALUES (?1, ?1, ?2, ?3, 'text', ?3, ?4, 'ready',"
                " 'group', ?5)",
                (f"{code}{n}", f"{code}-{who}", code, text, f"2026-{day}T10:00:00.000000Z"),
            )


async def ask(code: str) -> None:
    questions, (day, ravi, mango) = FAMILIES[code][2], FAMILIES[code][3]
    with db.read() as conn:
        graph = Graph(conn, f"{code}-meera", code)
    letters = words.script(questions[0])
    for n, question in enumerate(questions):
        out = await agent.run(agent.Asker(graph, ai.Ctx("ask", f"{code}-meera")), question)
        said, cited = out.answer, set(out.cited)
        good = (
            day in said.translate(DIGITS) and f"{code}1" in cited,
            ravi in said,
            len(cited & {f"{code}{i}" for i in (1, 2, 4)}) >= 2,
            out.state != "found" and bool(cited & {f"{code}1", f"{code}5"}),
            mango in said,
        )[n]
        same = not said or words.script(said) == letters
        lines = [line for step in out.steps for line in step.get("lines", ())]
        print(
            code,
            n + 1,
            "OK" if good and same else "XX",
            out.state,
            "|",
            question,
            "|",
            said or lines,
            sorted(cited),
            flush=True,
        )


DIGITS = {
    ord(c): str(i % 10)
    for i, c in enumerate(
        "०१२३४५६७८९০১২৩৪৫৬৭৮৯੦੧੨੩੪੫੬੭੮੯૦૧૨૩૪૫૬૭૮૯୦୧୨୩୪୫୬୭୮୯౦౧౨౩౪౫౬౭౮౯೦೧೨೩೪೫೬೭೮೯൦൧൨൩൪൫൬൭൮൯"
    )
}


async def main(codes: list[str]) -> None:
    clock.set_test_time(datetime.fromisoformat(TODAY))
    for code in codes:
        build(code)
    await index.read_all()
    for i in range(0, len(codes), 2):
        await asyncio.gather(*map(ask, codes[i : i + 2]))
    with db.read() as conn:
        paid = conn.execute("SELECT sum(micro_inr) FROM ai_spend WHERE state != 'released'")
        print(f"₹{(paid.fetchone()[0] or 0) / 1e6:.2f}")


if __name__ == "__main__":
    chosen = [a for a in sys.argv[1:] if a in FAMILIES] or list(FAMILIES)
    if "--yes" not in sys.argv:
        sys.exit(f"About ₹{len(chosen)}. Nothing was sent. Add --yes to run it.")
    folder = tempfile.mkdtemp()
    live = {"KOODU_DATA": folder, "SARVAM_MODE": "live", "KOODU_TEST": "1"}
    os.environ |= live
    config.use(config.load(config.read_env() | live))
    db.init()
    asyncio.run(main(chosen))
