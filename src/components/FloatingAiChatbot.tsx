import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  X,
  Send,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  FlaskConical,
  ShieldAlert,
  History,
  FileUp,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { audioController } from '../lib/audioController';
import AudioPlaybackControls from './AudioPlaybackControls';
import { getWebsiteUiGlossary } from '../../shared/uiGlossary';
import {
  SUPPORTED_LANGUAGES,
  type HistoryOverview,
  type LanguageCode,
  type NavSection,
} from '../types';

interface FloatingAiChatbotProps {
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  history: HistoryOverview | null;
  voiceSpeed?: number;
  onNavigate: (section: NavSection) => void;
}

interface FloatingMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language: LanguageCode;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

interface LocaleChatCopy {
  subtitle: string;
  soilReadyPrefix: string;
  preparing: string;
  greeting: string;
  placeholder: string;
  prompts: string[];
  micUnsupported: string;
  micError: string;
  micStartError: string;
  sendError: string;
}

const WELCOME_COPY: Record<LanguageCode, LocaleChatCopy> = {
  en: {
    subtitle: 'Website & Farming Guide',
    soilReadyPrefix: 'Soil Profile Active',
    preparing: 'Preparing answer...',
    greeting:
      'Hello! I am the AgriNexcus AI Chatbot. Ask me how to use Soil Analysis, Upload Soil Report, AI Crop Disease Detection, History, or get farming advice by text or voice.',
    placeholder: 'Ask how to scan soil, detect diseases, or use AgriNexcus...',
    prompts: [
      'How do I scan soil or check my soil health?',
      'How do I detect a crop disease using my camera?',
      'How do I view past test history and download PDFs?',
      'How can I get crop and fertilizer recommendations?',
    ],
    micUnsupported: 'Voice input is not supported in this browser. Please type your question below.',
    micError: 'Could not hear voice clearly. Please check microphone permission or type below.',
    micStartError: 'Unable to start microphone. Please type your question below.',
    sendError: 'Unable to reach AI Chatbot right now. Please try again.',
  },
  te: {
    subtitle: 'వెబ్‌సైట్ మరియు వ్యవసాయ మార్గదర్శి',
    soilReadyPrefix: 'నేల వివరాలు సిద్ధంగా ఉన్నాయి',
    preparing: 'సమాధానం సిద్ధం చేస్తోంది...',
    greeting:
      'నమస్కారం! నేను అగ్రినెక్సస్ వ్యవసాయ చాట్‌బాట్. నేల విశ్లేషణ, నేల నివేదిక అప్‌లోడ్, పంట వ్యాధి నిర్ధారణ, చరిత్ర మరియు నివేదిక డౌన్‌లోడ్ గురించి టెక్స్ట్ లేదా వాయిస్ ద్వారా అడగండి.',
    placeholder: 'నేల విశ్లేషణ, పంట వ్యాధి నిర్ధారణ లేదా వెబ్‌సైట్ సహాయం అడగండి...',
    prompts: [
      'నేల విశ్లేషణ లేదా నేల ఫోటో పరిశీలన ఎలా చేయాలి?',
      'కెమెరాతో పంట వ్యాధి నిర్ధారణ ఎలా చేయాలి?',
      'చరిత్రలో పాత పరీక్షలు మరియు నివేదిక డౌన్‌లోడ్ ఎలా చూడాలి?',
      'నా నేలకు పంట సిఫార్సు మరియు ఎరువుల సిఫార్సులు ఎలా పొందాలి?',
    ],
    micUnsupported: 'ఈ బ్రౌజర్‌లో వాయిస్ ఇన్‌పుట్ అందుబాటులో లేదు. దయచేసి క్రింద టైప్ చేయండి.',
    micError: 'మీ గొంతు స్పష్టంగా వినిపించలేదు. మైక్రోఫోన్ అనుమతిని తనిఖీ చేయండి లేదా క్రింద టైప్ చేయండి.',
    micStartError: 'మైక్రోఫోన్ ప్రారంభించలేకపోయాము. దయచేసి క్రింద టైప్ చేయండి.',
    sendError: 'ప్రస్తుతం సమాధానం పొందలేకపోయాము. దయచేసి మళ్లీ ప్రయత్నించండి.',
  },
  hi: {
    subtitle: 'वेबसाइट और कृषि मार्गदर्शक',
    soilReadyPrefix: 'मिट्टी विवरण सक्रिय है',
    preparing: 'उत्तर तैयार किया जा रहा है...',
    greeting:
      'नमस्ते! मैं एग्रीनेक्सस कृषि चैटबॉट हूँ। मिट्टी विश्लेषण, मिट्टी रिपोर्ट अपलोड करें, फसल रोग पहचान, इतिहास और रिपोर्ट डाउनलोड करने या खेती की सलाह के लिए टेक्स्ट या आवाज़ में पूछें।',
    placeholder: 'मिट्टी विश्लेषण, फसल रोग पहचान या वेबसाइट उपयोग के बारे में पूछें...',
    prompts: [
      'मिट्टी विश्लेषण या मिट्टी फोटो जांच कैसे करें?',
      'कैमरे से फसल रोग पहचान कैसे करें?',
      'इतिहास में पिछले परीक्षण और रिपोर्ट डाउनलोड कैसे देखें?',
      'अपनी मिट्टी के लिए फसल सिफारिश और उर्वरक सिफारिशें कैसे पाएं?',
    ],
    micUnsupported: 'इस ब्राउज़र में आवाज़ इनपुट उपलब्ध नहीं है। कृपया नीचे लिखकर पूछें।',
    micError: 'आवाज़ स्पष्ट नहीं सुनाई दी। कृपया माइक्रोफ़ोन अनुमति जांचें या नीचे लिखें।',
    micStartError: 'माइक्रोफ़ोन शुरू नहीं हो सका। कृपया नीचे लिखकर पूछें।',
    sendError: 'अभी उत्तर प्राप्त नहीं हो सका। कृपया पुनः प्रयास करें।',
  },
  ta: {
    subtitle: 'வலைத்தளம் மற்றும் விவசாய வழிகாட்டி',
    soilReadyPrefix: 'மண் விவரம் செயலில் உள்ளது',
    preparing: 'பதில் தயாராகிறது...',
    greeting:
      'வணக்கம்! நான் அக்ரிநெக்சஸ் விவசாய அரட்டை உதவியாளர். மண் பகுப்பாய்வு, பயிர் நோய் கண்டறிதல், வரலாறு மற்றும் அறிக்கை பதிவிறக்கம் பற்றி உரை அல்லது குரலில் கேளுங்கள்.',
    placeholder: 'மண் பகுப்பாய்வு, பயிர் நோய் கண்டறிதல் பற்றி கேளுங்கள்...',
    prompts: [
      'மண் பகுப்பாய்வு அல்லது மண் புகைப்பட ஆய்வு எப்படி செய்வது?',
      'கேமரா மூலம் பயிர் நோய் கண்டறிதல் எப்படி செய்வது?',
      'வரலாறு மற்றும் அறிக்கை பதிவிறக்கம் எங்கே பார்ப்பது?',
      'பயிர் பரிந்துரை மற்றும் உரப் பரிந்துரைகள் பெறுவது எப்படி?',
    ],
    micUnsupported: 'இந்த உலாவியில் குரல் உள்ளீடு இல்லை. கீழே தட்டச்சு செய்யவும்.',
    micError: 'குரல் தெளிவாகக் கேட்கவில்லை. கீழே தட்டச்சு செய்யவும்.',
    micStartError: 'மைக்ரோஃபோனைத் தொடங்க முடியவில்லை. கீழே தட்டச்சு செய்யவும்.',
    sendError: 'இப்போது பதில் பெற முடியவில்லை. மீண்டும் முயற்சிக்கவும்.',
  },
  kn: {
    subtitle: 'ವೆಬ್‌ಸೈಟ್ ಮತ್ತು ಕೃಷಿ ಮಾರ್ಗದರ್ಶಿ',
    soilReadyPrefix: 'ಮಣ್ಣಿನ ವಿವರ ಸಕ್ರಿಯವಾಗಿದೆ',
    preparing: 'ಉತ್ತರ ಸಿದ್ಧವಾಗುತ್ತಿದೆ...',
    greeting:
      'ನಮಸ್ಕಾರ! ನಾನು ಅಗ್ರಿನೆಕ್ಸಸ್ ಕೃಷಿ ಚಾಟ್‌ಬಾಟ್. ಮಣ್ಣಿನ ವಿಶ್ಲೇಷಣೆ, ಬೆಳೆ ರೋಗ ಪತ್ತೆ, ಇತಿಹಾಸ ಮತ್ತು ವರದಿ ಡೌನ್‌ಲೋಡ್ ಬಗ್ಗೆ ಪಠ್ಯ ಅಥವಾ ಧ್ವನಿಯಲ್ಲಿ ಕೇಳಿ.',
    placeholder: 'ಮಣ್ಣಿನ ವಿಶ್ಲೇಷಣೆ, ಬೆಳೆ ರೋಗ ಪತ್ತೆ ಬಗ್ಗೆ ಕೇಳಿ...',
    prompts: [
      'ಮಣ್ಣಿನ ವಿಶ್ಲೇಷಣೆ ಅಥವಾ ಮಣ್ಣಿನ ಫೋಟೋ ಪರಿಶೀಲನೆ ಹೇಗೆ ಮಾಡುವುದು?',
      'ಕ್ಯಾಮೆರಾದಿಂದ ಬೆಳೆ ರೋಗ ಪತ್ತೆ ಹೇಗೆ ಮಾಡುವುದು?',
      'ಇತಿಹಾಸದಲ್ಲಿ ಹಿಂದಿನ ಪರೀಕ್ಷೆಗಳು ಮತ್ತು ವರದಿ ಡೌನ್‌ಲೋಡ್ ಹೇಗೆ ಪಡೆಯುವುದು?',
      'ಬೆಳೆ ಶಿಫಾರಸು ಮತ್ತು ರಸಗೊಬ್ಬರ ಶಿಫಾರಸುಗಳು ಹೇಗೆ ನೋಡುವುದು?',
    ],
    micUnsupported: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
    micError: 'ಧ್ವನಿ ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
    micStartError: 'ಮೈಕ್ರೋಫೋನ್ ಪ್ರಾರಂಭಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
    sendError: 'ಈಗ ಉತ್ತರ ಪಡೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  },
  mr: {
    subtitle: 'वेबसाइट आणि शेती मार्गदर्शक',
    soilReadyPrefix: 'माती माहिती सक्रिय आहे',
    preparing: 'उत्तर तयार होत आहे...',
    greeting:
      'नमस्कार! मी अ‍ॅग्रीनेक्सस शेती चॅटबॉट आहे. माती विश्लेषण, पीक रोग निदान, इतिहास आणि अहवाल डाउनलोडबद्दल मजकूर किंवा आवाजात विचारा.',
    placeholder: 'माती विश्लेषण, पीक रोग निदान किंवा वेबसाइट मदतीबद्दल विचारा...',
    prompts: [
      'माती विश्लेषण किंवा माती फोटो तपासणी कशी करावी?',
      'कॅमेऱ्याने पीक रोग निदान कसे करावे?',
      'इतिहासातील मागील चाचण्या आणि अहवाल डाउनलोड कुठे पाहावे?',
      'पीक शिफारस आणि खत शिफारसी कशा मिळवाव्यात?',
    ],
    micUnsupported: 'या ब्राउझरमध्ये आवाज इनपुट उपलब्ध नाही. कृपया खाली टाइप करा.',
    micError: 'आवाज स्पष्ट ऐकू आला नाही. कृपया खाली टाइप करा.',
    micStartError: 'मायक्रोफोन सुरू करता आला नाही. कृपया खाली टाइप करा.',
    sendError: 'सध्या उत्तर मिळू शकले नाही. कृपया पुन्हा प्रयत्न करा.',
  },
  bn: {
    subtitle: 'ওয়েবসাইট ও কৃষি নির্দেশিকা',
    soilReadyPrefix: 'মাটির তথ্য সক্রিয়',
    preparing: 'উত্তর তৈরি হচ্ছে...',
    greeting:
      'নমস্কার! আমি অ্যাগ্রিনেক্সাস কৃষি চ্যাটবট। মাটি বিশ্লেষণ, ফসলের রোগ শনাক্তকরণ, ইতিহাস ও রিপোর্ট ডাউনলোড সম্পর্কে টেক্সট বা ভয়েসে জিজ্ঞাসা করুন।',
    placeholder: 'মাটি বিশ্লেষণ, ফসলের রোগ শনাক্তকরণ সম্পর্কে জিজ্ঞাসা করুন...',
    prompts: [
      'মাটি বিশ্লেষণ বা মাটির ছবি পরীক্ষা কিভাবে করব?',
      'ক্যামেরা দিয়ে ফসলের রোগ শনাক্তকরণ কিভাবে করব?',
      'ইতিহাসে আগের পরীক্ষা এবং রিপোর্ট ডাউনলোড কিভাবে দেখব?',
      'ফসলের সুপারিশ এবং সার সুপারিশ কিভাবে পাব?',
    ],
    micUnsupported: 'এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়। অনুগ্রহ করে নিচে লিখুন।',
    micError: 'কণ্ঠস্বর স্পষ্ট শোনা যায়নি। অনুগ্রহ করে নিচে লিখুন।',
    micStartError: 'মাইক্রোফোন চালু করা যায়নি। অনুগ্রহ করে নিচে লিখুন।',
    sendError: 'এই মুহূর্তে উত্তর পাওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
  },
};

export default function FloatingAiChatbot({
  language,
  onLanguageChange,
  history,
  voiceSpeed = 1.0,
  onNavigate,
}: FloatingAiChatbotProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<FloatingMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const prevLangRef = useRef<LanguageCode>(language);

  const ui = getWebsiteUiGlossary(language);
  const localeCopy = WELCOME_COPY[language] || WELCOME_COPY.en;
  const activeLangMeta =
    SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];

  const latestSoil =
    history?.soilAnalyses.find((s) => s.source_type !== 'image_preliminary') || null;

  // Keep conversation synchronized when the website language changes:
  // stop active audio and translate existing messages in the chat window into the newly selected language.
  useEffect(() => {
    if (prevLangRef.current === language) return;
    prevLangRef.current = language;
    audioController.stop();
    setError(null);

    if (messages.length === 0 || language === 'en') return;

    const toTranslate = messages.filter((m) => m.language !== language);
    if (toTranslate.length === 0) return;

    let cancelled = false;
    apiRequest<{ translations: Record<string, string> }>('/api/translate', {
      method: 'POST',
      body: {
        targetLang: language,
        texts: toTranslate.map((m) => m.content),
      },
    })
      .then((res) => {
        if (cancelled || !res.translations) return;
        setMessages((prev) =>
          prev.map((m) => {
            const translated = res.translations[m.content];
            if (translated && translated.trim()) {
              return {
                ...m,
                content: translated.trim(),
                language,
                id: `${m.id}-${language}`,
              };
            }
            return m;
          })
        );
      })
      .catch(() => {
        // Keep existing messages if transient network error occurs
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, open]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const handleSend = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    if (autoSpeak) {
      audioController.prime();
    }

    setError(null);
    setSending(true);
    setInput('');

    const userMsg: FloatingMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      language,
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await apiRequest<{ id: number; reply: string; language: string }>(
        '/api/chat/message',
        {
          method: 'POST',
          body: {
            message: trimmed,
            language,
            conciseForVoice: false,
          },
        }
      );

      const replyLang = (res.language as LanguageCode) || language;
      const clipId = `floating-bot-${res.id}-${Date.now()}`;
      const botMsg: FloatingMessage = {
        id: clipId,
        role: 'assistant',
        content: res.reply,
        language: replyLang,
      };
      setMessages((prev) => [...prev, botMsg]);

      if (autoSpeak && res.reply.trim()) {
        void audioController.play({
          clipId,
          text: res.reply,
          language: replyLang,
          label: ui.aiChatbot,
          playbackRate: voiceSpeed,
        });
      }
    } catch (err) {
      setError(err instanceof Error && language === 'en' ? err.message : localeCopy.sendError);
    } finally {
      setSending(false);
    }
  };

  const handleToggleMic = () => {
    setError(null);
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setError(localeCopy.micUnsupported);
      return;
    }

    audioController.stop();
    audioController.prime();

    try {
      const rec = new SpeechRec();
      rec.lang = activeLangMeta.speechLocale;
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
        setListening(false);
        if (transcript) {
          void handleSend(transcript);
        }
      };

      rec.onerror = () => {
        setListening(false);
        setError(localeCopy.micError);
      };

      rec.onend = () => {
        setListening(false);
      };

      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setError(localeCopy.micStartError);
    }
  };

  const handleQuickJump = (section: NavSection) => {
    setOpen(false);
    onNavigate(section);
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {/* Floating Chat Window — 100% synchronized in the user's selected language */}
      {open && (
        <section
          role="dialog"
          aria-label={ui.aiChatbot}
          className="w-[min(430px,calc(100vw-1.5rem))] h-[min(620px,calc(100dvh-6.25rem))] bg-white rounded-2xl border border-[#B5C8BC] shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="bg-[#1B5E3A] text-white px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-base font-bold leading-tight truncate notranslate">
                  {ui.aiChatbot}
                </div>
                <div className="text-xs text-[#D6F0E1] font-medium truncate notranslate">
                  {latestSoil ? localeCopy.soilReadyPrefix : localeCopy.subtitle}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Synchronized Global Language Switcher */}
              <select
                value={language}
                onChange={(e) => {
                  audioController.stop();
                  onLanguageChange(e.target.value as LanguageCode);
                }}
                aria-label="Language"
                className="px-2 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold cursor-pointer notranslate focus:outline-none"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="text-[#0F1F16] bg-white">
                    {l.nativeLabel}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  if (autoSpeak) audioController.stop();
                  setAutoSpeak((v) => !v);
                }}
                aria-label={autoSpeak ? ui.stop : ui.listen}
                className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                  autoSpeak
                    ? 'bg-white text-[#144A2C] border-white'
                    : 'bg-white/10 text-white border-white/25 hover:bg-white/20'
                }`}
              >
                {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={ui.closeChat}
                className="p-2 rounded-lg hover:bg-white/15 text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Exact Translated Quick Feature Shortcuts */}
          <div className="px-4 py-2.5 bg-[#F2F8F4] border-b border-[#CFDCD4] flex items-center gap-2 overflow-x-auto shrink-0 notranslate">
            <button
              type="button"
              onClick={() => handleQuickJump('soil-analysis')}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#B5C8BC] hover:border-[#1B5E3A] text-xs font-semibold text-[#0F1F16] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5 text-[#1B5E3A]" />
              <span>{ui.soilAnalysis}</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickJump('disease-detection')}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#B5C8BC] hover:border-[#1B5E3A] text-xs font-semibold text-[#0F1F16] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-[#1B5E3A]" />
              <span>{ui.cropDiseaseDetection}</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickJump('upload-report')}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#B5C8BC] hover:border-[#1B5E3A] text-xs font-semibold text-[#0F1F16] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5 text-[#1B5E3A]" />
              <span>{ui.uploadSoilReport}</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickJump('history')}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#B5C8BC] hover:border-[#1B5E3A] text-xs font-semibold text-[#0F1F16] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-[#1B5E3A]" />
              <span>{ui.history}</span>
            </button>
          </div>

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4 bg-[#FAFDFB]">
            {/* Welcome Card in Selected Language */}
            <div className="p-4 rounded-2xl bg-white border border-[#CFDCD4] space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#EAF4EE] text-[#144A2C] flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-4 h-4" />
                </div>
                <p className="text-sm text-[#0F1F16] leading-relaxed notranslate">
                  {localeCopy.greeting}
                </p>
              </div>

              <div className="pt-2 border-t border-[#E6EFEA]">
                <AudioPlaybackControls
                  clipId={`floating-welcome-${language}`}
                  text={localeCopy.greeting}
                  language={language}
                  label={ui.aiChatbot}
                  playbackRate={voiceSpeed}
                  compact
                />
              </div>

              {messages.length === 0 && (
                <div className="pt-2 space-y-2">
                  {localeCopy.prompts.map((promptText) => (
                    <button
                      key={promptText}
                      type="button"
                      onClick={() => void handleSend(promptText)}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#F2F8F4] hover:bg-[#E4F2E9] border border-[#CFE3D6] text-sm font-medium text-[#0D331F] leading-snug transition-colors cursor-pointer notranslate"
                    >
                      {promptText}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Conversation History */}
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm sm:text-[15px] leading-relaxed whitespace-pre-wrap break-words ${
                    m.role === 'user'
                      ? 'bg-[#1B5E3A] text-white'
                      : 'bg-white border border-[#CFDCD4] text-[#0F1F16]'
                  }`}
                >
                  <div className="notranslate">{m.content}</div>
                  {m.role === 'assistant' && (
                    <div className="mt-2.5 pt-2.5 border-t border-[#E6EFEA]">
                      <AudioPlaybackControls
                        clipId={m.id}
                        text={m.content}
                        language={m.language}
                        label={ui.aiChatbot}
                        playbackRate={voiceSpeed}
                        compact
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl px-4 py-3 bg-white border border-[#CFDCD4] text-sm text-[#2B3E33] font-medium flex items-center gap-2 notranslate">
                  <Loader2 className="w-4 h-4 text-[#1B5E3A] animate-spin shrink-0" />
                  <span>{localeCopy.preparing}</span>
                </div>
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>

          {error && (
            <div className="mx-3 mb-2 p-2.5 rounded-xl bg-[#FEF2F2] border border-[#F5A8A8] text-xs sm:text-sm text-[#991B1B] notranslate">
              {error}
            </div>
          )}

          {/* Composer with Voice Mic + Text Input + Send */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend(input);
            }}
            className="p-3 bg-white border-t border-[#CFDCD4] flex items-center gap-2 shrink-0"
          >
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={listening ? ui.stop : ui.voiceAssistant}
              className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                listening
                  ? 'bg-[#FEF2F2] border-[#DC2626] text-[#991B1B]'
                  : 'bg-[#EAF4EE] hover:bg-[#D8ECE0] border-[#BBD6C6] text-[#144A2C]'
              }`}
            >
              {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={localeCopy.placeholder}
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] text-sm text-[#0F1F16] focus:border-[#1B5E3A] focus:outline-none min-h-[44px] notranslate"
            />

            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send"
              className="w-11 h-11 rounded-xl bg-[#1B5E3A] hover:bg-[#144A2C] disabled:opacity-50 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      )}

      {/* Floating AI Bot Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? ui.closeChat : ui.aiChatbot}
        className="flex items-center gap-2.5 px-4 sm:px-5 py-3.5 rounded-2xl bg-[#1B5E3A] hover:bg-[#144A2C] text-white shadow-xl border border-[#0D331F]/20 transition-all cursor-pointer min-h-[54px] notranslate"
      >
        <span className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
          {open ? <X className="w-5 h-5 text-white" /> : <Bot className="w-5 h-5 text-white" />}
        </span>
        <span className="text-[15px] font-bold tracking-tight whitespace-nowrap">
          {open ? ui.closeChat : ui.aiChatbot}
        </span>
      </button>
    </div>
  );
}
