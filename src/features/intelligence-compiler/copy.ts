import type { Locale } from './wireSchema';
export const cardCopy: Record<Locale, { above: string; partial: string; unmarked: string; missing: string; schedule: string; viewSource: string; hideSource: string; retrieved: string; librarySnapshot: string; libraryBorrowers: string; overdueDays: string; libraryLoans: string }> = {
  'en-IN': { librarySnapshot: 'Current loans as of', libraryBorrowers: 'Borrowers', overdueDays: 'days overdue', libraryLoans: 'overdue loans', above: 'Overdue balance strictly above', partial: 'Partially marked', unmarked: 'Unmarked', missing: 'missing marks', schedule: 'Timetable-enabled days', viewSource: 'View source', hideSource: 'Hide source', retrieved: 'Retrieved' },
  'te-IN': { librarySnapshot: 'ఈ తేదీ నాటికి పుస్తకాల రుణాలు', libraryBorrowers: 'పుస్తకాలు తీసుకున్నవారు', overdueDays: 'గడువు దాటిన రోజులు', libraryLoans: 'గడువు దాటిన రుణాలు', above: 'గడువు దాటిన బకాయి కంటే ఎక్కువ', partial: 'పాక్షికంగా నమోదైంది', unmarked: 'నమోదు కాలేదు', missing: 'నమోదు కాని హాజరు', schedule: 'టైమ్‌టేబుల్ అమలయ్యే రోజులు', viewSource: 'మూలం చూడండి', hideSource: 'మూలం దాచండి', retrieved: 'సేకరించిన సమయం' },
  'hi-IN': { librarySnapshot: 'इस तारीख को वर्तमान ऋण', libraryBorrowers: 'उधारकर्ता', overdueDays: 'दिन अतिदेय', libraryLoans: 'अतिदेय ऋण', above: 'बकाया राशि से अधिक', partial: 'आंशिक रूप से दर्ज', unmarked: 'दर्ज नहीं', missing: 'अनुपलब्ध उपस्थिति प्रविष्टियाँ', schedule: 'समय सारणी लागू होने वाले दिन', viewSource: 'स्रोत देखें', hideSource: 'स्रोत छिपाएँ', retrieved: 'प्राप्त समय' },
};

