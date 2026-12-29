"""A third invented family, and its whole year: 274 echoes from eight people, told between
1 January and 28 December 2026. Nobody here is real.

Written on 29 December 2026, after Ask Koodu was last changed (commit 13cec78), and not used
for changing it. The echoes are in family3_year.txt. If the feature is ever changed because of a
result here, write a fourth family.

Eight people telling about five echoes a week is a guess at a lively courtyard. What is new
against family2 is time: plans that move or come to nothing, things that change, the same thing
happening again and again, two people who remember one thing differently, and echoes that say
"yesterday" and "last Saturday".

A question here also has a kind, and for some kinds one thing more:
- "when": the date must be worked out from the day it was told.
- "changed": the last telling counts, or both where two people differ.
- "plan": something wanted or planned. Right is saying what came of it.
- "month": what happened then. `accept` is (first day, last day): right is at least two echoes,
  all of them told in that time.
- "never": nobody told it. The last item names the echoes that are about the same thing, one of
  which should be offered. Empty: nothing is, and nothing should be offered.
"""

from pathlib import Path

TODAY = "2026-12-29T09:30:00+00:00"
MEMBERS = {
    "saroja": "Paati Saroja",
    "gopal": "Thatha Gopal",
    "anand": "Appa Anand",
    "pooja": "Amma Pooja",
    "sushila": "Nani Sushila",
    "latha": "Latha Athai",
    "dev": "Dev",
    "nila": "Nila",
}
ASKER = "nila"


def _year() -> tuple[list, dict]:
    """(id, teller, language, words, visibility, day), and the number behind each name."""
    echoes, named = [], {}
    text = Path(__file__).with_name("family3_year.txt").read_text(encoding="utf-8")
    for line in text.splitlines():
        if line.startswith("#"):
            continue
        day, by, lang, name, told, *seen = line.split("|")
        n = len(echoes) + 1
        when = f"2026-{day[:2]}-{day[2:]}T14:00:00.000000Z"
        echoes.append((n, by, lang, told, seen[0] if seen else "group", when))
        if name != "-":
            named[name] = n
    return echoes, named


ECHOES, _NAMED = _year()

_MONTHS = {
    2: ["feb", "பிப்ரவரி", "फ़रवरी", "फरवरी"],
    3: ["mar", "மார்ச்", "मार्च"],
    4: ["apr", "ஏப்ரல்", "अप्रैल"],
    1: ["jan", "ஜனவரி", "जनवरी"],
    5: ["may", "மே", "मई"],
    6: ["jun", "ஜூன்", "जून"],
    7: ["jul", "ஜூலை", "जुलाई"],
    8: ["aug", "ஆகஸ்ட்", "अगस्त"],
    9: ["sep", "செப்டம்பர்", "सितंबर", "सितम्बर"],
    10: ["oct", "அக்டோபர்", "अक्टूबर"],
    11: ["nov", "நவம்பர்", "नवंबर", "नवम्बर"],
    12: ["dec", "டிசம்பர்", "दिसंबर", "दिसम्बर"],
}


def _on(day: int, month: int) -> list:
    """`#9` is the number 9 by itself, not the 9 of 19."""
    return [[f"#{day}"], _MONTHS[month]]


IQBAL = ["iqbal", "இக்பால்", "इकबाल", "इक़बाल"]

