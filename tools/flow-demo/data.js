/* Sample people, courtyards, words and pictures. All of it is made up. */
const LIKES = ['Cricket', 'Football', 'Music', 'Movies', 'Cooking', 'Photography', 'Travel', 'Technology', 'Fitness', 'History', 'Gardening', 'Festivals', 'Family stories', 'Art', 'Gaming']
const LANGS = { en: ['English', 'English'], ta: ['Tamil', 'தமிழ்'], hi: ['Hindi', 'हिन्दी'], kn: ['Kannada', 'ಕನ್ನಡ'] }
const TYPES = ['Family', 'Cousins', 'Friends', 'College / Hostel', 'Club / Team', 'Fitness', 'Hobby Group', 'Other']

const PEOPLE = {
  meera: ['Meera', 'Meera', 'en', ['Cricket', 'Photography', 'Music']],
  amma: ['Amma Revathi', 'Amma', 'ta', ['Cooking', 'Festivals', 'Music']],
  appa: ['Appa Suresh', 'Appa', 'en', ['History', 'Travel', 'Cricket']],
  paati: ['Paati Lakshmi', 'Paati', 'ta', ['Cooking', 'Music', 'Family stories']],
  thatha: ['Thatha Raghavan', 'Thatha', 'ta', ['Cricket', 'History', 'Radio']],
  arjun: ['Arjun', 'Arjun', 'en', ['Cricket', 'Technology', 'Movies']],
  karthik: ['Karthik', 'Karthik', 'en', ['Football', 'Gaming']],
  ananya: ['Ananya', 'Ananya', 'en', ['Art', 'Photography']],
  rohit: ['Rohit', 'Rohit', 'en', ['Technology', 'Cricket', 'Music']],
  sneha: ['Sneha', 'Sneha', 'en', ['Movies', 'Travel']],
  aditya: ['Aditya', 'Aditya', 'hi', ['Gaming', 'Technology']],
  nisha: ['Nisha', 'Nisha', 'hi', ['Music', 'Fitness']],
  varun: ['Varun', 'Varun', 'kn', ['Football', 'Fitness']],
  priya: ['Priya', 'Priya', 'en', ['Festivals', 'Photography']],
  nithin: ['Nithin', 'Nithin', 'kn', ['Movies', 'Gaming']],
  divya: ['Divya', 'Divya', 'en', ['Travel', 'Cooking']],
  sanjay: ['Sanjay', 'Sanjay', 'en', ['Cricket', 'Fitness']],
  anu: ['Anu', 'Anu', 'en', ['Art', 'Family stories']],
  rohan: ['Rohan', 'Rohan', 'en', ['Photography', 'Travel']],
  aishwarya: ['Aishwarya', 'Aishwarya', 'ta', ['Photography', 'Art']],
  kabir: ['Kabir', 'Kabir', 'hi', ['Photography', 'Music']],
  tanya: ['Tanya', 'Tanya', 'en', ['Photography', 'Gardening']],
}
const PERSONAS = {
  meera: 'Sends the cricket question',
  thatha: 'Gets it, and answers',
  paati: 'Tells a childhood story in Tamil',
  rohit: 'Shares from the hostel',
}

const SPECIES = {
  tulsi: { name: 'Tulsi', latin: 'Ocimum tenuiflorum', fit: 'Families and close homes', why: 'A plant that has always stood at the heart of a home.', mile: 'Purple flower spikes', grows: ['A seed in the soil', 'Two small leaves', 'A young, scented stem', 'A full bush', 'Purple flower spikes'] },
  pothos: { name: 'Golden Pothos', latin: 'Epipremnum aureum', fit: 'College and hostel friends', why: 'It keeps reaching out, however far apart you live.', mile: 'Long vines trailing down', grows: ['A cutting in the soil', 'The first heart-shaped leaf', 'A few golden leaves', 'Vines over the edge', 'Long vines trailing down'] },
  spider: { name: 'Spider Plant', latin: 'Chlorophytum comosum', fit: 'Cousins and big families', why: 'One plant, many little ones, all still connected.', mile: 'Little plants on long stems', grows: ['A seed in the soil', 'A few thin leaves', 'A small striped fountain', 'A full fountain of leaves', 'Little plants on long stems'] },
  prayer: { name: 'Prayer Plant', latin: 'Maranta leuconeura', fit: 'Clubs and creative groups', why: 'Every leaf is a small work of art, and it moves with the day.', mile: 'All its leaves lifted together', grows: ['A seed in the soil', 'One rolled leaf', 'A few painted leaves', 'A wide, patterned crown', 'All its leaves lifted together'] },
  peperomia: { name: 'Peperomia', latin: 'Peperomia obtusifolia', fit: 'Old friends', why: 'Round, cheerful and very hard to upset. Like good friends.', mile: 'A full crown of new leaves', grows: ['A seed in the soil', 'Two round leaves', 'A small bright cluster', 'A happy crowd of leaves', 'A full crown of new leaves'] },
  hibiscus: { name: 'Hibiscus', latin: 'Hibiscus rosa-sinensis', fit: 'Groups that love a celebration', why: 'For people who turn any day into a festival.', mile: 'Large red flowers', grows: ['A seed in the soil', 'Two small leaves', 'A young shrub', 'A small leafy tree', 'Large red flowers'] },
}
const STAGES = ['Seed', 'Sprout', 'Young', 'Established', 'Flourishing']
const REACH = [0, 15, 35, 60, 90, 120]

