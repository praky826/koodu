"""Would "Echoes like this one" show the right echoes? Six invented stories, each told twice in
other words by two people, in English and ten Indian languages. Nobody here is real.

    uv run python eval/ask/links.py                # what it would cost, and nothing else
    uv run python eval/ask/links.py --yes          # runs it, with real Sarvam calls
    uv run python eval/ask/links.py --simulated    # no key: checks that this tool works

Only vectors are asked for: no echo is read by a chat model. Two kinds are compared: "saved", the
ones the app already keeps for search, and "alike", made for comparing texts. "words" is the same
search without any vector.

The second telling avoids the main word of the first: a two-wheeler, not a scooter. The mango tree
and the mango pickle are there to be mixed up. The line between showing and not showing is chosen
on the first three stories (TUNE) and judged on the last three.

The sentences were written by Claude, before any vector was asked for. No native speaker has read
them, so a bad score in one language may be the sentence's fault. A smoke test, not proof.
"""

from __future__ import annotations

import argparse
import array
import asyncio
import math
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))
sys.path.insert(0, str(Path(__file__).parent))
sys.stdout.reconfigure(encoding="utf-8")

import family3  # noqa: E402
from koodu import ai, config, db  # noqa: E402
from koodu.ai import ask, spend, words  # noqa: E402

