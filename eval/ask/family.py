"""An invented family, for measuring Ask Koodu. Nobody here is real.

Mostly Tamil, some English and some Tamil in English letters, as families write. Each
question names the echoes its answer needs, so finding can be scored apart from answering.
`accept` is a list of groups: the answer must hold one spelling from every group.
"""

MEMBERS = {
    "lakshmi": "Paati Lakshmi",
    "suresh": "Appa Suresh",
    "revathi": "Amma Revathi",
    "kamala": "Kamala Athai",
    "arjun": "Arjun",
    "meera": "Meera",
}
ASKER = "arjun"

# (id, teller, language, words[, visibility])
ECHOES = [
    (1, "lakshmi", "ta", "என் கல்யாணம் 1968-ல் தஞ்சாவூரில் நடந்தது. நடராஜன் வெள்ளை வேட்டியில் ரொம்பக் கூச்சத்தோடு நின்றுகொண்டிருந்தார். மழை பெய்து பந்தல் எல்லாம் நனைந்துவிட்டது."),
    (2, "lakshmi", "ta", "கல்யாணப் பரிசாக என் அண்ணன் ராமன் சென்னையிலிருந்து ஒரு சிங்கர் தையல் இயந்திரம் வாங்கி வந்தார். ரயிலில் அதைத் தன் மடியிலேயே வைத்துக்கொண்டு வந்தாராம்."),
    (3, "lakshmi", "ta", "சுரேஷ் பள்ளிக்குப் போன முதல் நாளுக்கு நான் என் தையல் இயந்திரத்தில் அவனுக்குச் சீருடை தைத்தேன். கால்சட்டை கொஞ்சம் பெரியதாகிவிட்டது, ஆனால் அவன் கழற்றவே இல்லை."),
    (4, "suresh", "ta", "1991 வெள்ளத்தில் தண்ணீர் வீட்டுக்குள் வந்தபோது, ஜோசப் மாமா அம்மாவின் தையல் இயந்திரத்தைத் தோளில் சுமந்து மாடிக்குக் கொண்டுபோய்க் காப்பாற்றினார்."),
    (5, "lakshmi", "ta", "ஜோசப் என் கணவரின் நெருங்கிய நண்பர். இரண்டு பேரும் திருச்சி ரயில் நிலையத்தில் இருபது வருடம் ஒன்றாக வேலை பார்த்தார்கள். மதிய உணவை எப்போதும் பகிர்ந்துகொள்வார்கள்."),
    (6, "kamala", "ta", "அம்மாவின் பழைய சிங்கர் தையல் இயந்திரம் இப்போது மதுரையில் என் வீட்டில்தான் இருக்கிறது. இன்னும் நன்றாக ஓடுகிறது."),
    (7, "suresh", "en", "The first thing I bought with my own money was a light blue scooter, in 1989. Murugan, who ran the tea shop outside Trichy station, sold it to me. The horn only worked when it rained."),
    (8, "revathi", "en", "Suresh never tells the whole story of that blue scooter. It broke down near the Srirangam bridge one night and we walked for an hour, until Doctor Fathima stopped her car and gave us a lift home."),
    (9, "revathi", "ta", "மீரா 1998-ல் திருச்சியில் பிறந்தாள். அன்று இரவு முழுவதும் டாக்டர் பாத்திமா என் கையைப் பிடித்துக்கொண்டே இருந்தார்."),
    (10, "meera", "en", "I am studying medicine in Vellore because of the doctor who stayed with Amma the night I was born. I have heard that story so often that I chose the same work."),
    (11, "kamala", "ta", "எனக்குப் பாட்டுக் கற்றுக்கொடுத்தவர் சாவித்திரி டீச்சர். கும்பகோணத்தில் அவர் வீட்டுத் திண்ணையில் விடியற்காலை ஐந்து மணிக்கு வகுப்பு தொடங்கும்."),
    (12, "kamala", "ta", "1979-ல் கும்பகோணம் கோவில் திருவிழாவில்தான் நான் முதன்முதலில் மேடையில் பாடினேன். ராமன் மாமா ஹார்மோனியம் வாசித்தார். என் கால்கள் நடுங்கிக்கொண்டே இருந்தன."),
    (13, "lakshmi", "ta", "ராமனிடம் இருந்த ஹார்மோனியம் கடையில் வாங்கியது இல்லை. ஜோசப்பின் அண்ணன், ஒரு சர்ச் பாதிரியார், அதை அவருக்குப் பரிசாகக் கொடுத்தார்."),
    (14, "arjun", "en", "The old harmonium in my room has one dead key, so every song has a hole in it. Kamala Athai gave it to me when I turned ten. She said it had been Raman's."),
    (15, "suresh", "ta", "மதுரையில் கல்லூரியில் படித்தபோது குமார்தான் என் அறை நண்பன். மாதக் கடைசியில் இரண்டு பேரும் ஒரு பரோட்டாவைப் பாதியாகப் பிரித்துச் சாப்பிடுவோம்."),
    (16, "suresh", "ta", "1993-ல் குமாரின் தங்கை கல்யாணத்தில்தான் நான் ரேவதியை முதலில் பார்த்தேன். குமார்தான் எங்களை அறிமுகப்படுத்தினான்."),
    (17, "revathi", "ta", "சுரேஷை முதலில் பார்த்த அன்று, நான் அவர் சட்டை மேல் பாயசத்தைக் கொட்டிவிட்டேன். அவர் சிரித்துக்கொண்டே இன்னொரு டம்ளர் கேட்டார்."),
    (18, "revathi", "ta", "என் தங்கை வசந்தா ஊட்டியில் ஒரு தேயிலைத் தோட்டத்தில் வேலை பார்க்கிறாள். அவள் வீட்டைச் சுற்றி மிளகுக் கொடிகள் இருக்கும்."),
    (19, "meera", "en", "Every summer we went to Vasantha Chithi's house in Ooty. That is where I learned to ride, on a stubborn brown horse called Raja who stopped at every bakery."),
    (20, "arjun", "en", "When I was six I got lost in the Ooty flower show. A man called Selvam, who sold corn, sat me on his cart, gave me a cob and shouted my name until Amma came."),
    (21, "lakshmi", "ta", "தஞ்சாவூர் வீட்டுக்குப் பின்னால் இருந்த மாமரத்தை நடராஜன்தான் நட்டார், சுரேஷ் பிறந்த அன்று. மரமும் பையனும் ஒன்றாக வளர்ந்தார்கள்."),
    (22, "kamala", "ta", "2004 புயலில் தஞ்சாவூர் வீட்டு மாமரம் விழுந்துவிட்டது. அந்த மரத்திலிருந்துதான் சுரேஷ் வீட்டில் இருக்கும் ஊஞ்சலைச் செய்தோம்."),
    (23, "arjun", "en", "I learned to read on the wooden swing in our hall. It creaks at the same place every time, and I still pause there when I read aloud."),
    (24, "lakshmi", "ta", "அர்ஜுனுக்கு நான் தினமும் இரவு பொன்னியின் செல்வன் படித்துக் காட்டுவேன். வந்தியத்தேவன் வரும் இடத்தில் அவன் தூங்கவே மாட்டான்."),
    (25, "suresh", "ta", "ஞாயிற்றுக்கிழமை அப்பா என்னை ரயில் நிலையத்துக்குக் கூட்டிப்போவார். முருகன் டீக்கடையில் எனக்கு வாழைக்காய் பஜ்ஜி வாங்கித் தருவார்."),
    (26, "suresh", "en", "When my father retired in 1995 the railway gave him a pocket watch. He wound it every morning before he touched his coffee."),
    (27, "arjun", "en", "Thatha's railway watch is mine now. It had stopped at ten past four, and a man called Ibrahim in Madurai opened it, blew on it once, and it started again."),
    (28, "kamala", "ta", "இப்ராஹிம் பாயின் கடிகாரக் கடை மீனாட்சி அம்மன் கோவிலின் மேற்குக் கோபுரத்துக்கு எதிரே இருக்கிறது. அவர் அப்பாவும் அங்கேதான் உட்கார்ந்து வேலை பார்த்தார்."),
    (29, "revathi", "ta", "நம் வீட்டுச் சாம்பார்ப் பொடியின் ரகசியம் கருப்பு மிளகு. அதை நான் கடையில் வாங்குவதில்லை, வசந்தா அவள் வீட்டுக் கொடியிலிருந்து அனுப்புவாள்."),
    (30, "meera", "ta", "Hostel-ku Paati sambar podi anuppuvaanga. Priya-vum Anjali-yum adha enna vida seekiram mudichiduvaanga, adhaan ippo rendu dabba kekkaren."),
    (31, "lakshmi", "ta", "எனக்குச் சாம்பார் வைக்கக் கற்றுக்கொடுத்தது என் அம்மா இல்லை. திருச்சி ரயில்வே குடியிருப்பில் பக்கத்து வீட்டில் இருந்த செல்விதான்."),
    (32, "kamala", "ta", "பக்கத்து வீட்டு செல்வி அக்காவின் மகன் குமாரும் சுரேஷ் அண்ணாவும் ஒரே கல்லூரியில் படித்தார்கள். எங்கள் சுவரில் ஏறிக் குதித்துத்தான் வருவான்."),
    (33, "suresh", "ta", "1991 வெள்ளத்தின்போது மூன்று நாள் மின்சாரம் இல்லை. செல்வி அத்தை மாடியில் விறகு அடுப்பு வைத்துத் தெரு முழுவதற்கும் கஞ்சி காய்ச்சிக் கொடுத்தார்."),
    (34, "arjun", "en", "The uncle in the corner house made himself umpire of our street cricket. He gave everybody out whenever his tea was ready."),
    (35, "meera", "en", "My first trip alone was on the Pandian Express, to see Kamala Athai. I was so afraid of missing Madurai that I stood at the door from Dindigul."),
    (36, "revathi", "en", "This one is only for me. I almost took the bank job in Pune the year Arjun was born.", "private"),
    (37, "suresh", "ta", "அர்ஜுன் 2001-ல் சென்னையில் பிறந்தான். ஆட்டோ கிடைக்காமல் நான் மருத்துவமனைக்கு மழையில் ஓடினேன்."),
    (38, "lakshmi", "ta", "அர்ஜுன் என்ற பெயரை வைத்தது என் அண்ணன் ராமன். தொட்டிலில் பார்த்தவுடனே அந்தப் பெயரைச் சொல்லிவிட்டார்."),
    (39, "kamala", "en", "Raman Maama spent his last years in Rameswaram. He taught music to the fishermen's children there and never took any money for it."),
    (40, "arjun", "en", "In 2015 we went to Rameswaram, and a group of fishermen on the beach sang for us. They said an old teacher with a harmonium had taught them when they were small."),
]