const YARDS = {
  family: { name: 'Namma Veedu', type: 'Family', about: 'Four generations of opinions, one house in Chennai.', species: 'tulsi', points: 86, vit: 'active', members: ['meera', 'amma', 'appa', 'paati', 'thatha', 'arjun', 'karthik', 'ananya'] },
  college: { name: 'VIT Room 204', type: 'College', about: 'Same hostel room, same mess food, different cities now.', species: 'pothos', points: 74, vit: 'active', members: ['meera', 'rohit', 'sneha', 'aditya', 'nisha', 'varun'] },
  cousins: { name: 'Sunday Cousins', type: 'Cousins', about: 'Every summer at the same house.', species: 'spider', points: 97, vit: 'active', members: ['meera', 'priya', 'nithin', 'divya', 'sanjay', 'anu'] },
  club: { name: 'Shutter Squad', type: 'Photography', about: 'Five people, one shared love of good light.', species: 'prayer', points: 44, vit: 'quiet', members: ['meera', 'rohan', 'aishwarya', 'kabir', 'tanya'] },
}

const QUESTS = {
  family: { title: 'Ask Thatha Raghavan about his favourite childhood game.', body: 'He will say he does not remember. Then he will tell you for an hour.', mins: 5, steps: ['Call him, or sit beside him.', 'Ask which game he played until it was dark.', 'Record his answer, if he says that is fine.'], kind: 'memory' },
  college: { title: 'Share one unexpected thing that happened on campus today.', body: 'The smaller the better. A dog in the lecture hall counts.', mins: 3, steps: ['Think of the one thing you would tell the room.', 'Say it out loud, or send a photo of it.'], kind: 'moment' },
  cousins: { title: 'Guess when this old family photograph was taken.', body: 'Nobody wrote the year on the back. Look at the lights.', mins: 2, steps: ['Look at the photograph.', 'Pick the year you believe.', 'Ask an older cousin if you were right.'], kind: 'guess', photo: 'festival', years: ['1989', '1996', '2003'], right: '1996' },
  club: { title: 'Capture the same colour from five different perspectives.', body: 'Agree on a colour. Each of you finds it somewhere else.', mins: 10, steps: ['Agree on one colour.', 'Find it where you are.', 'Share the photo with the courtyard.'], kind: 'moment' },
  mine: { title: 'Tell each other what a perfect Sunday looks like.', body: 'Start with breakfast. It usually goes on from there.', mins: 5, steps: ['Ask one person in the courtyard.', 'Tell them yours too.', 'Record it, if you would like to keep it.'], kind: 'memory' },
}

const T0 = new Date(2026, 11, 27, 18, 10).getTime()
const ago = (days, h, m) => { const d = new Date(T0); d.setDate(d.getDate() - days); d.setHours(h, m); return d.getTime() }
const RADIO_TA = 'காலையில் ஐந்து மணிக்கு என் அப்பா வானொலியைப் போடுவார். காபி வாசனையும் பாட்டும் ஒன்றாக வரும். இன்றும் அந்தப் பாட்டைக் கேட்டால் அந்த வீட்டுக்கே போய்விடுவேன்.'

