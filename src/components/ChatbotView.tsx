import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, Trash2, FlaskConical } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { audioController } from '../lib/audioController';
import AudioPlaybackControls from './AudioPlaybackControls';
import type { HistoryOverview, LanguageCode } from '../types';

interface ChatbotViewProps {
  language: LanguageCode;
  history: HistoryOverview | null;
  voiceSpeed?: number;
}

interface ChatMessageItem {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  language: string;
  created_at: string;
}

const STARTER_QUESTIONS = [
  'Based on my latest soil test, what nutrients should I focus on before sowing?',
  'How do I correct acidic or alkaline soil safely?',
  'Which irrigation method works best for Red Loam or Black Cotton soil?',
  'What are early leaf signs of Nitrogen vs Potassium deficiency?',
];

export default function ChatbotView({ language, history, voiceSpeed = 1.0 }: ChatbotViewProps) {
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const latestSoil = history?.soilAnalyses.find((s) => s.source_type !== 'image_preliminary') || null;

  const prevLangRef = useRef<LanguageCode>(language);

  useEffect(() => {
    apiRequest<{ messages: ChatMessageItem[] }>('/api/chat/history')
      .then((res) => setMessages(res.messages))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (prevLangRef.current === language) return;
    prevLangRef.current = language;
    audioController.stop();
    if (language === 'en') return;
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
            return translated && translated.trim()
              ? { ...m, content: translated.trim(), language }
              : m;
          })
        );
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setError(null);
    setSending(true);

    const optimisticUser: ChatMessageItem = {
      id: Date.now(),
      role: 'user',
      content: trimmed,
      language,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setInput('');

    try {
      const res = await apiRequest<{ id: number; reply: string; language: string }>(
        '/api/chat/message',
        {
          method: 'POST',
          body: { message: trimmed, language },
        }
      );
      setMessages((prev) => [
        ...prev,
        {
          id: res.id,
          role: 'assistant',
          content: res.reply,
          language: res.language,
          created_at: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    audioController.stop();
    try {
      await apiRequest('/api/chat/history', { method: 'DELETE' });
      setMessages([]);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F1F16] tracking-tight">
            AI Farming Chatbot
          </h1>
          <p className="text-base text-[#2B3E33] mt-1.5 leading-relaxed">
            Ask questions on soil health, crops, fertilizers, deficiencies, and irrigation — grounded automatically in your saved soil report.
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="px-4 py-2.5 rounded-xl border border-[#B5C8BC] hover:bg-[#FEF2F2] hover:border-[#F5A8A8] hover:text-[#991B1B] text-sm font-semibold text-[#2B3E33] flex items-center gap-2 cursor-pointer"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>Clear History</span>
          </button>
        )}
      </div>

      {/* Active Grounding Context Banner */}
      <div className="p-4 rounded-2xl bg-[#EAF4EE] border border-[#BBD6C6] flex items-start sm:items-center gap-3 text-sm sm:text-[15px] text-[#0D331F] font-medium">
        <FlaskConical className="w-5 h-5 text-[#1B5E3A] shrink-0 mt-0.5 sm:mt-0" />
        <span className="leading-relaxed">
          {latestSoil
            ? `Soil Context Active: ${latestSoil.plot_name} (pH ${latestSoil.ph ?? '—'}, N ${latestSoil.nitrogen_kg_ha ?? '—'}, P ${latestSoil.phosphorus_kg_ha ?? '—'}, K ${latestSoil.potassium_kg_ha ?? '—'}, OC ${latestSoil.organic_carbon_pct ?? '—'}%)`
            : 'No verified soil report loaded yet — general agronomy mode active. Enter a lab test for plot-specific answers.'}
        </span>
      </div>

      {/* Chat Transcript Box */}
      <div className="rounded-2xl bg-white border border-[#CFDCD4] flex flex-col h-[min(640px,calc(100vh-17rem))] min-h-[440px]">
        <div className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">
          {messages.length === 0 ? (
            <div className="py-10 max-w-2xl mx-auto text-center space-y-6">
              <MessageSquare className="w-10 h-10 text-[#1B5E3A] mx-auto" />
              <div>
                <h2 className="text-xl font-bold text-[#0F1F16]">
                  Ask Your Agricultural Advisor
                </h2>
                <p className="text-[15px] text-[#2B3E33] mt-1.5 leading-relaxed">
                  Replies automatically use your preferred language and recommend local soil lab or KVK verification for major chemical treatments.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-left">
                {STARTER_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="p-4 rounded-xl bg-[#F6F9F7] border border-[#CFDCD4] hover:border-[#1B5E3A] hover:bg-[#EAF4EE] text-[15px] font-medium text-[#0F1F16] leading-snug transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[78%] rounded-2xl px-5 py-4 text-[15px] sm:text-base leading-relaxed whitespace-pre-wrap break-words ${
                    m.role === 'user'
                      ? 'bg-[#1B5E3A] text-white'
                      : 'bg-[#F6F9F7] border border-[#CFDCD4] text-[#0F1F16]'
                  }`}
                >
                  <div className={m.role === 'assistant' ? 'notranslate' : undefined}>{m.content}</div>
                  {m.role === 'assistant' && (
                    <div className="mt-3 pt-3 border-t border-[#CFDCD4] flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-[#3B5245]">
                      <span>Advisory support · Confirm major chemical doses with local KVK</span>
                      <AudioPlaybackControls
                        clipId={`chat-msg-${m.id}`}
                        text={m.content}
                        language={(m.language as LanguageCode) || language}
                        label="AI Farming Chatbot"
                        playbackRate={voiceSpeed}
                        compact
                      />
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl px-5 py-3.5 bg-[#F6F9F7] border border-[#CFDCD4] text-sm sm:text-[15px] text-[#2B3E33] font-medium">
                Reviewing your soil profile and preparing farming guidance...
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {error && (
          <div className="mx-5 mb-3 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#F5A8A8] text-sm text-[#991B1B] font-medium">
            {error}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-4 sm:p-5 border-t border-[#CFDCD4] flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about soil pH, fertilizers, crop suitability, or irrigation..."
            className="flex-1 px-4 py-3 rounded-xl border border-[#B5C8BC] text-base text-[#0F1F16] focus:border-[#1B5E3A] focus:outline-none min-h-[46px]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="px-5 py-3 rounded-xl bg-[#1B5E3A] hover:bg-[#144A2C] disabled:opacity-60 text-white text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap min-h-[46px]"
          >
            <Send className="w-4 h-4 shrink-0" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