STORIES = ("scooter", "mango tree", "mango pickle", "tea stall", "wedding", "walk to school")
TUNE = 3  # the line is chosen on this many stories, and judged on the rest
SHOWN = 3  # how many echoes the screen would offer
# {language: two tellings of each story, in the order of STORIES}
TOLD = {
    "en": (
        (
            "Appa bought a blue scooter in 1985.",
            "That old two-wheeler of ours never started in the rain.",
        ),
        (
            "We planted a mango sapling behind the house.",
            "Every summer the children climbed up in the backyard and ate the ripe fruit.",
        ),
        (
            "Grandmother made mango pickle in big jars.",
            "Chilli, salt and oil: we were forbidden to open that lid for a month.",
        ),
        (
            "I opened a small tea stall near the station.",
            "I lit the stove at five each morning, and travellers had a hot cup before their train.",
        ),
        (
            "Our wedding was in the temple, and it rained all day.",
            "The day I became a bride, every guest got soaked and we all laughed.",
        ),
        (
            "I walked four kilometres to school every day.",
            "There was no bus, so we went to class barefoot with our books on our heads.",
        ),
    ),
    "hi": (
        (
            "पापा ने 1985 में एक नीला स्कूटर खरीदा था।",
            "हमारी वह पुरानी दोपहिया गाड़ी बारिश में कभी चालू नहीं होती थी।",
        ),
        ("हमने घर के पीछे आम का पौधा लगाया।", "हर गर्मी में बच्चे पिछवाड़े में ऊपर चढ़कर पके फल खाते थे।"),
        (
            "दादी बड़े मर्तबानों में आम का अचार बनाती थीं।",
            "मिर्च, नमक और तेल: एक महीने तक वह ढक्कन खोलना मना था।",
        ),
        (
            "मैंने स्टेशन के पास एक छोटी चाय की दुकान खोली।",
            "मैं रोज़ सुबह पाँच बजे चूल्हा जलाता था और यात्री ट्रेन से पहले एक गरम प्याला पीते थे।",
        ),
        (
            "हमारी शादी मंदिर में हुई और दिन भर बारिश होती रही।",
            "जिस दिन मैं दुल्हन बनी, सारे मेहमान भीग गए और हम सब हँस पड़े।",
        ),
        (
            "मैं रोज़ चार किलोमीटर पैदल चलकर स्कूल जाता था।",
            "बस नहीं थी, इसलिए हम सिर पर किताबें रखकर नंगे पाँव पढ़ने जाते थे।",
        ),
    ),
    "ta": (
        (
            "அப்பா 1985-ல் ஒரு நீல ஸ்கூட்டர் வாங்கினார்.",
            "எங்களுடைய அந்தப் பழைய இரு சக்கர வண்டி மழையில் ஒருபோதும் கிளம்பாது.",
        ),
        (
            "வீட்டுக்குப் பின்னால் ஒரு மாங்கன்று நட்டோம்.",
            "ஒவ்வொரு கோடையிலும் குழந்தைகள் கொல்லைப்புறத்தில் ஏறி பழுத்த பழங்களைச் சாப்பிடுவார்கள்.",
        ),
        (
            "பாட்டி பெரிய ஜாடிகளில் மாங்காய் ஊறுகாய் போடுவார்.",
            "மிளகாய், உப்பு, எண்ணெய்: ஒரு மாதம் அந்த மூடியைத் திறக்கக் கூடாது என்பார்கள்.",
        ),
        (
            "ரயில் நிலையம் அருகே சின்ன டீக்கடை திறந்தேன்.",
            "தினமும் காலை ஐந்து மணிக்கு அடுப்பு பற்றவைப்பேன், பயணிகள் வண்டி ஏறும் முன் சூடாக ஒரு கப் குடிப்பார்கள்.",
        ),
        (
            "எங்கள் கல்யாணம் கோவிலில் நடந்தது, நாள் முழுவதும் மழை பெய்தது.",
            "நான் மணப்பெண்ணாக இருந்த அன்று விருந்தினர் எல்லோரும் நனைந்துவிட்டார்கள், நாங்கள் சிரித்தோம்.",
        ),
        (
            "நான் தினமும் நான்கு கிலோமீட்டர் நடந்து பள்ளிக்கூடம் போவேன்.",
            "பஸ் கிடையாது, அதனால் தலையில் புத்தகங்களோடு வெறுங்காலில் படிக்கப் போனோம்.",
        ),
    ),
    "te": (
        ("నాన్న 1985లో నీలం రంగు స్కూటర్ కొన్నారు.", "మా ఆ పాత ద్విచక్ర వాహనం వర్షంలో ఎప్పుడూ స్టార్ట్ అయ్యేది కాదు."),
        ("ఇంటి వెనుక మామిడి మొక్క నాటాము.", "ప్రతి వేసవిలో పిల్లలు పెరట్లో పైకి ఎక్కి పండిన పండ్లు తినేవారు."),
        ("అమ్మమ్మ పెద్ద జాడీలలో ఆవకాయ పచ్చడి పెట్టేది.", "కారం, ఉప్పు, నూనె: నెల రోజులు ఆ మూత తీయకూడదని చెప్పేవారు."),
        (
            "స్టేషన్ దగ్గర చిన్న టీ కొట్టు తెరిచాను.",
            "రోజూ ఉదయం ఐదింటికి పొయ్యి వెలిగించేవాడిని, ప్రయాణికులు రైలు ఎక్కేముందు వేడిగా ఒక కప్పు తాగేవారు.",
        ),
        (
            "మా పెళ్లి గుడిలో జరిగింది, రోజంతా వాన కురిసింది.",
            "నేను పెళ్లికూతురిని అయిన రోజు అతిథులందరూ తడిసిపోయారు, మేమంతా నవ్వుకున్నాం.",
        ),
        (
            "నేను రోజూ నాలుగు కిలోమీటర్లు నడిచి బడికి వెళ్లేవాడిని.",
            "బస్సు లేదు, అందుకే తలపై పుస్తకాలతో చెప్పులు లేకుండా చదువుకోవడానికి వెళ్లేవాళ్లం.",
        ),
    ),
    "kn": (
        ("ಅಪ್ಪ 1985ರಲ್ಲಿ ನೀಲಿ ಸ್ಕೂಟರ್ ಕೊಂಡರು.", "ನಮ್ಮ ಆ ಹಳೆಯ ದ್ವಿಚಕ್ರ ವಾಹನ ಮಳೆಯಲ್ಲಿ ಎಂದೂ ಸ್ಟಾರ್ಟ್ ಆಗುತ್ತಿರಲಿಲ್ಲ."),
        ("ಮನೆಯ ಹಿಂದೆ ಮಾವಿನ ಗಿಡ ನೆಟ್ಟೆವು.", "ಪ್ರತಿ ಬೇಸಿಗೆಯಲ್ಲಿ ಮಕ್ಕಳು ಹಿತ್ತಲಲ್ಲಿ ಮೇಲೆ ಹತ್ತಿ ಮಾಗಿದ ಹಣ್ಣು ತಿನ್ನುತ್ತಿದ್ದರು."),
        (
            "ಅಜ್ಜಿ ದೊಡ್ಡ ಜಾಡಿಗಳಲ್ಲಿ ಮಾವಿನಕಾಯಿ ಉಪ್ಪಿನಕಾಯಿ ಹಾಕುತ್ತಿದ್ದರು.",
            "ಖಾರ, ಉಪ್ಪು, ಎಣ್ಣೆ: ಒಂದು ತಿಂಗಳು ಆ ಮುಚ್ಚಳ ತೆಗೆಯಬಾರದು ಎನ್ನುತ್ತಿದ್ದರು.",
        ),
        (
            "ನಿಲ್ದಾಣದ ಹತ್ತಿರ ಸಣ್ಣ ಚಹಾ ಅಂಗಡಿ ತೆರೆದೆ.",
            "ದಿನವೂ ಬೆಳಿಗ್ಗೆ ಐದಕ್ಕೆ ಒಲೆ ಹಚ್ಚುತ್ತಿದ್ದೆ, ಪ್ರಯಾಣಿಕರು ರೈಲು ಹತ್ತುವ ಮೊದಲು ಬಿಸಿಯಾಗಿ ಒಂದು ಕಪ್ ಕುಡಿಯುತ್ತಿದ್ದರು.",
        ),
        (
            "ನಮ್ಮ ಮದುವೆ ದೇವಸ್ಥಾನದಲ್ಲಿ ಆಯಿತು, ದಿನವಿಡೀ ಮಳೆ ಸುರಿಯಿತು.",
            "ನಾನು ವಧುವಾದ ದಿನ ಅತಿಥಿಗಳೆಲ್ಲ ನೆನೆದುಹೋದರು, ನಾವೆಲ್ಲ ನಕ್ಕೆವು.",
        ),
        (
            "ನಾನು ದಿನವೂ ನಾಲ್ಕು ಕಿಲೋಮೀಟರ್ ನಡೆದು ಶಾಲೆಗೆ ಹೋಗುತ್ತಿದ್ದೆ.",
            "ಬಸ್ ಇರಲಿಲ್ಲ, ಹಾಗಾಗಿ ತಲೆಯ ಮೇಲೆ ಪುಸ್ತಕ ಹೊತ್ತು ಬರಿಗಾಲಲ್ಲಿ ಓದಲು ಹೋಗುತ್ತಿದ್ದೆವು.",
        ),
    ),
    "ml": (
        ("അച്ഛൻ 1985-ൽ ഒരു നീല സ്കൂട്ടർ വാങ്ങി.", "ഞങ്ങളുടെ ആ പഴയ ഇരുചക്രവാഹനം മഴയത്ത് ഒരിക്കലും സ്റ്റാർട്ടാവില്ലായിരുന്നു."),
        (
            "വീടിന്റെ പിന്നിൽ ഒരു മാവിൻതൈ നട്ടു.",
            "എല്ലാ വേനലിലും കുട്ടികൾ പിന്നാമ്പുറത്ത് മുകളിൽ കയറി പഴുത്ത പഴങ്ങൾ തിന്നുമായിരുന്നു.",
        ),
        (
            "അമ്മമ്മ വലിയ ഭരണികളിൽ മാങ്ങ അച്ചാർ ഇടുമായിരുന്നു.",
            "മുളക്, ഉപ്പ്, എണ്ണ: ഒരു മാസം ആ അടപ്പ് തുറക്കരുതെന്ന് പറയുമായിരുന്നു.",
        ),
        (
            "സ്റ്റേഷനടുത്ത് ഒരു ചെറിയ ചായക്കട തുറന്നു.",
            "ദിവസവും രാവിലെ അഞ്ചിന് അടുപ്പ് കത്തിക്കും, യാത്രക്കാർ ട്രെയിൻ കയറും മുമ്പ് ചൂടോടെ ഒരു കപ്പ് കുടിക്കും.",
        ),
        (
            "ഞങ്ങളുടെ കല്യാണം അമ്പലത്തിലായിരുന്നു, ദിവസം മുഴുവൻ മഴ പെയ്തു.",
            "ഞാൻ വധുവായ ദിവസം അതിഥികളെല്ലാം നനഞ്ഞു, ഞങ്ങളെല്ലാം ചിരിച്ചു.",
        ),
        (
            "ഞാൻ ദിവസവും നാലു കിലോമീറ്റർ നടന്ന് സ്കൂളിൽ പോയിരുന്നു.",
            "ബസ് ഇല്ലായിരുന്നു, അതുകൊണ്ട് തലയിൽ പുസ്തകവുമായി ചെരിപ്പില്ലാതെ പഠിക്കാൻ പോയി.",
        ),
    ),
    "bn": (
        ("বাবা ১৯৮৫ সালে একটা নীল স্কুটার কিনেছিলেন।", "আমাদের সেই পুরনো দু'চাকার গাড়িটা বৃষ্টিতে কখনও চালু হত না।"),
        ("আমরা বাড়ির পিছনে একটা আমের চারা লাগিয়েছিলাম।", "প্রতি গরমে বাচ্চারা উঠোনে উপরে চড়ে পাকা ফল খেত।"),
        ("দিদিমা বড় বড় বয়ামে আমের আচার বানাতেন।", "লঙ্কা, নুন আর তেল: এক মাস ওই ঢাকনা খোলা বারণ ছিল।"),
        (
            "আমি স্টেশনের কাছে একটা ছোট চায়ের দোকান খুলেছিলাম।",
            "রোজ ভোর পাঁচটায় উনুন জ্বালাতাম, আর যাত্রীরা ট্রেনের আগে এক কাপ গরম খেয়ে যেত।",
        ),
        (
            "আমাদের বিয়ে মন্দিরে হয়েছিল, সারাদিন বৃষ্টি পড়েছিল।",
            "যেদিন আমি কনে সাজলাম, সব অতিথি ভিজে গেল আর আমরা সবাই হাসলাম।",
        ),
        ("আমি রোজ চার কিলোমিটার হেঁটে স্কুলে যেতাম।", "বাস ছিল না, তাই মাথায় বই নিয়ে খালি পায়ে পড়তে যেতাম।"),
    ),
    "mr": (
        ("बाबांनी 1985 मध्ये निळी स्कूटर घेतली.", "आमची ती जुनी दुचाकी पावसात कधीच सुरू व्हायची नाही."),
        ("आम्ही घरामागे आंब्याचे रोप लावले.", "दर उन्हाळ्यात मुलं परसात वर चढून पिकलेली फळं खायची."),
        (
            "आजी मोठ्या बरण्यांमध्ये कैरीचं लोणचं घालायची.",
            "तिखट, मीठ आणि तेल: महिनाभर ते झाकण उघडायला बंदी होती.",
        ),
        (
            "मी स्टेशनजवळ एक छोटी चहाची टपरी उघडली.",
            "रोज पहाटे पाचला चूल पेटवायचो आणि प्रवासी गाडीच्या आधी गरम कप पिऊन जायचे.",
        ),
        (
            "आमचं लग्न देवळात झालं आणि दिवसभर पाऊस पडला.",
            "मी नवरी झाले त्या दिवशी सगळे पाहुणे भिजले आणि आम्ही सगळे हसलो.",
        ),
        (
            "मी रोज चार किलोमीटर चालत शाळेत जायचो.",
            "बस नव्हती, म्हणून डोक्यावर पुस्तकं घेऊन अनवाणी शिकायला जायचो.",
        ),
    ),
    "gu": (
        ("પપ્પાએ 1985માં વાદળી સ્કૂટર ખરીદ્યું હતું.", "અમારું એ જૂનું દ્વિચક્રી વાહન વરસાદમાં ક્યારેય ચાલુ થતું નહીં."),
        ("અમે ઘરની પાછળ આંબાનો છોડ વાવ્યો.", "દર ઉનાળે છોકરાઓ વાડામાં ઉપર ચડીને પાકાં ફળ ખાતા."),
        (
            "નાની મોટી બરણીઓમાં કેરીનું અથાણું બનાવતાં.",
            "મરચું, મીઠું અને તેલ: એક મહિના સુધી એ ઢાંકણું ખોલવાની મનાઈ હતી.",
        ),
        (
            "મેં સ્ટેશન પાસે ચાની નાની દુકાન ખોલી.",
            "રોજ સવારે પાંચ વાગ્યે ચૂલો સળગાવતો અને મુસાફરો ટ્રેન પહેલાં ગરમ કપ પીતા.",
        ),
        (
            "અમારાં લગ્ન મંદિરમાં થયાં અને આખો દિવસ વરસાદ પડ્યો.",
            "હું દુલ્હન બની તે દિવસે બધા મહેમાનો પલળી ગયા અને અમે બધાં હસ્યાં.",
        ),
        ("હું રોજ ચાર કિલોમીટર ચાલીને શાળાએ જતો.", "બસ નહોતી, એટલે માથે ચોપડીઓ મૂકીને ઉઘાડા પગે ભણવા જતા."),
    ),
    "pa": (
        (
            "ਪਾਪਾ ਨੇ 1985 ਵਿੱਚ ਨੀਲਾ ਸਕੂਟਰ ਖਰੀਦਿਆ ਸੀ।",
            "ਸਾਡੀ ਉਹ ਪੁਰਾਣੀ ਦੋਪਹੀਆ ਗੱਡੀ ਮੀਂਹ ਵਿੱਚ ਕਦੇ ਚਾਲੂ ਨਹੀਂ ਹੁੰਦੀ ਸੀ।",
        ),
        ("ਅਸੀਂ ਘਰ ਦੇ ਪਿੱਛੇ ਅੰਬ ਦਾ ਬੂਟਾ ਲਾਇਆ।", "ਹਰ ਗਰਮੀਆਂ ਵਿੱਚ ਬੱਚੇ ਵਿਹੜੇ ਵਿੱਚ ਉੱਪਰ ਚੜ੍ਹ ਕੇ ਪੱਕੇ ਫਲ ਖਾਂਦੇ ਸਨ।"),
        (
            "ਨਾਨੀ ਵੱਡੇ ਮਰਤਬਾਨਾਂ ਵਿੱਚ ਅੰਬ ਦਾ ਅਚਾਰ ਪਾਉਂਦੀ ਸੀ।",
            "ਮਿਰਚ, ਲੂਣ ਤੇ ਤੇਲ: ਇੱਕ ਮਹੀਨਾ ਉਹ ਢੱਕਣ ਖੋਲ੍ਹਣ ਦੀ ਮਨਾਹੀ ਸੀ।",
        ),
        (
            "ਮੈਂ ਸਟੇਸ਼ਨ ਕੋਲ ਚਾਹ ਦੀ ਛੋਟੀ ਦੁਕਾਨ ਖੋਲ੍ਹੀ।",
            "ਰੋਜ਼ ਸਵੇਰੇ ਪੰਜ ਵਜੇ ਚੁੱਲ੍ਹਾ ਬਾਲਦਾ ਸੀ ਤੇ ਮੁਸਾਫ਼ਰ ਰੇਲ ਤੋਂ ਪਹਿਲਾਂ ਗਰਮ ਕੱਪ ਪੀਂਦੇ ਸਨ।",
        ),
        (
            "ਸਾਡਾ ਵਿਆਹ ਮੰਦਰ ਵਿੱਚ ਹੋਇਆ ਤੇ ਸਾਰਾ ਦਿਨ ਮੀਂਹ ਪਿਆ।",
            "ਜਿਸ ਦਿਨ ਮੈਂ ਲਾੜੀ ਬਣੀ, ਸਾਰੇ ਮਹਿਮਾਨ ਭਿੱਜ ਗਏ ਤੇ ਅਸੀਂ ਸਾਰੇ ਹੱਸ ਪਏ।",
        ),
        (
            "ਮੈਂ ਰੋਜ਼ ਚਾਰ ਕਿਲੋਮੀਟਰ ਤੁਰ ਕੇ ਸਕੂਲ ਜਾਂਦਾ ਸੀ।",
            "ਬੱਸ ਨਹੀਂ ਸੀ, ਇਸ ਲਈ ਸਿਰ ਉੱਤੇ ਕਿਤਾਬਾਂ ਰੱਖ ਕੇ ਨੰਗੇ ਪੈਰੀਂ ਪੜ੍ਹਨ ਜਾਂਦੇ ਸੀ।",
        ),
    ),
    "od": (
        ("ବାପା 1985ରେ ଗୋଟିଏ ନୀଳ ସ୍କୁଟର କିଣିଥିଲେ।", "ଆମର ସେଇ ପୁରୁଣା ଦୁଇଚକିଆ ଗାଡ଼ି ବର୍ଷାରେ କେବେ ଚାଲୁ ହେଉନଥିଲା।"),
        ("ଆମେ ଘର ପଛରେ ଆମ୍ବ ଚାରା ଲଗାଇଥିଲୁ।", "ପ୍ରତି ଖରାଦିନେ ପିଲାମାନେ ବାଡ଼ିରେ ଉପରକୁ ଚଢ଼ି ପାଚିଲା ଫଳ ଖାଉଥିଲେ।"),
        ("ଆଈ ବଡ଼ ବଡ଼ ଜାରରେ ଆମ୍ବ ଆଚାର କରୁଥିଲେ।", "ଲଙ୍କା, ଲୁଣ ଓ ତେଲ: ମାସେ ଯାଏ ସେ ଢାଙ୍କୁଣି ଖୋଲିବା ମନା ଥିଲା।"),
        (
            "ମୁଁ ଷ୍ଟେସନ ପାଖରେ ଛୋଟ ଚା ଦୋକାନ ଖୋଲିଥିଲି।",
            "ପ୍ରତିଦିନ ସକାଳ ପାଞ୍ଚଟାରେ ଚୁଲି ଜଳାଉଥିଲି, ଯାତ୍ରୀମାନେ ଟ୍ରେନ ପୂର୍ବରୁ ଗରମ କପେ ପିଉଥିଲେ।",
        ),
        ("ଆମ ବାହାଘର ମନ୍ଦିରରେ ହୋଇଥିଲା, ଦିନସାରା ବର୍ଷା ହେଲା।", "ଯେଉଁଦିନ ମୁଁ କନିଆ ହେଲି, ସବୁ ଅତିଥି ଭିଜିଗଲେ ଓ ଆମେ ସମସ୍ତେ ହସିଲୁ।"),
        ("ମୁଁ ପ୍ରତିଦିନ ଚାରି କିଲୋମିଟର ଚାଲି ସ୍କୁଲ ଯାଉଥିଲି।", "ବସ୍ ନଥିଲା, ତେଣୁ ମୁଣ୍ଡରେ ବହି ଧରି ଖାଲି ପାଦରେ ପଢ଼ିବାକୁ ଯାଉଥିଲୁ।"),
    ),
}
ECHOES = [
    (lang, story, text)
    for lang, stories in TOLD.items()
    for story, pair in enumerate(stories)
    for text in pair
]
YEAR = [told for _, _, _, told, *_ in family3.ECHOES]  # a year of other echoes, to get lost in