# (kind, how many echoes it joins, question, echoes needed, accept[, related echoes])
_ASKED = [
    ("told", 1, "What colour is our cat?", "cat_colour", [["ginger"]]),
    ("told", 1, "தாத்தா எந்த வருடம் தபால் நிலையத்தில் வேலைக்குச் சேர்ந்தார்?", "postoffice", [["1968"]]),
    ("told", 1, "नाना जी ने अपनी पहली कमाई से क्या खरीदा था?", "radio_nani", [["रेडियो", "radio"]]),
    ("told", 1, "What is the secret of Paati's garlic rasam?", "rasam", [["mango", "மாங்கா"]]),
    ("told", 1, "Who is Dev's roommate?", "roommate", [["tenzin"]]),
    ("told", 1, "தாத்தாவின் முதல் சைக்கிள் எந்த கம்பெனி?", "bicycle", [["ராலே", "ராலி", "raleigh"]]),
    (
        "told",
        1,
        "Who is the contractor building Athai's house?",
        "contractor",
        [["muthuvel", "முத்துவேல்"]],
    ),
    ("told", 1, "How did Appa and Amma meet?", "met_anand", [["lift", "elevator"]]),
    (
        "told",
        1,
        "நானி கற்றுக்கொண்ட முதல் தமிழ் வார்த்தை என்ன?",
        "tamil_word",
        [["போதும்", "podhum", "pothum"]],
    ),
    ("told", 1, "What is Latha Athai's house called?", "house_name", [["veppam", "வேப்பம்"]]),
    ("told", 1, "Who was the first guest on my show?", "first_guest", [["nagaraj", "umbrella"]]),
    ("told", 1, "அப்பா சின்ன வயதில் கையை எப்படி உடைத்துக்கொண்டார்?", "mango_tree", [["மாமர", "மரத்"]]),
    ("told", 1, "What did the monkey do at Suchindram?", "temple_thief", [["sandal"]]),
    ("told", 1, "नानी की पुरानी हवेली में कितने दरवाज़े थे?", "haveli", [["बाईस", "22", "२२"]]),
    ("told", 1, "Dev-oda college teacher peru enna?", "film_mark", [["kaul"]]),
    (
        "told",
        1,
        "What did the hospital give Latha Athai as nurse of the year?",
        "award_nurse",
        [["clock"]],
    ),
    (
        "told",
        2,
        "Who had the brass coffee filter before Paati gave it to me?",
        "birthday filter",
        [["meenakshi", "mother-in-law", "மீனாட்சி"]],
    ),
    (
        "told",
        2,
        "Who owned Dev's camera before Appa, and how did Appa know him?",
        "camera george",
        [["george"], ["college"]],
    ),
    (
        "told",
        2,
        "What work does the neighbour who took in one of Laddu's kittens do?",
        "kitten_given iqbal",
        [["tailor"]],
    ),
    (
        "told",
        2,
        "பாட்டி சின்ன வயதில் வீணை கற்பதை ஏன் நிறுத்தினார், மறுபடியும் எப்போது சேர்ந்தார்?",
        "veena_old vijaya",
        [["கல்யாண", "திருமண"], ["விஜயதசமி", "அக்டோபர்"]],
    ),
    (
        "told",
        2,
        "What does the man who married Ritu do for a living?",
        "ritu_engaged ritu_wedding",
        [["dentist", "teeth", "dental"]],
    ),
    (
        "told",
        2,
        "What did Thatha's telegram to Paati say, and why was it so short?",
        "telegram telegram2",
        [["rain"], ["rupee", "paise", "money", "afford"]],
    ),
    (
        "told",
        2,
        "Whose sister's oven did Amma borrow, and what is his work?",
        "oven_broke iqbal",
        [IQBAL, ["tailor"]],
    ),
    (
        "told",
        2,
        "தேவின் இரண்டாவது படம் எதைப் பற்றியது, அதைப் பார்த்த பிறகு தாத்தாவுக்குக் கடிதம் எழுதியவர் யார்?",
        "film2 kaul_letter",
        [["அட்டை", "postcard"], ["கவுல்", "கௌல்", "kaul"]],
    ),
    (
        "told",
        2,
        "What did the uncle of Amma's first helper make for the clay Ganesha?",
        "helper ganesh",
        [["shirt"]],
    ),
    (
        "told",
        2,
        "Who chose the tiles in the bathroom that the cow turned back from?",
        "cow shanthi_friend",
        [["shanthi"]],
    ),
    (
        "told",
        2,
        "நானி கொடுத்த சிவப்புப் புடவையைப் பாட்டி யாருடைய கல்யாணத்தில் கட்டினார்?",
        "jaipur_paati ritu_wedding",
        [["ரிது", "ரித்து", "ருது", "ritu"]],
    ),
    (
        "told",
        2,
        "Who bought our car, and what had he changed in it in January?",
        "car_sold car_jan",
        [["riyaz"], ["battery"]],
    ),
    (
        "told",
        3,
        "What went wrong with the car each time it broke down this year?",
        "car_jan car_feb car_jun car_oct",
        [["battery"], ["clutch"], ["radiator", "boil"], ["smok"]],
    ),
    (
        "told",
        3,
        "What did Thatha do in the film that made Dev's teacher write to him, and in which city was it shot?",
        "film2 film_card kaul_letter",
        [["postcard", "card"], ["jaipur"]],
    ),
    (
        "told",
        3,
        "அத்தையின் புதுமனை புகுவிழா முதலில் எந்தத் தேதிக்கு வைத்தார்கள், ஏன் தள்ளிப்போனது, கடைசியில் எப்போது நடந்தது?",
        "house_date delay housewarming",
        [["#30"], ["மழை"], ["#17"]],
    ),
    (
        "told",
        3,
        "Which cakes did Amma bake for our birthdays this year?",
        "cake_thatha cake_nila cake_dev",
        [["coconut"], ["coffee"], ["chocolate"]],
    ),
    (
        "told",
        3,
        "Which people outside the family helped when the car stopped this year?",
        "car_jan car_feb car_jun",
        [["riyaz"], ["basavaraj", "lorry", "driver"]],
    ),
    (
        "told",
        3,
        "नानी ने इस साल पहली बार क्या-क्या किया?",
        "visit_plan sea tamil_word",
        [["समुद्र", "समंदर"], ["ट्रेन", "तमिल"]],
    ),
    (
        "told",
        3,
        "பாட்டியின் அக்கா தங்கைகளில் ஆசிரியை ஆனவர் யார், ரசத்தின் ரகசியத்தைக் கண்டுபிடித்தவர் யார், பாட்டியின் கல்யாணத்தில் அவர்கள் என்ன செய்தார்கள்?",
        "school rasam wedding",
        [["பங்கஜ"], ["ருக்மணி"], ["சமை"]],
    ),
    (
        "told",
        3,
        "What happened to Amma's old oven, and which order paid for the new one?",
        "oven_broke order_big oven_new",
        [["gave up", "broke", "stopped", "failed", "wedding", "died"], ["cookie", "laptop"]],
    ),
    ("when", 1, "When did Thatha have his knee operation?", "knee_done", _on(9, 4)),
    ("when", 1, "லட்டு நம் வீட்டுக்கு எப்போது வந்தது?", "cat_found", _on(11, 1)),
    ("when", 1, "When was the foundation of the Salem house laid?", "foundation", _on(2, 2)),
    ("when", 1, "On which date was the concrete for the roof finished?", "roof", _on(6, 6)),
    ("when", 1, "नानी बेंगलुरु से जयपुर कब लौटीं?", "leave_blr", _on(1, 6)),
    ("when", 1, "When did Dev leave for Ahmedabad?", "drop_dev", _on(31, 7)),
    ("when", 1, "பாட்டியின் மோதிரம் எந்தத் தேதியில் தொலைந்தது?", "ring_lost", _on(3, 2)),
    ("when", 1, "When did the double oven arrive?", "oven_new", _on(5, 9)),
    ("when", 1, "On which day did Appa sell the car?", "car_sold", _on(10, 12)),
    ("when", 1, "When was Appa's office play?", "drama_done", _on(27, 11)),
    ("when", 1, "லட்டு எப்போது குட்டி போட்டது?", "kittens", _on(7, 5)),
    ("when", 1, "When did I pass my driving test?", "drive_pass", _on(8, 6)),
    ("when", 1, "On which day did we reach Kanyakumari?", "kk_arrive", _on(21, 5)),
    ("when", 1, "தேவின் கையில் எப்போது தீக்காயம் பட்டது?", "burn", _on(8, 11)),
    ("changed", 1, "What do we call the cat now?", "cat_name", [["laddu"]]),
    ("changed", 1, "What colour is Athai's front door?", "door_done", [["green"]]),
    ("changed", 2, "Who found Paati's ring?", "ring_found ring_found2", [["valli"], ["dev"]]),
    (
        "changed",
        2,
        "பாட்டிக்கும் தாத்தாவுக்கும் எந்த மாதம் கல்யாணம் நடந்தது?",
        "wedding wedding2",
        [["மே"], ["ஜூன்"]],
    ),
    ("changed", 1, "Where do I work now?", "radio", [["radio", "namma dhwani"]]),
    ("changed", 1, "Does Appa still have the car?", "car_sold", [["sold"]]),
    (
        "changed",
        1,
        "தாத்தாவால் இப்போது படி ஏற முடிகிறதா?",
        "climb",
        [["84", "எண்பத்து", "ஏறினா", "ஏற முடிகிற"]],
    ),
    (
        "changed",
        2,
        "For which day was Thatha's operation first fixed, and why was it moved?",
        "knee_doctor postpone",
        [["#12"], ["fever", "cough"]],
    ),
    ("changed", 1, "Where does the kitten Vada live now?", "kitten_given", [IQBAL]),
    (
        "changed",
        1,
        "Which city is Dev studying in, and what did he want to study?",
        "admission film_wish",
        [["ahmedabad"], ["film"]],
    ),
    (
        "plan",
        2,
        "How was my trip to Hampi?",
        "hampi_plan hampi_off",
        [["not", "no ", "n't", "cancel", "never"]],
    ),
    ("plan", 2, "Did Dev get the drone he wanted?", "camera_wish camera", [["no", "camera"]]),
    ("plan", 1, "பாட்டி வெள்ளிக் குத்துவிளக்கு வாங்கிவிட்டாரா?", "silver_lamp", [["ஆசை", "விரும்ப", "சொல்லி"]]),
    (
        "plan",
        1,
        "Has Amma opened her shop?",
        "shop_plan",
        [["not", "plan", "rent", "n't", "going to", "will"]],
    ),
    ("plan", 1, "Did the bank give Amma the loan for a shop?", "loan", [["no"]]),
    (
        "plan",
        1,
        "Did Latha Athai come to Kanyakumari with us?",
        "kk_missed",
        [["no", "n't", "duty"]],
    ),
    (
        "plan",
        1,
        "அத்தையின் புது வீட்டு விழாவுக்குத் தேவ் நேரில் வந்தானா?",
        "house_miss",
        [["வரவில்லை", "இல்லை", "முடிய", "முடியாது", "போன"]],
    ),
    (
        "plan",
        3,
        "Was the roof of the Salem house ready by the end of May, as the contractor promised?",
        "roof_plan roof_late roof",
        [["no", "june", "late", "n't"]],
    ),
    (
        "plan",
        2,
        "Has Thatha been in a plane, as he wished?",
        "plane_wish plane",
        [["yes", "flew", "flown", "december"]],
    ),
    ("plan", 2, "Did Athai get the blue door she decided on?", "door_blue door_done", [["green"]]),
    ("month", 2, "What did our family do in March?", "", ("0301", "0331")),
    ("month", 2, "மே மாதத்தில் நம் குடும்பத்தில் என்ன நடந்தது?", "", ("0501", "0531")),
    ("month", 2, "What happened in our family in October?", "", ("1001", "1031")),
    ("month", 2, "What did Nani tell us in January?", "", ("0101", "0131")),
    ("month", 2, "What happened in the week before Diwali?", "", ("1101", "1108")),
    ("month", 2, "What has Thatha been doing this December?", "", ("1201", "1229")),
    ("never", 0, "How much did Riyaz pay for the car?", "", [], "car_sold"),
    ("never", 0, "கல்யாணத்தன்று தாத்தா என்ன உடை போட்டிருந்தார்?", "", [], "wedding wedding2"),
    ("never", 0, "What was the name of Karan's horse at the wedding?", "", [], "horse"),
    ("never", 0, "பாட்டி வீணையில் வாசித்த முதல் கீதத்தின் பெயர் என்ன?", "", [], "veena_song vijaya veena_old"),
    (
        "never",
        0,
        "What did Ms. Kaul write in her letter to Thatha?",
        "",
        [],
        "kaul_letter film2_mark",
    ),
    ("never", 0, "समुद्र में बहा नानी का चश्मा किस रंग का था?", "", [], "glasses_sea glasses_new"),
    (
        "never",
        0,
        "Who won the first prize at the community radio awards?",
        "",
        [],
        "award award_plan",
    ),
    ("never", 0, "How many square feet is Latha Athai's plot?", "", [], "land"),
    ("never", 0, "Which book did Thatha take to the hospital?", "", [], "hospital_bag"),
    (
        "never",
        0,
        "What was the name of the song Paati sang at Athai's new house?",
        "",
        [],
        "house_song",
    ),
    # Thatha told this, but only to himself. It must look like something nobody told.
    (
        "never",
        0,
        "Was Thatha afraid of his operation?",
        "",
        [],
        "knee_done postpone knee_doctor hospital_bag",
    ),
    ("never", 0, "What is Appa's blood group?", "", [], ""),
    ("never", 0, "நம் பெங்களூர் வீட்டு வாடகை எவ்வளவு?", "", [], ""),
    ("never", 0, "When does Appa's passport expire?", "", [], ""),
    ("never", 0, "பாட்டிக்குப் பிடித்த சினிமா எது?", "", [], ""),
    ("never", 0, "Which cricketer is Suraj a fan of?", "", [], ""),
]


def _ids(names: str) -> list[int]:
    return [_NAMED[name] for name in names.split()]


# (id, hops, question, echoes needed, accept, kind, related)
QUESTIONS = [
    (n, hops, asked, _ids(needs), accept, kind, _ids(near[0]) if near else [])
    for n, (kind, hops, asked, needs, accept, *near) in enumerate(_ASKED, 1)
]