/** One record for each thing people did. The journal, Moments, Memories and wraps all read these. */
const ITEMS = [
  { id: 'f1', g: 'family', kind: 'moment', by: 'amma', at: ago(0, 13, 10), photo: 'dosa', text: 'My dosa became a map', love: ['appa'], laugh: ['arjun', 'ananya'], replies: [['arjun', 'That is clearly Sri Lanka at the bottom.'], ['paati', 'Next time, less water in the batter.']] },
  { id: 'f2', g: 'family', kind: 'memory', voice: 48, by: 'paati', at: ago(0, 10, 5), lang: 'ta', title: 'காலை வானொலி', title_en: 'The morning radio', text: RADIO_TA, en: 'At five every morning my father would switch on the radio. The smell of coffee and the song would come together. Even today, if I hear that song, I am back in that house.', love: ['amma', 'meera'], laugh: [], replies: [['ananya', 'Which song was it, Paati?'], ['paati', 'Suprabhatam, kanna. What else at five in the morning?']] },
  { id: 'f3', g: 'family', kind: 'game', by: 'arjun', at: ago(1, 21, 0), names: ['meera', 'arjun', 'karthik', 'ananya'], text: 'The photo was Appa’s first office. Ananya guessed it.', love: [], laugh: ['karthik'], replies: [] },
  { id: 'f4', g: 'family', kind: 'quest', by: 'arjun', at: ago(1, 19, 30), text: 'Ask Appa what he bought with his first salary.', note: 'A pressure cooker. For Paati.', love: ['appa', 'paati'], laugh: [], replies: [] },
  { id: 'f5', g: 'family', kind: 'moment', by: 'meera', at: ago(1, 8, 20), photo: 'coffee', text: 'Finally tastes like Paati’s', love: ['paati', 'amma'], laugh: [], replies: [['paati', 'Did you warm the tumbler first?']] },
  { id: 'f6', g: 'family', kind: 'talk', by: 'appa', at: ago(2, 18, 45), to: 'thatha', like: 'History', text: 'Thatha, what was the first film you saw in a theatre?', love: [], laugh: ['arjun'], replies: [['thatha', 'I do not remember the film. I remember the murukku, and that we walked home four miles singing.']] },
  { id: 'f7', g: 'family', kind: 'stage', at: ago(3, 9, 0), stage: 3, love: [], laugh: [], replies: [] },
  { id: 'f8', g: 'family', kind: 'moment', by: 'appa', at: ago(3, 7, 15), photo: 'hibiscus', text: 'First ones this winter', love: ['amma', 'paati'], laugh: [], replies: [] },
  { id: 'f9', g: 'family', kind: 'moment', by: 'ananya', at: ago(5, 20, 30), photo: 'festival', text: 'Our street, all lit up', love: ['amma', 'meera'], laugh: [], replies: [] },
  { id: 'f10', g: 'family', kind: 'memory', by: 'appa', at: ago(6, 21, 10), lang: 'en', title: 'A second-hand scooter', text: 'It was light blue, and the horn only worked when it rained. I drove it home so slowly that a boy on a cycle overtook me and waved.', love: ['amma'], laugh: ['arjun', 'karthik'], replies: [['amma', 'You also stopped to show it to the tea shop.']] },
  { id: 'f11', g: 'family', kind: 'memory', old: true, photo: 'oldhouse', by: 'amma', at: ago(8, 11, 0), lang: 'en', title: 'The house with the long verandah', text: 'Eleven of us slept on this verandah every May. The one nearest the steps had to fetch the milk.', love: ['appa', 'thatha'], laugh: [], replies: [] },

  { id: 'c1', g: 'college', kind: 'moment', by: 'sneha', at: ago(0, 0, 40), photo: 'maggi', text: 'One kadai, six forks, no plates', love: ['nisha'], laugh: ['rohit', 'varun'], replies: [['varun', 'Who took the last bite? I know who took the last bite.']] },
  { id: 'c2', g: 'college', kind: 'quest', by: 'aditya', at: ago(1, 22, 15), text: 'Send the worst photo from the first year.', note: 'It was all six of us. Nobody was spared.', love: [], laugh: ['sneha', 'nisha'], replies: [] },
  { id: 'c3', g: 'college', kind: 'memory', by: 'nisha', at: ago(2, 23, 30), lang: 'en', title: 'The night before the fest', text: 'The stage lights failed, so Rohit parked two bikes in front and switched on the headlights. We rehearsed until the batteries died.', love: ['rohit', 'meera'], laugh: [], replies: [['rohit', 'One of those bikes was not mine.']] },
  { id: 'c4', g: 'college', kind: 'moment', by: 'aditya', at: ago(4, 17, 50), photo: 'beach', text: 'One day, no phones. Almost.', love: ['sneha'], laugh: ['nisha'], replies: [] },
  { id: 'c5', g: 'college', kind: 'game', by: 'varun', at: ago(5, 21, 40), names: ['rohit', 'varun', 'sneha'], text: 'Rohit named the canteen from one tile.', love: [], laugh: ['aditya'], replies: [] },
  { id: 'c6', g: 'college', kind: 'stage', at: ago(7, 9, 0), stage: 3, love: [], laugh: [], replies: [] },

  { id: 's1', g: 'cousins', kind: 'moment', by: 'divya', at: ago(0, 9, 25), photo: 'terrace', text: 'Same terrace, ten years later', love: ['anu'], laugh: [], replies: [['sanjay', 'I can still feel that floor in my back.']] },
  { id: 's2', g: 'cousins', kind: 'moment', by: 'anu', at: ago(1, 16, 30), photo: 'kites', text: 'Mine is the one in front. For now.', love: ['divya'], laugh: ['nithin'], replies: [] },
  { id: 's3', g: 'cousins', kind: 'memory', voice: 31, by: 'priya', at: ago(2, 20, 0), lang: 'en', title: 'Eleven in one car', text: 'Sanjay sat on the gear box and announced every speed breaker like a train station. We still say “next stop, Thanjavur” at every bump.', love: ['sanjay', 'meera'], laugh: ['nithin'], replies: [] },
  { id: 's4', g: 'cousins', kind: 'moment', by: 'nithin', at: ago(4, 6, 50), photo: 'rangoli', text: 'Four hours and one argument', love: ['priya', 'divya'], laugh: ['anu'], replies: [] },
  { id: 's5', g: 'cousins', kind: 'stage', at: ago(6, 9, 0), stage: 4, love: [], laugh: [], replies: [] },
  { id: 's6', g: 'cousins', kind: 'memory', old: true, photo: 'train', by: 'sanjay', at: ago(9, 15, 0), lang: 'en', title: 'The window seat', text: 'We drew lots for the window seat before the train reached the platform. Anu won every year. We have questions.', love: ['anu'], laugh: ['divya'], replies: [] },

  { id: 'k1', g: 'club', kind: 'moment', by: 'tanya', at: ago(5, 18, 20), photo: 'sunset', text: 'Orange, from the bus stop', love: ['kabir'], laugh: [], replies: [] },
  { id: 'k2', g: 'club', kind: 'moment', by: 'rohan', at: ago(6, 19, 0), photo: 'diya', text: 'Orange, seven small lamps', love: ['aishwarya', 'tanya'], laugh: [], replies: [] },
  { id: 'k3', g: 'club', kind: 'memory', by: 'aishwarya', at: ago(8, 21, 0), lang: 'en', title: 'My first roll of film', text: 'All thirty-six were blurred. I framed the least blurred one, and people still ask me who the artist is.', love: ['tanya'], laugh: ['kabir'], replies: [] },
  { id: 'k4', g: 'club', kind: 'stage', at: ago(12, 9, 0), stage: 2, love: [], laugh: [], replies: [] },
]
const SNAPS = { family: ['arjun', 'fan', 'Same view since breakfast'], college: ['varun', 'stove', 'Nobody tell the warden'] }
const SCENES = ['carrom', 'coffee', 'rangoli', 'maggi', 'kites', 'sunset', 'train', 'terrace']