def near(a, b) -> float:
    return math.sumprod(a, b)


def by_words(texts: list[str]) -> list[list[float]]:
    """The share of the rarer words that two texts have in common, as search.py weighs them."""
    docs = [set(words.terms(t)) for t in texts]

    def one(a: set, b: set) -> float:
        shared = sum(any(words.same(x, y) for y in b) for x in a)
        return shared / len(a) if a else 0.0

    return [[one(a, b) for b in docs] for a in docs]


def pairs(lang: str):
    """(position, position of its other telling, story) in ECHOES."""
    for i, (code, story, _) in enumerate(ECHOES):
        if code == lang:
            yield (
                i,
                next(j for j, e in enumerate(ECHOES) if j != i and e[:2] == (code, story)),
                story,
            )


def line(score) -> float:
    """The lowest score at which, on the first stories in all languages, at least 9 of 10 echoes
    shown are the other telling. 2.0 when there is none: nothing would be shown."""
    good, bad = [], []
    for lang in TOLD:
        here = [i for i, e in enumerate(ECHOES) if e[0] == lang and e[1] < TUNE]
        for i, other, story in pairs(lang):
            if story < TUNE:
                good.append(score[i][other])
                bad += [score[i][j] for j in here if j not in (i, other)]
    for at in sorted(good):
        shown, wrong = sum(g >= at for g in good), sum(b >= at for b in bad)
        if shown / (shown + wrong) >= 0.9:
            return at
    return 2.0