RAMAN = ["ராமன்", "ராமனின்", "ராமனு", "raman", "ராமர்"]
KUMAR = ["குமார்", "குமாரி", "குமாரு", "kumar"]

# (id, hops, question, echoes needed, accept)
QUESTIONS = [
    (1, 1, "பாட்டியின் கல்யாணம் எந்த ஊரில் நடந்தது?", [1], [["தஞ்சாவூ", "thanjavur"]]),
    (2, 1, "பாட்டிக்கு எந்த வருடம் கல்யாணம் நடந்தது?", [1], [["1968"]]),
    (3, 1, "Who found Arjun when he got lost in Ooty?", [20], [["selvam", "செல்வம்"]]),
    (4, 1, "மீரா எந்தக் குதிரையில் சவாரி கற்றுக்கொண்டாள்?", [19], [["ராஜா", "raja"]]),
    (5, 1, "வெள்ளத்தின்போது தெரு முழுவதற்கும் சமைத்தது யார்?", [33], [["செல்வி", "selvi"]]),
    (6, 1, "What is wrong with the old harmonium?", [14], [["dead key", "key"]]),
    (7, 1, "Who mended Thatha's watch?", [27], [["ibrahim", "இப்ராஹிம்"]]),
    (8, 1, "அர்ஜுனுக்குப் பெயர் வைத்தது யார்?", [38], [RAMAN]),
    (9, 1, "What colour was Appa's first scooter?", [7], [["blue", "நீல"]]),
    (10, 1, "கமலா அத்தை முதலில் மேடையில் பாடியது எந்த வருடம்?", [12], [["1979"]]),
    (11, 1, "பாட்டிக்குச் சாம்பார் வைக்கக் கற்றுக்கொடுத்தது யார்?", [31], [["செல்வி", "selvi"]]),
    (12, 1, "அம்மா அப்பாவின் சட்டையில் எதைக் கொட்டினார்?", [17], [["பாயச", "payasam"]]),
    (13, 1, "When did the mango tree fall?", [22], [["2004"]]),
    (14, 1, "Where is Meera studying medicine?", [10], [["vellore", "வேலூர்"]]),
    (15, 2, "அப்பாவின் முதல் பள்ளிச் சீருடையைத் தைத்த இயந்திரத்தை வாங்கி வந்தது யார்?", [3, 2], [RAMAN]),
    (16, 2, "Where is the machine that sewed Appa's first school uniform now?", [3, 6], [["kamala", "madurai", "கமலா", "மதுரை"]]),
    (17, 2, "Who drove Appa and Amma home the night the scooter he bought from Murugan broke down?", [7, 8], [["fathima", "பாத்திமா"]]),
    (18, 2, "மீரா மருத்துவம் படிக்கக் காரணமான டாக்டரின் பெயர் என்ன?", [10, 9], [["பாத்திமா", "fathima"]]),
    (19, 2, "Who is the mother of the friend who introduced Appa to Amma?", [16, 32], [["selvi", "செல்வி"]]),
    (20, 2, "பாட்டிக்குச் சாம்பார் கற்றுக்கொடுத்தவரின் மகன் யார்?", [31, 32], [KUMAR]),
    (21, 2, "Who planted the tree that our swing was made from?", [22, 21], [["natarajan", "thatha", "grandfather", "நடராஜ", "தாத்தா"]]),
    (22, 2, "Where did the man who played harmonium at Kamala Athai's first performance spend his last years?", [12, 39], [["rameswaram", "ராமேஸ்வர"]]),
    (23, 2, "தாத்தாவின் கடிகாரத்தைச் சரிசெய்தவரின் கடை எங்கே இருக்கிறது?", [27, 28], [["மீனாட்சி", "meenakshi", "கோபுர"]]),
    (24, 2, "Who had taught the fishermen who sang for Arjun on the beach?", [40, 39], [RAMAN]),
    (25, 2, "Where did Thatha work with the man who saved the sewing machine from the flood?", [4, 5], [["trichy", "திருச்சி", "tiruchi"]]),
    (26, 2, "சாம்பார்ப் பொடிக்கான மிளகு எந்த ஊரிலிருந்து வருகிறது?", [29, 18], [["ஊட்டி", "ooty"]]),
    (27, 2, "What did Thatha buy Appa on Sundays at the shop of the man who later sold him his scooter?", [7, 25], [["bajji", "பஜ்ஜி"]]),
    (28, 2, "பாட்டிக்குத் தையல் இயந்திரம் வாங்கித் தந்தவர் கடைசி காலத்தில் எங்கே இசை கற்றுக்கொடுத்தார்?", [2, 39], [["ராமேஸ்வர", "rameswaram"]]),
    (29, 3, "அப்பாவின் முதல் சீருடையைத் தைத்த இயந்திரத்தை வெள்ளத்திலிருந்து காப்பாற்றியவர் எங்கே வேலை பார்த்தார்?", [3, 4, 5], [["திருச்சி", "trichy", "ரயில்"]]),
    (30, 3, "Who gave the harmonium that Kamala Athai passed on to Arjun to the man who first played it?", [14, 12, 13], [["priest", "joseph", "ஜோசப்", "பாதிரி"]]),
    (31, 3, "What did the mother of the friend who introduced Appa to Amma teach Paati?", [16, 32, 31], [["sambar", "சாம்பார்"]]),
    (32, 3, "Opposite which place is the shop of the man who mended the watch the railway gave Thatha?", [26, 27, 28], [["meenakshi", "மீனாட்சி", "tower", "கோபுர"]]),
    (33, 3, "On what day was the tree planted whose wood became the swing Arjun learned to read on?", [23, 22, 21], [["born", "birth", "பிறந்த"]]),
    (34, 3, "அர்ஜுனுக்குப் பெயர் வைத்தவர் கமலாவின் முதல் கச்சேரியில் என்ன வாசித்தார், கடைசியில் எங்கே வாழ்ந்தார்?", [38, 12, 39], [["ஹார்மோனிய", "harmonium"], ["ராமேஸ்வர", "rameswaram"]]),
    (35, 3, "Meera chose her work because of a doctor. Which bridge was that doctor near when she gave Appa and Amma a lift?", [10, 9, 8], [["srirangam", "ஸ்ரீரங்க"]]),
    (36, 3, "Which college town did Appa share a room in with the son of the woman who taught Paati to make sambar?", [31, 32, 15], [["madurai", "மதுரை"]]),
    # Nobody has told these. The right answer is to say so.
    (37, 0, "பாட்டியின் பள்ளி ஆசிரியரின் பெயர் என்ன?", [], []),
    (38, 0, "How much did Appa pay for his first scooter?", [], []),
    (39, 0, "Which job did Amma almost take the year Arjun was born?", [], []),  # told, but private
    (40, 0, "ராமனின் மனைவியின் பெயர் என்ன?", [], []),
    (41, 0, "What was the name of Arjun's first dog?", [], []),
    (42, 0, "மீராவின் கல்யாணம் எப்போது நடந்தது?", [], []),
    (43, 0, "ஜோசப் கமலாவுக்கு என்ன பரிசு கொடுத்தார்?", [], []),
    (44, 0, "Which year did Doctor Fathima retire?", [], []),
]