/** A sample happening, a question and a follow-up for each interest. */
const TOPICS = {
  Cricket: [['An important India cricket match is coming up.', 'Ask {full} about the most memorable cricket match they have watched.', 'Where were you, and who was shouting the loudest?'], ['A sample local tournament starts this weekend.', 'Ask {full} who taught them to hold a bat.', 'What did you use when there was no bat?']],
  Football: [['A sample five-a-side match is on this Sunday.', 'Ask {full} about the best goal they have ever seen up close.', 'Was it on purpose?']],
  Music: [['The December music season is on in Chennai.', 'Ask {full} which song they can sing from beginning to end.', 'Who did you first hear it from?'], ['An old favourite was on the radio this morning.', 'Ask {full} for the song that means home.', 'Will you hum the first line?']],
  Movies: [['A sample re-release of an old film is in theatres.', 'Ask {full} which film they have watched the most times.', 'Which dialogue do you still say at home?']],
  Cooking: [['It is the season for fresh green peas.', 'Ask {full} for the one dish they never measure.', 'How do you know when it is done?']],
  Photography: [['The evening light is good this week.', 'Ask {full} about a photo they wish had been taken.', 'What was just outside the frame?']],
  Travel: [['A long weekend is on the way.', 'Ask {full} about a journey that went wrong in a good way.', 'Would you do it again?']],
  Technology: [['A sample gadget sale begins today.', 'Ask {full} what the first computer they used was like.', 'What did you do on it first?']],
  Fitness: [['A sample morning run is planned at the beach.', 'Ask {full} what gets them out of bed on a cold morning.', 'Who would you take along?']],
  History: [['A museum near you has a sample evening open to all.', 'Ask {full} what the street looked like when they were ten.', 'What is still there?']],
  Gardening: [['It is a good week to repot plants.', 'Ask {full} which plant they have kept alive the longest.', 'What is the secret?']],
  Festivals: [['Pongal is less than three weeks away.', 'Ask {full} what Pongal morning smelled like at home.', 'What was your job that day?']],
  'Family stories': [['An old photo album came out of the cupboard.', 'Ask {full} for the family story they tell best.', 'Who tells it differently?']],
  Art: [['A sample kolam contest is on in the neighbourhood.', 'Ask {full} what they liked to draw as a child.', 'Do you still have one?']],
  Gaming: [['A sample game night is planned for Friday.', 'Ask {full} which game they always win.', 'Will you teach me?']],
  Radio: [['An old radio programme is being played again.', 'Ask {full} what the whole street listened to together.', 'Whose radio was it?']],
}
/** What people say back, in the sample. */
const ANSWERS = {
  Cricket: 'Ah, I remember watching India play in the old days. We used to listen to the commentary on the radio.',
  Football: 'It went in off somebody’s back. We still call it the greatest goal of all time.',
  Music: 'My mother sang it while she drew water. I did not know I had learnt it until I sang it to you.',
  Movies: 'Eleven times, and I cried at the same scene every time. Do not tell your brother.',
  Cooking: 'You listen. When the mustard stops talking, it is time.',
  Photography: 'The day you came home from the hospital. We were all looking at you, nobody at the camera.',
  Travel: 'We got off at the wrong station and stayed three days. Best holiday we ever had.',
  Technology: 'It took four minutes to start. I made tea in between, every single day.',
  Fitness: 'Honestly? The tea stall at the end of the run.',
  History: 'There was one bus, one banyan and one shop. The shop knew everybody’s business.',
  Gardening: 'Leave it alone, mostly. People are the same.',
  Festivals: 'Wood smoke, jaggery and new cotton. My job was to shout when the pot boiled over.',
  'Family stories': 'The one about the goat and the wedding saree. Sit down, this will take time.',
  Art: 'Buses. Only buses. My mother kept one, I think.',
  Gaming: 'Carrom. I will teach you, but I will not let you win.',
  Radio: 'The cricket, of course. One radio on the wall, and the whole street standing under it.',
}
/** What a "recording" turns into, for each person and language. */
const TRANSCRIPTS = {
  paati_ta: ['மொட்டை மாடி அப்பளம்', 'சின்ன வயதில் மொட்டை மாடியில் அப்பளம் காய வைப்போம். காக்கா வராமல் பார்க்க என்னை நிறுத்துவார்கள். பாதி அப்பளத்தை நானே சாப்பிட்டுவிடுவேன்.', 'When I was small we dried appalams on the terrace. They made me stand guard against the crows. I would eat half of them myself.', 'Appalams on the terrace'],
  thatha_ta: ['கில்லி தாண்டு', 'இருட்டும் வரை கில்லி விளையாடுவோம். கில்லி தெரியாமல் போன பிறகு சத்தத்தை வைத்து விளையாடுவோம்.', 'We played gilli danda until it was dark. When we could not see the gilli any more, we played by its sound.', 'Gilli danda'],
  en: ['The last laddu', 'Thatha used to hide the last laddu, and then help us look for it. I was ten before I worked it out.'],
  quest: ['Thatha’s favourite game', 'Thatha says it was gilli danda. They played until it was too dark to see the gilli, and then they played by its sound.'],
  rohit_en: ['One phone torch', 'The power went the night before our last exam. Six of us studied under one phone torch, and talked about everything except the exam.'],
  ta: ['கடைசி லட்டு', 'தாத்தா கடைசி லட்டை ஒளித்து வைத்துவிட்டு, எங்களோடு சேர்ந்து தேடுவார். எனக்கு அது புரிய பத்து வயதானது.', 'Thatha used to hide the last laddu, and then look for it with us. I was ten before I worked it out.', 'The last laddu'],
  hi: ['आख़िरी लड्डू', 'दादाजी आख़िरी लड्डू छिपा देते थे और फिर हमारे साथ उसे ढूँढते थे। यह समझने में मुझे दस साल लगे।', 'Grandfather used to hide the last laddu, and then look for it with us. It took me ten years to work it out.', 'The last laddu'],
  kn: ['ಕೊನೆಯ ಲಾಡು', 'ತಾತ ಕೊನೆಯ ಲಾಡು ಬಚ್ಚಿಟ್ಟು, ನಮ್ಮ ಜೊತೆಯೇ ಹುಡುಕುತ್ತಿದ್ದರು. ಅದು ನನಗೆ ಅರ್ಥವಾಗಲು ಹತ್ತು ವರ್ಷ ಬೇಕಾಯಿತು.', 'Grandfather used to hide the last laddu, and then look for it with us. It took me ten years to work it out.', 'The last laddu'],
}
const BACK = {
  memory: ['I can hear you saying this.', 'I had never heard this one!', 'Tell the rest on Sunday, please.'],
  moment: ['Save some for me.', 'Where is this? I am coming.', 'This made my day.'],
  talk: ['Now I want to hear the whole story.', 'You never told us this!'],
}
const CALLS = {
  ta: [['k', 'வணக்கம்! உங்கள் குடும்பத்திலிருந்து கூடு அழைக்கிறது. இப்போது பேசலாமா?', 'Vanakkam! This is Koodu, calling from your family. Is this a good time?'], ['t', 'பேசலாம், சொல்லுங்கள்.', 'Yes, tell me.'], ['k', 'மீரா கேட்கிறார்: சின்ன வயதில் உங்களுக்குப் பிடித்த விளையாட்டு எது?', 'Meera asks: what was your favourite game as a child?'], ['t', 'கில்லி தாண்டு! கில்லி தெரியாமல் போகும் வரை விளையாடுவோம்.', 'Gilli danda! We played until we could not see the gilli.'], ['k', 'இதைக் குடும்பத்திற்கு அனுப்பலாமா?', 'Shall I send this to the family?'], ['t', 'அனுப்புங்கள். மீராவை நேரத்துக்குச் சாப்பிடச் சொல்லுங்கள்.', 'Send it. And tell Meera to eat on time.']],
  en: [['k', 'Vanakkam! This is Koodu, calling from your family. Is this a good time?'], ['t', 'Yes, yes, tell me.'], ['k', 'Meera asks: what was your favourite game as a child?'], ['t', 'Gilli danda! We played until we could not see the gilli.'], ['k', 'Shall I send this to the family?'], ['t', 'Send it. And tell Meera to eat on time.']],
  hi: [['k', 'नमस्ते! मैं कूडु हूँ, आपके परिवार की ओर से। क्या अभी बात कर सकते हैं?', 'Namaste! This is Koodu, calling from your family. Is this a good time?'], ['t', 'हाँ हाँ, बोलिए।', 'Yes, yes, tell me.'], ['k', 'मीरा पूछ रही हैं: बचपन में आपका पसंदीदा खेल कौन-सा था?', 'Meera asks: what was your favourite game as a child?'], ['t', 'गिल्ली डंडा! जब तक गिल्ली दिखनी बंद न हो जाए, हम खेलते थे।', 'Gilli danda! We played until we could not see the gilli.'], ['k', 'क्या यह परिवार को भेज दूँ?', 'Shall I send this to the family?'], ['t', 'भेज दीजिए। और मीरा से कहिए, समय पर खाना खाए।', 'Send it. And tell Meera to eat on time.']],
  kn: [['k', 'ನಮಸ್ಕಾರ! ನಿಮ್ಮ ಕುಟುಂಬದಿಂದ ಕೂಡು ಕರೆ ಮಾಡುತ್ತಿದೆ. ಈಗ ಮಾತನಾಡಬಹುದೇ?', 'Namaskara! This is Koodu, calling from your family. Is this a good time?'], ['t', 'ಹೌದು, ಹೇಳಿ.', 'Yes, tell me.'], ['k', 'ಮೀರಾ ಕೇಳುತ್ತಿದ್ದಾರೆ: ಚಿಕ್ಕಂದಿನಲ್ಲಿ ನಿಮ್ಮ ಮೆಚ್ಚಿನ ಆಟ ಯಾವುದು?', 'Meera asks: what was your favourite game as a child?'], ['t', 'ಚಿನ್ನಿ ದಾಂಡು! ಚಿನ್ನಿ ಕಾಣದಾಗುವವರೆಗೂ ಆಡುತ್ತಿದ್ದೆವು.', 'Gilli danda! We played until we could not see the gilli.'], ['k', 'ಇದನ್ನು ಕುಟುಂಬಕ್ಕೆ ಕಳುಹಿಸಲೇ?', 'Shall I send this to the family?'], ['t', 'ಕಳುಹಿಸಿ. ಮೀರಾಗೆ ಸಮಯಕ್ಕೆ ಸರಿಯಾಗಿ ಊಟ ಮಾಡಲು ಹೇಳಿ.', 'Send it. And tell Meera to eat on time.']],
}
const THROW = {
  photo: 'oldhouse', ask: 'Whose house is this?', answer: 'Thatha’s old house in Kumbakonam', right: /kumbakonam|thatha|raghavan|grand ?(pa|father)/i,
  clues: ['There was a tulsi by the steps long before there was a gate.', 'Eleven people slept on this verandah every May.', 'You could hear the temple bells of Kumbakonam from the well.'],
  others: [['arjun', 'Appa’s old school?'], ['karthik', 'A temple guest house'], ['ananya', 'Thatha’s house in Kumbakonam!']],
}
const SMALL_GAMES = {
  film: ['Name the film', 'Five small pictures, one film.', '🦁 👑 🌅 🐗 🎶', ['The Lion King', 'Sholay', 'Jungle Book'], 0],
  riddle: ['Riddles', 'The kind your grandmother asked.', 'I have a green coat, a white shirt and red insides, full of black buttons. What am I?', ['A papaya', 'A watermelon', 'A guava'], 1],
  two: ['Two true, one not', 'How well do you know your people?', 'Which one is not true about Appa Suresh?', ['His first scooter was light blue', 'He stopped at the tea shop to show it off', 'He won a race on it'], 2],
}