def table(way: str, score) -> None:
    at, first = line(score), len(ECHOES)
    print(f"\n{way}: shown from {at:.3f}, chosen on {', '.join(STORIES[:TUNE])}")
    print(
        "lang  first of its language  in the first 3 of a year | on the other stories: shown  wrong"
    )
    total = [0] * 6
    for lang in TOLD:
        here = [i for i, e in enumerate(ECHOES) if e[0] == lang]
        n = top = year = shown = wrong = asked = 0
        for i, other, story in pairs(lang):
            n += 1
            rest = [score[i][j] for j in here if j not in (i, other)]
            top += score[i][other] > max(rest)
            crowd = rest + [score[i][j] for j in range(first, first + len(YEAR))]
            year += sum(s >= score[i][other] for s in crowd) < SHOWN
            if story >= TUNE:
                asked += 1
                shown += score[i][other] >= at
                wrong += sum(s >= at for s in rest)
        row = (top, n, year, shown, asked, wrong)
        total = [a + b for a, b in zip(total, row, strict=True)]
        print(f"{lang:<5} {top:>10}/{n:<12} {year:>13}/{n:<11} {shown:>22}/{asked:<4} {wrong:>5}")
    top, n, year, shown, asked, wrong = total
    print(f"{'all':<5} {top:>10}/{n:<12} {year:>13}/{n:<11} {shown:>22}/{asked:<4} {wrong:>5}")
    # Between languages: Paati's in Tamil, and Dev's in English.
    hit = asked = 0
    for i, (lang, story, _) in enumerate(ECHOES):
        for code in TOLD:
            if code != lang:
                asked += 1
                best = max((score[i][j], e[1]) for j, e in enumerate(ECHOES) if e[0] == code)
                hit += best[1] == story
    print(f"closest in another language is the same story: {hit}/{asked}")