const screenTranslations: Record<string, readonly [string, string]> = {
  "Notice status": ["ప్రకటనల స్థితి", "सूचना स्थिति"],
  "Issued certificates": ["జారీ చేసిన ధ్రువపత్రాలు", "जारी प्रमाणपत्र"],
  "Diary coverage": ["డైరీ నమోదు", "डायरी कवरेज"],
  "Upcoming events": ["రాబోయే కార్యక్రమాలు", "आगामी कार्यक्रम"],
  "Missing marks": ["నమోదు కాని మార్కులు", "अनुपलब्ध अंक"],
  "Syllabus coverage": ["సిలబస్ పురోగతి", "पाठ्यक्रम प्रगति"],
  "Assignment completion": ["అసైన్‌మెంట్ సమర్పణలు", "असाइनमेंट पूर्णता"],
  "Student intervention status": ["విద్యార్థి జోక్యాల స్థితి", "विद्यार्थी हस्तक्षेप स्थिति"],
  "Compare with last month": ["గత నెలతో పోల్చు", "पिछले महीने से तुलना करें"],
  "Open report screen": ["నివేదిక స్క్రీన్ తెరవండి", "रिपोर्ट स्क्रीन खोलें"],
  "Voice settings": ["వాయిస్ సెట్టింగ్‌లు", "आवाज़ की सेटिंग"],
  "Download offline dictation": ["ఆఫ్‌లైన్ డిక్టేషన్ డౌన్‌లోడ్", "ऑफ़लाइन डिक्टेशन डाउनलोड करें"],
  "Downloading offline dictation…": ["ఆఫ్‌లైన్ డిక్టేషన్ డౌన్‌లోడ్ అవుతోంది…", "ऑफ़लाइन डिक्टेशन डाउनलोड हो रहा है…"],
  "This download uses about 60 MB. Continue on this connection?": ["ఈ డౌన్‌లోడ్‌కు సుమారు 60 MB అవసరం. ఈ కనెక్షన్‌తో కొనసాగాలా?", "इस डाउनलोड में लगभग 60 MB लगेंगे। इस कनेक्शन पर जारी रखें?"],
  "Cancel": ["రద్దు", "रद्द करें"],
  "Download": ["డౌన్‌లోడ్", "डाउनलोड करें"],
  "Offline dictation ready": ["ఆఫ్‌లైన్ డిక్టేషన్ సిద్ధం", "ऑफ़लाइन डिक्टेशन तैयार है"],
  "Using device microphone": ["పరికరం డిక్టేషన్ వాడుతోంది", "डिवाइस डिक्टेशन चालू है"],
  "Use device microphone": ["పరికరం మైక్ వాడండి", "डिवाइस माइक्रोफ़ोन इस्तेमाल करें"],
  "Online Telugu microphone": ["ఆన్‌లైన్ తెలుగు మైక్", "ऑनलाइन तेलुगु माइक"],
  "Enable online Telugu": ["ఆన్‌లైన్ తెలుగు మైక్ ఆన్ చేయండి", "ऑनलाइन तेलुगु माइक चालू करें"],
  "Sarvam processes your recording online. You can switch to the device microphone anytime.": ["మీ రికార్డింగ్‌ను Sarvam ఆన్‌లైన్‌లో వచనంగా మారుస్తుంది. మీరు ఎప్పుడైనా పరికరం మైక్‌కు మారవచ్చు.", "Sarvam आपकी रिकॉर्डिंग को ऑनलाइन टेक्स्ट में बदलता है। आप कभी भी डिवाइस के माइक पर जा सकते हैं।"],
  "Online Telugu needs an internet connection.": ["ఆన్‌లైన్ తెలుగు మైక్‌కు ఇంటర్నెట్ కనెక్షన్ అవసరం.", "ऑनलाइन तेलुगु माइक के लिए इंटरनेट चाहिए।"],
  "Online Telugu could not transcribe this recording.": ["ఈ రికార్డింగ్‌ను ఆన్‌లైన్‌లో వచనంగా మార్చలేకపోయాం.", "इस रिकॉर्डिंग को ऑनलाइन टेक्स्ट में नहीं बदला जा सका।"],
  "The monthly online voice limit has been reached.": ["ఈ నెల ఆన్‌లైన్ మైక్ వినియోగ పరిమితి ముగిసింది.", "इस महीने की ऑनलाइन माइक उपयोग सीमा पूरी हो गई है।"],
  "Cancel transcription": ["వచన మార్పిడిని రద్దు చేయండి", "ट्रांसक्रिप्शन रद्द करें"],
  "Use offline dictation": ["ఆఫ్‌లైన్ డిక్టేషన్ వాడండి", "ऑफ़लाइन डिक्टेशन इस्तेमाल करें"],
  "Remove model": ["మోడల్ తొలగించండి", "मॉडल हटाएँ"],
  "Free some storage and try again.": ["కొంత నిల్వ ఖాళీ చేసి మళ్లీ ప్రయత్నించండి.", "कुछ जगह खाली करके फिर कोशिश करें।"],
  "Offline dictation download failed.": ["ఆఫ్‌లైన్ డిక్టేషన్ డౌన్‌లోడ్ కాలేదు.", "ऑफ़लाइन डिक्टेशन डाउनलोड नहीं हो सका।"],
  "Could not remove offline dictation.": ["ఆఫ్‌లైన్ డిక్టేషన్ తొలగించలేకపోయాం.", "ऑफ़लाइन डिक्टेशन हटाया नहीं जा सका।"],
  "Offline dictation could not transcribe this recording.": ["ఈ రికార్డింగ్‌ను వచనంగా మార్చలేకపోయాం.", "इस रिकॉर्डिंग को टेक्स्ट में नहीं बदला जा सका।"],
  "Transcribing…": ["మాటలు వచనంగా మారుతున్నాయి…", "रिकॉर्डिंग टेक्स्ट में बदली जा रही है…"],
  "Starting microphone…": ["మైక్ తెరుస్తోంది…", "माइक्रोफ़ोन चालू हो रहा है…"],
  "Review your transcript": ["మీరు చెప్పిన వచనాన్ని సరిచూడండి", "अपना ट्रांसक्रिप्ट जाँचें"],
  "Cancel recording": ["రికార్డింగ్‌ను రద్దు చేయండి", "रिकॉर्डिंग रद्द करें"],
  "Preparing voice…": ["చదవడానికి సిద్ధమవుతోంది…", "आवाज़ तैयार हो रही है…"],
  "Local dictation is unavailable for this language. Type your question.": ["ఈ భాషలో పరికరంలోనే మాటలను వచనంగా మార్చే సదుపాయం అందుబాటులో లేదు. మీ ప్రశ్నను టైప్ చేయండి.", "इस भाषा में डिवाइस पर बोलकर लिखना उपलब्ध नहीं है। अपना सवाल टाइप करें।"],
  "Choose what you said, or edit the question.": ["మీరు చెప్పిన వాక్యాన్ని ఎంచుకోండి లేదా ప్రశ్నను సవరించండి.", "जो आपने कहा उसे चुनें या सवाल संपादित करें।"],
  "Shorten the question to 300 characters.": ["ప్రశ్నను 300 అక్షరాలకు కుదించండి.", "सवाल 300 अक्षरों तक छोटा करें।"],
  "School records": [
    "పాఠశాల రికార్డులు",
    "स्कूल रिकॉर्ड"
  ],
  "Reports": [
    "నివేదికలు",
    "रिपोर्ट"
  ],
  "History": [
    "సంభాషణలు",
    "इतिहास"
  ],
  "Find a report": [
    "నివేదికను వెతకండి",
    "रिपोर्ट खोजें"
  ],
  "Checking report access…": [
    "నివేదిక అనుమతులను పరిశీలిస్తున్నాం…",
    "रिपोर्ट की अनुमति जाँची जा रही है…"
  ],
  "Could not refresh report access. Reopen Reports to retry.": [
    "అనుమతులను నవీకరించలేకపోయాం. నివేదికలను మళ్లీ తెరవండి.",
    "रिपोर्ट की अनुमति ताज़ा नहीं हो सकी। रिपोर्ट फिर खोलें।"
  ],
  "No reports match your search.": [
    "మీ శోధనకు సరిపోయే నివేదికలు లేవు.",
    "आपकी खोज से कोई रिपोर्ट मेल नहीं खाती।"
  ],
  "New conversation": [
    "కొత్త సంభాషణ",
    "नई बातचीत"
  ],
  "No active conversations.": [
    "క్రియాశీల సంభాషణలు లేవు.",
    "कोई सक्रिय बातचीत नहीं है।"
  ],
  "Loading Copilot": [
    "కోపైలట్ లోడ్ అవుతోంది",
    "कोपायलट लोड हो रहा है"
  ],
  "Continue your conversation": [
    "మీ సంభాషణను కొనసాగించండి",
    "अपनी बातचीत जारी रखें"
  ],
  "Ask about school records": [
    "పాఠశాల రికార్డుల గురించి అడగండి",
    "स्कूल रिकॉर्ड के बारे में पूछें"
  ],
  "Copilot unavailable": [
    "కోపైలట్ అందుబాటులో లేదు",
    "कोपायलट उपलब्ध नहीं है"
  ],
  "Try a question about school records.": [
    "పాఠశాల రికార్డుల గురించి ఒక ప్రశ్న అడగండి.",
    "स्कूल रिकॉर्ड के बारे में एक प्रश्न पूछें।"
  ],
  "Fewer examples": [
    "తక్కువ ఉదాహరణలు",
    "कम उदाहरण"
  ],
  "More examples": [
    "మరిన్ని ఉదాహరణలు",
    "और उदाहरण"
  ],
  "Retry connection": [
    "మళ్లీ కనెక్ట్ చేయండి",
    "दोबारा कनेक्ट करें"
  ],
  "Close": [
    "మూసివేయండి",
    "बंद करें"
  ],
  "Stop speaking": [
    "చదవడం ఆపండి",
    "बोलना रोकें"
  ],
  "Speak answer": [
    "సమాధానం చదవండి",
    "जवाब सुनें"
  ],
  "Unmute": [
    "శబ్దం ఆన్ చేయండి",
    "आवाज़ चालू करें"
  ],
  "Mute": [
    "శబ్దం ఆఫ్ చేయండి",
    "आवाज़ बंद करें"
  ],
  "Feedback saved": [
    "అభిప్రాయం సేవ్ అయింది",
    "प्रतिक्रिया सहेजी गई"
  ],
  "Helpful": [
    "ఉపయోగపడింది",
    "उपयोगी"
  ],
  "Needs work": [
    "మెరుగుదల అవసరం",
    "सुधार चाहिए"
  ],
  "Live transcription": [
    "మాటల లిప్యంతరీకరణ",
    "बोले गए शब्द"
  ],
  "School question": [
    "పాఠశాల ప్రశ్న",
    "स्कूल का प्रश्न"
  ],
  "Listening…": [
    "వింటున్నాం…",
    "सुन रहे हैं…"
  ],
  "Ask a school question": [
    "పాఠశాల గురించి అడగండి",
    "स्कूल के बारे में पूछें"
  ],
  "Stop microphone": [
    "మైక్రోఫోన్ ఆపండి",
    "माइक्रोफ़ोन बंद करें"
  ],
  "Start microphone": [
    "మైక్రోఫోన్ ప్రారంభించండి",
    "माइक्रोफ़ोन चालू करें"
  ],
  "Send question": [
    "ప్రశ్న పంపండి",
    "प्रश्न भेजें"
  ],
  "Send": [
    "పంపండి",
    "भेजें"
  ],
  "Back": [
    "వెనుకకు",
    "पीछे"
  ],
  "Copilot is unavailable for this account.": [
    "ఈ ఖాతాకు కోపైలట్ అందుబాటులో లేదు.",
    "इस खाते के लिए कोपायलट उपलब्ध नहीं है।"
  ],
  "Could not connect to Copilot. Try again.": [
    "కోపైలట్‌కు కనెక్ట్ కాలేకపోయాం. మళ్లీ ప్రయత్నించండి.",
    "कोपायलट से कनेक्ट नहीं हो सका। फिर प्रयास करें।"
  ],
  "Feedback could not be saved. Try again.": [
    "అభిప్రాయం సేవ్ కాలేదు. మళ్లీ ప్రయత్నించండి.",
    "प्रतिक्रिया सहेजी नहीं जा सकी। फिर प्रयास करें।"
  ],
  "This conversation expired. Ask the full question to start a new one.": [
    "ఈ సంభాషణ గడువు ముగిసింది. కొత్తది ప్రారంభించడానికి పూర్తి ప్రశ్న అడగండి.",
    "इस बातचीत की समय सीमा समाप्त हो गई। नई बातचीत के लिए पूरा प्रश्न पूछें।"
  ],
  "Could not read the answer. Try again.": [
    "సమాధానం చదవలేకపోయాం. మళ్లీ ప్రయత్నించండి.",
    "जवाब पढ़ा नहीं जा सका। फिर प्रयास करें।"
  ],
  "Could not close the conversation.": [
    "సంభాషణను మూసివేయలేకపోయాం.",
    "बातचीत बंद नहीं हो सकी।"
  ],
  "Microphone unavailable. You can type your question.": [
    "మైక్రోఫోన్ అందుబాటులో లేదు. మీ ప్రశ్నను టైప్ చేయండి.",
    "माइक्रोफ़ोन उपलब्ध नहीं है। अपना प्रश्न टाइप करें।"
  ],
  "This answer’s voice is unavailable. The text is still shown.": [
    "ఈ సమాధానానికి శబ్దం అందుబాటులో లేదు. వచనం కనిపిస్తుంది.",
    "इस जवाब की आवाज़ उपलब्ध नहीं है। लिखित जवाब दिख रहा है।"
  ],
  "Hear more": [
    "మరిన్ని వివరాలు వినండి",
    "विस्तार से सुनें"
  ],
  "Retry microphone": [
    "మైక్రోఫోన్ మళ్లీ ప్రయత్నించండి",
    "माइक्रोफ़ोन फिर आज़माएँ"
  ]
};
export function translate(text: string, locale: Locale): string {
  return locale === 'en-IN' ? text : screenTranslations[text]?.[locale === 'te-IN' ? 0 : 1] ?? text;
}
