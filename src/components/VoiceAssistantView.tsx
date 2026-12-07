import React, { useRef, useState } from 'react';
import { Mic, Square, FileAudio, Send, Languages } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { audioController } from '../lib/audioController';
import AudioPlaybackControls from './AudioPlaybackControls';
import { SUPPORTED_LANGUAGES, type HistoryOverview, type LanguageCode } from '../types';

interface VoiceAssistantViewProps {
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  history: HistoryOverview | null;
  voiceSpeed?: number;
}

const SAMPLE_VOICE_PROMPTS = [
  'Explain what soil pH means in simple farming words.',
  'How can I improve low organic carbon in my field?',
  'When should I apply urea and DAP for paddy or maize?',
  'What crops can I grow if irrigation water is limited?',
];

export default function VoiceAssistantView({
  language,
  onLanguageChange,
  history,
  voiceSpeed = 1.0,
}: VoiceAssistantViewProps) {
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [answer, setAnswer] = useState('');
  const [answerClipId, setAnswerClipId] = useState('voice-answer-0');
  const [loading, setLoading] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const latestSoil = history?.soilAnalyses.find((s) => s.source_type !== 'image_preliminary') || null;

  const speakText = (textToSpeak: string, lang: LanguageCode, clipId: string) => {
    void audioController.play({
      clipId,
      text: textToSpeak,
      language: lang,
      label: 'Voice Assistant',
      playbackRate: voiceSpeed,
    });
  };

  const askVoiceQuestion = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean) return;
    audioController.stop();
    audioController.prime();
    setLoading(true);
    setError(null);
    setStatusNote('Preparing simple spoken farming explanation...');
    try {
      const res = await apiRequest<{ reply: string }>('/api/chat/message', {
        method: 'POST',
        body: {
          message: clean,
          language,
          conciseForVoice: true,
        },
      });
      const clipId = `voice-answer-${Date.now()}`;
      setAnswer(res.reply);
      setAnswerClipId(clipId);
      setStatusNote(null);
      speakText(res.reply, language, clipId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to answer voice question.');
      setStatusNote(null);
    } finally {
      setLoading(false);
    }
  };

  const handleStartRecording = async () => {
    audioController.stop();
    setError(null);
    setStatusNote(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Microphone recording is not available in this browser. Type your question below or use a quick prompt.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 200) {
          setStatusNote('Recording was too short. Please hold and speak clearly.');
          return;
        }
        setLoading(true);
        setStatusNote('Transcribing your voice in selected language...');
        try {
          const formData = new FormData();
          formData.append('audio', blob, mimeType === 'audio/webm' ? 'voice.webm' : 'voice.m4a');
          formData.append('language', language);
          const stt = await apiRequest<{ transcript: string }>('/api/voice/transcribe', {
            method: 'POST',
            formData,
          });
          setTranscript(stt.transcript);
          if (stt.transcript) {
            await askVoiceQuestion(stt.transcript);
          } else {
            setStatusNote('Could not hear speech clearly. Please try again.');
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Voice transcription failed.');
        } finally {
          setLoading(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setStatusNote('Listening... Speak your farming question and tap Stop when finished.');
    } catch {
      setError('Microphone access was denied. Please allow microphone permission or type your question.');
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  const handleExplainLatestSoilReport = async () => {
    audioController.stop();
    audioController.prime();
    setLoading(true);
    setError(null);
    setStatusNote('Translating your latest soil report into simple spoken guidance...');
    try {
      const summarySource = latestSoil
        ? `Plot ${latestSoil.plot_name}: Soil health score ${latestSoil.assessment_score ?? 'unscored'}/100. pH ${latestSoil.ph ?? 'not measured'}, Nitrogen ${latestSoil.nitrogen_kg_ha ?? 'not measured'} kg/ha, Phosphorus ${latestSoil.phosphorus_kg_ha ?? 'not measured'} kg/ha, Potassium ${latestSoil.potassium_kg_ha ?? 'not measured'} kg/ha, Organic Carbon ${latestSoil.organic_carbon_pct ?? 'not measured'}%, EC ${latestSoil.ec_ds_m ?? 'not measured'} dS/m. Summary: ${latestSoil.soil_condition_summary || ''}`
        : 'You have not uploaded or entered a laboratory soil test report yet. Visit Soil Analysis or Upload Soil Report to enter your soil pH and NPK values so I can read a personalized explanation in your language.';

      const res = await apiRequest<{ explanation: string }>('/api/reports/explain-language', {
        method: 'POST',
        body: { text: summarySource, language },
      });
      const clipId = `voice-report-${Date.now()}`;
      setTranscript('Explain my latest soil test report in simple language.');
      setAnswer(res.explanation);
      setAnswerClipId(clipId);
      setStatusNote(null);
      speakText(res.explanation, language, clipId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not explain soil report.');
      setStatusNote(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-2xl sm:text-3xl leading-snug font-bold text-[#0F1F16] tracking-tight">
          Multilingual Voice Assistant
        </h1>
        <p className="text-base text-[#2B3E33] mt-1.5 leading-relaxed">
          Speak farming questions in Telugu, Hindi, Tamil, Kannada, Marathi, Bengali, or English and listen to clear audio explanations of your soil report.
        </p>
      </div>

      {/* Language Selector Bar */}
      <div className="p-4 rounded-xl bg-white border border-[#CFDCD4] flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-[#2B3E33] mr-2">
          <Languages className="w-4 h-4 text-[#1B5E3A]" />
          <span>Spoken Language:</span>
        </div>
        {SUPPORTED_LANGUAGES.map((lang) => (
          <button
            key={lang.code}
            type="button"
            onClick={() => onLanguageChange(lang.code)}
            className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer notranslate ${
              language === lang.code
                ? 'bg-[#1B5E3A] text-white'
                : 'bg-[#F2F8F4] text-[#0F1F16] hover:bg-[#E2EFE7]'
            }`}
          >
            {lang.label} · {lang.nativeLabel}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Large Accessible Voice Controls */}
        <div className="lg:col-span-5 p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-5">
          <div className="text-center space-y-4 py-3">
            <button
              type="button"
              onClick={recording ? handleStopRecording : handleStartRecording}
              disabled={loading}
              className={`w-24 h-24 rounded-full mx-auto flex items-center justify-center transition-transform cursor-pointer ${
                recording
                  ? 'bg-[#DC2626] text-white scale-105'
                  : 'bg-[#1B5E3A] hover:bg-[#144A2C] text-white'
              }`}
              aria-label={recording ? 'Stop voice recording' : 'Start voice recording'}
            >
              {recording ? <Square className="w-8 h-8" /> : <Mic className="w-9 h-9" />}
            </button>

            <div>
              <div className="text-base font-bold text-[#0F1F16]">
                {recording ? 'Recording — Tap to Stop' : 'Tap Microphone to Speak'}
              </div>
              <p className="text-sm text-[#2B3E33] mt-1">
                {statusNote || 'Ask about soil health, fertilizers, crop choice, or irrigation.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleExplainLatestSoilReport}
            className="w-full py-3 px-4 rounded-lg border border-[#1B5E3A] text-[#1B5E3A] hover:bg-[#F2F8F4] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <FileAudio className="w-4 h-4" />
            <span>Explain My Latest Soil Report Aloud</span>
          </button>

          {/* Fallback Text-to-Voice Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              askVoiceQuestion(transcript);
            }}
            className="pt-4 border-t border-[#DFEAE3] space-y-2.5"
          >
            <label className="block text-sm font-semibold text-[#2B3E33]">
              Or type a question to hear a spoken answer
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder="Type your farming question..."
                className="flex-1 px-3 py-2.5 rounded-lg border border-[#B5C8BC] text-sm"
              />
              <button
                type="submit"
                disabled={loading || !transcript.trim()}
                className="px-4 py-2.5 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] disabled:opacity-60 text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Ask</span>
              </button>
            </div>
          </form>

          {error && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#F5A8A8] text-sm text-[#991B1B]">
              {error}
            </div>
          )}
        </div>

        {/* Spoken Answer & Quick Farmer Prompts */}
        <div className="lg:col-span-7 space-y-5">
          <div className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg sm:text-xl font-bold leading-snug text-[#0F1F16]">Audio Explanation Output</h2>
            </div>

            {!answer ? (
              <p className="text-sm text-[#2B3E33] py-6">
                Your transcribed question and spoken answer will appear here with instant Play, Pause, Resume, and Stop controls.
              </p>
            ) : (
              <div className="space-y-4">
                {transcript && (
                  <div className="text-sm text-[#2B3E33]">
                    <strong>Question:</strong> {transcript}
                  </div>
                )}
                <div className="p-4 rounded-lg bg-[#F2F8F4] border border-[#CFE3D6] text-base text-[#0F1F16] leading-relaxed notranslate">
                  {answer}
                </div>
                <AudioPlaybackControls
                  clipId={answerClipId}
                  text={answer}
                  language={language}
                  label="Voice Assistant"
                  playbackRate={voiceSpeed}
                />
              </div>
            )}
          </div>

          <div className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4]">
            <h3 className="text-lg font-bold leading-snug text-[#0F1F16] mb-3">
              Common Farmer Voice Questions
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SAMPLE_VOICE_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setTranscript(q);
                    askVoiceQuestion(q);
                  }}
                  className="text-left p-3 rounded-lg bg-[#F5F9F6] border border-[#CFDCD4] hover:border-[#1B5E3A] text-sm text-[#0F1F16] transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