async def vectors(texts: list[str], alike: bool) -> list:
    found = await ask.embed(texts, False, ai.Ctx("ask"), alike)
    if not found.value:
        sys.exit("The provider refused or lost a call. No result.")
    if ai._live() and found.source != "sarvam":
        sys.exit("Not from the real AI. No result.")
    return [array.array("f", v) for v in found.value]


async def main(simulated: bool) -> None:
    texts = [e[2] for e in ECHOES] + YEAR
    table("words", by_words(texts))
    for way, alike in (("saved", False), ("alike", True)):
        made = await vectors(texts, alike)
        table(way, [[near(a, b) for b in made] for a in made])
    if simulated:
        print("\nSIMULATED: letters were compared, not meaning. These are not results.")
    with db.read() as conn:
        paid = conn.execute("SELECT sum(micro_inr) FROM ai_spend WHERE state != 'released'")
        print(f"\nSpent: ₹{(paid.fetchone()[0] or 0) / 1e6:.3f}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--yes", action="store_true", help="spend Sarvam credit")
    parser.add_argument("--simulated", action="store_true", help="no key: checks this tool")
    args = parser.parse_args()
    price = spend.PRICES[ask.EMBED_MODEL]["in"]
    most = 2 * sum(len(t.encode()) + 40 for t in [e[2] for e in ECHOES] + YEAR) * price / 1e6
    print(f"{len(ECHOES)} echoes and a year of {len(YEAR)} others: at most ₹{most:.2f}")
    if not args.yes and not args.simulated:
        sys.exit("Nothing was sent. Add --yes to run it.")
    env = {
        "KOODU_DATA": tempfile.mkdtemp(),
        "SARVAM_MODE": "fake" if args.simulated else "live",
        "KOODU_TEST": "1",
    }
    os.environ |= env
    config.use(config.load(config.read_env() | env))
    db.init()
    asyncio.run(main(args.simulated))