/** Words of the app itself, where a translation is written. Everything else stays in English. */
const WORDS = {
  ta: { 'Your people. Your courtyard. Your memories.': 'உங்கள் மக்கள். உங்கள் முற்றம். உங்கள் நினைவுகள்.', 'Get started': 'தொடங்குங்கள்', 'I have an invite': 'எனக்கு அழைப்பு உள்ளது', 'Try the demo': 'மாதிரியைப் பாருங்கள்', 'Already have an account': 'ஏற்கனவே கணக்கு உள்ளது', 'Choose your language': 'உங்கள் மொழியைத் தேர்ந்தெடுங்கள்', 'What do you enjoy?': 'உங்களுக்கு எதெல்லாம் பிடிக்கும்?', 'Your courtyard': 'உங்கள் முற்றம்', 'Create a courtyard': 'முற்றம் உருவாக்குங்கள்', 'Join a courtyard': 'முற்றத்தில் சேருங்கள்', 'Choose your plant': 'உங்கள் செடியைத் தேர்ந்தெடுங்கள்', 'My courtyards': 'என் முற்றங்கள்', Home: 'முகப்பு', Moments: 'தருணங்கள்', Memories: 'நினைவுகள்', You: 'நீங்கள்', Continue: 'தொடர்க', Back: 'பின் செல்', 'Around the courtyard': 'முற்றத்தில்', 'Take a moment': 'ஒரு தருணம் எடுங்கள்', 'Tell a story': 'ஒரு கதை சொல்லுங்கள்', 'Find a memory': 'நினைவைத் தேடுங்கள்', 'Share a moment': 'ஒரு தருணம் பகிருங்கள்', 'Leave a memory': 'ஒரு நினைவு சொல்லுங்கள்', 'Call a grandparent': 'தாத்தா பாட்டியை அழையுங்கள்', 'Play a game': 'விளையாடுங்கள்', 'Record a memory': 'நினைவைப் பதிவு செய்யுங்கள்', 'I had the conversation': 'நான் பேசிவிட்டேன்', 'Today’s quest': 'இன்றைய செயல்', 'New to you': 'உங்களுக்குப் புதியது', 'Recent moments': 'சமீபத்திய தருணங்கள்', Stories: 'கதைகள்', Wraps: 'வாரத் தொகுப்பு', 'Old photos': 'பழைய படங்கள்', All: 'எல்லாம்', Activities: 'செயல்கள்', Reply: 'பதில்', Language: 'மொழி', 'Let’s do it': 'செய்யலாம்', Cricket: 'கிரிக்கெட்', Football: 'கால்பந்து', Music: 'இசை', Movies: 'திரைப்படங்கள்', Cooking: 'சமையல்', Photography: 'புகைப்படம்', Travel: 'பயணம்', Technology: 'தொழில்நுட்பம்', Fitness: 'உடற்பயிற்சி', History: 'வரலாறு', Gardening: 'தோட்டம்', Festivals: 'திருவிழாக்கள்', 'Family stories': 'குடும்பக் கதைகள்', Art: 'கலை', Gaming: 'கேமிங்', Seed: 'விதை', Sprout: 'முளை', Young: 'இளம் செடி', Established: 'நன்கு வளர்ந்தது', Flourishing: 'செழிப்பு' },
  hi: { 'Your people. Your courtyard. Your memories.': 'आपके लोग। आपका आँगन। आपकी यादें।', 'Get started': 'शुरू करें', 'I have an invite': 'मेरे पास न्योता है', 'Try the demo': 'नमूना देखें', 'Already have an account': 'पहले से खाता है', 'Choose your language': 'अपनी भाषा चुनें', 'What do you enjoy?': 'आपको क्या पसंद है?', 'Your courtyard': 'आपका आँगन', 'Create a courtyard': 'आँगन बनाएँ', 'Join a courtyard': 'आँगन में शामिल हों', 'Choose your plant': 'अपना पौधा चुनें', 'My courtyards': 'मेरे आँगन', Home: 'होम', Moments: 'पल', Memories: 'यादें', You: 'आप', Continue: 'आगे बढ़ें', Back: 'पीछे', 'Around the courtyard': 'आँगन में', 'Take a moment': 'एक पल लें', 'Tell a story': 'कहानी सुनाएँ', 'Find a memory': 'याद ढूँढें', 'Share a moment': 'पल बाँटें', 'Leave a memory': 'याद छोड़ें', 'Call a grandparent': 'दादा-दादी को कॉल', 'Play a game': 'खेल खेलें', 'Record a memory': 'याद रिकॉर्ड करें', 'I had the conversation': 'मैंने बात कर ली', 'Today’s quest': 'आज का काम', 'New to you': 'आपके लिए नया', 'Recent moments': 'हाल के पल', Stories: 'कहानियाँ', Wraps: 'हफ़्ते की झलक', 'Old photos': 'पुरानी फ़ोटो', All: 'सब', Activities: 'गतिविधियाँ', Reply: 'जवाब दें', Language: 'भाषा', 'Let’s do it': 'चलिए करते हैं', Cricket: 'क्रिकेट', Football: 'फ़ुटबॉल', Music: 'संगीत', Movies: 'फ़िल्में', Cooking: 'खाना बनाना', Photography: 'फ़ोटोग्राफ़ी', Travel: 'यात्रा', Technology: 'तकनीक', Fitness: 'फ़िटनेस', History: 'इतिहास', Gardening: 'बाग़वानी', Festivals: 'त्योहार', 'Family stories': 'परिवार की कहानियाँ', Art: 'कला', Gaming: 'गेमिंग', Seed: 'बीज', Sprout: 'अंकुर', Young: 'नन्हा पौधा', Established: 'जमा हुआ', Flourishing: 'खिला हुआ' },
  kn: { 'Your people. Your courtyard. Your memories.': 'ನಿಮ್ಮ ಜನ. ನಿಮ್ಮ ಅಂಗಳ. ನಿಮ್ಮ ನೆನಪುಗಳು.', 'Get started': 'ಪ್ರಾರಂಭಿಸಿ', 'I have an invite': 'ನನ್ನ ಬಳಿ ಆಹ್ವಾನ ಇದೆ', 'Try the demo': 'ಮಾದರಿ ನೋಡಿ', 'Already have an account': 'ಈಗಾಗಲೇ ಖಾತೆ ಇದೆ', 'Choose your language': 'ನಿಮ್ಮ ಭಾಷೆ ಆರಿಸಿ', 'What do you enjoy?': 'ನಿಮಗೆ ಏನು ಇಷ್ಟ?', 'Your courtyard': 'ನಿಮ್ಮ ಅಂಗಳ', 'Create a courtyard': 'ಅಂಗಳ ರಚಿಸಿ', 'Join a courtyard': 'ಅಂಗಳಕ್ಕೆ ಸೇರಿ', 'Choose your plant': 'ನಿಮ್ಮ ಗಿಡ ಆರಿಸಿ', 'My courtyards': 'ನನ್ನ ಅಂಗಳಗಳು', Home: 'ಮುಖಪುಟ', Moments: 'ಕ್ಷಣಗಳು', Memories: 'ನೆನಪುಗಳು', You: 'ನೀವು', Continue: 'ಮುಂದುವರಿಸಿ', Back: 'ಹಿಂದೆ', 'Around the courtyard': 'ಅಂಗಳದಲ್ಲಿ', 'Take a moment': 'ಒಂದು ಕ್ಷಣ ತೆಗೆಯಿರಿ', 'Tell a story': 'ಕಥೆ ಹೇಳಿ', 'Find a memory': 'ನೆನಪು ಹುಡುಕಿ', 'Share a moment': 'ಕ್ಷಣ ಹಂಚಿ', 'Leave a memory': 'ನೆನಪು ಬಿಡಿ', 'Call a grandparent': 'ಅಜ್ಜ ಅಜ್ಜಿಗೆ ಕರೆ', 'Play a game': 'ಆಟ ಆಡಿ', 'Record a memory': 'ನೆನಪು ರೆಕಾರ್ಡ್ ಮಾಡಿ', 'I had the conversation': 'ನಾನು ಮಾತನಾಡಿದೆ', 'Today’s quest': 'ಇಂದಿನ ಕೆಲಸ', 'New to you': 'ನಿಮಗೆ ಹೊಸದು', 'Recent moments': 'ಇತ್ತೀಚಿನ ಕ್ಷಣಗಳು', Stories: 'ಕಥೆಗಳು', Wraps: 'ವಾರದ ನೋಟ', 'Old photos': 'ಹಳೆಯ ಫೋಟೋಗಳು', All: 'ಎಲ್ಲ', Activities: 'ಚಟುವಟಿಕೆಗಳು', Reply: 'ಉತ್ತರಿಸಿ', Language: 'ಭಾಷೆ', 'Let’s do it': 'ಮಾಡೋಣ', Cricket: 'ಕ್ರಿಕೆಟ್', Football: 'ಫುಟ್‌ಬಾಲ್', Music: 'ಸಂಗೀತ', Movies: 'ಸಿನಿಮಾ', Cooking: 'ಅಡುಗೆ', Photography: 'ಛಾಯಾಗ್ರಹಣ', Travel: 'ಪ್ರವಾಸ', Technology: 'ತಂತ್ರಜ್ಞಾನ', Fitness: 'ಫಿಟ್‌ನೆಸ್', History: 'ಇತಿಹಾಸ', Gardening: 'ತೋಟಗಾರಿಕೆ', Festivals: 'ಹಬ್ಬಗಳು', 'Family stories': 'ಕುಟುಂಬದ ಕಥೆಗಳು', Art: 'ಕಲೆ', Gaming: 'ಗೇಮಿಂಗ್', Seed: 'ಬೀಜ', Sprout: 'ಮೊಳಕೆ', Young: 'ಎಳೆ ಗಿಡ', Established: 'ಬೇರೂರಿದೆ', Flourishing: 'ಸೊಂಪಾಗಿದೆ' },
}
