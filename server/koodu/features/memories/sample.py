"""Memories for a new demo sandbox. The people and their stories are invented."""

from __future__ import annotations

from datetime import timedelta

from koodu import clock
from koodu.ids import new_id

# by, group, age in hours, language, visibility, question, title, words, summary
STORIES = [
    {
        "key": "kitchen",
        "by": "amma",
        "age": 20,
        "lang": "kn",
        "visibility": "group",
        "question": "What is a smell that takes you home?",
        "title": "ಅಜ್ಜಿಯ ಕಾಫಿ",
        "words": "ನನ್ನ ಅಮ್ಮ ಬೆಳಿಗ್ಗೆ ಐದು ಗಂಟೆಗೆ ಕಾಫಿ ಬೀಜ ಹುರಿಯುತ್ತಿದ್ದರು. ಆ ವಾಸನೆ ಬಂದರೆ"
        " ಮನೆಯವರೆಲ್ಲ ಎದ್ದುಬಿಡುತ್ತಿದ್ದೆವು. ಈಗಲೂ ಕಾಫಿ ಹುರಿಯುವ ಅಂಗಡಿ ದಾಟಿದರೆ ಒಂದು ನಿಮಿಷ ನಿಲ್ಲುತ್ತೇನೆ.",
        "summary": "",
    },
    {
        "key": "scooter",
        "by": "appa",
        "age": 52,
        "lang": "en",
        "visibility": "group",
        "question": "What was the first thing you bought with your own money?",
        "title": "A second-hand scooter",
        "words": "A second-hand scooter, light blue, and the horn only worked when it rained. I "
        "drove it home at walking speed because I was scared of scratching it. Your grandfather "
        "looked at it for a long time and then asked for a ride to the temple.",
        "summary": "Appa bought a light blue second-hand scooter and drove it home very slowly.",
    },
    {
        "key": "proud",
        "by": "amma",
        "age": 75,
        "lang": "hi",
        "visibility": "selected",
        "question": "What is one moment when you felt proud of your family?",
        "title": "पहली चिट्ठी",
        "words": "जब तुमने हॉस्टल से पहली चिट्ठी भेजी थी, मैंने उसे तीन बार पढ़ा। लिखा था कि खाना अच्छा नहीं है, "
        "लेकिन दोस्त अच्छे हैं। वह चिट्ठी आज भी मेरी अलमारी में है।",
        "summary": "",
    },
    {
        "key": "secret",
        "by": "amma",
        "age": 30,
        "lang": "en",
        "visibility": "private",
        "question": "Which choice changed the way your life went?",
        "title": "A note to myself",
        "words": "I am writing this one only for me. I almost took the job in Pune.",
        "summary": "",
    },
    {
        "key": "cricket",
        "by": "anna",
        "age": 120,
        "lang": "en",
        "visibility": "group",
        "question": "Who was the funniest person in your street?",
        "title": "The umpire uncle",
        "words": "The uncle in the corner house gave himself the job of umpire for our street "
        "cricket. He gave everybody out, including the bowler, whenever his tea was ready.",
        "summary": "",
    },
]
REPLY = {
    "to": "scooter",
    "by": "amma",
    "age": 50,
    "words": "He has left out that it stopped halfway and we both walked.",
}


def seed(conn, demo) -> None:
    group = demo.groups["family"]
    ids: dict[str, str] = {}

    def add(item: dict, visibility: str, reply_to: str | None = None) -> str | None:
        author = demo.people.get(item["by"])
        if author not in group["members"]:
            return None
        id = new_id()
        conn.execute(
            "INSERT INTO memory(id, client_id, author_id, group_id, reply_to, kind, question,"
            " lang, text, title, summary, source, state, visibility, created_at)"
            " VALUES (?, ?, ?, ?, ?, 'text', ?, ?, ?, ?, ?, ?, 'ready', ?, ?)",
            (
                id,
                id,
                author,
                group["id"],
                reply_to,
                item.get("question", ""),
                item.get("lang", "en"),
                item["words"],
                item.get("title", ""),
                item.get("summary", ""),
                "fake" if item.get("summary") else "own",
                visibility,
                clock.iso(demo.now - timedelta(hours=item["age"])),
            ),
        )
        return id

    for item in sorted(STORIES, key=lambda s: -s["age"]):
        id = add(item, item["visibility"])
        if id is None:
            continue
        ids[item["key"]] = id
        if item["visibility"] == "selected":
            conn.execute(
                "INSERT INTO memory_to(memory_id, user_id) VALUES (?, ?)", (id, demo.guest)
            )
        if item["visibility"] == "group":
            at = demo.now - timedelta(hours=item["age"])
            tz = conn.execute("SELECT tz FROM grp WHERE id = ?", (group["id"],)).fetchone()["tz"]
            conn.execute(
                "INSERT INTO event(group_id, kind, actor_id, ref_id, n, local_date, created_at)"
                " VALUES (?, 'memory', ?, ?, 1, ?, ?)",
                (
                    group["id"],
                    demo.people[item["by"]],
                    id,
                    at.astimezone(clock.ZoneInfo(tz)).date().isoformat(),
                    clock.iso(at),
                ),
            )
    if REPLY["to"] in ids:
        add(REPLY, "group", ids[REPLY["to"]])
