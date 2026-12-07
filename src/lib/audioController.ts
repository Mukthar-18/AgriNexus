import { useEffect, useState } from 'react';
import { getAuthToken } from './api';
import { SUPPORTED_LANGUAGES, type LanguageCode } from '../types';

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused';

export interface AudioPlayerSnapshot {
  status: PlaybackStatus;
  activeClipId: string | null;
  errorClipId: string | null;
  label: string;
  language: LanguageCode;
  currentTimeSec: number;
  durationSec: number;
  isStreaming: boolean;
  error: string | null;
}

export interface PlaySpeechOptions {
  clipId: string;
  text: string;
  language: LanguageCode;
  label?: string;
  playbackRate?: number;
}

const SAMPLE_RATE = 24000;
const MAX_CLIENT_CACHE = 40;

// Client-side LRU cache of decoded Float32 PCM buffers for 0ms repeat playback
const pcmFloatCache = new Map<string, Float32Array>();

function cacheClip(key: string, data: Float32Array) {
  if (pcmFloatCache.has(key)) pcmFloatCache.delete(key);
  pcmFloatCache.set(key, data);
  if (pcmFloatCache.size > MAX_CLIENT_CACHE) {
    const oldest = pcmFloatCache.keys().next().value;
    if (oldest !== undefined) pcmFloatCache.delete(oldest);
  }
}

function makeCacheKey(language: LanguageCode, text: string): string {
  return `${language}::${text.replace(/[*#_`]/g, '').trim().slice(0, 1200)}`;
}

function concatFloat32(chunks: Float32Array[]): Float32Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const merged = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }
  return merged;
}

function decodePcm16Chunk(
  bytes: Uint8Array,
  leftoverByte: number | null
): { floats: Float32Array; nextLeftover: number | null } {
  let buf: Uint8Array;
  if (leftoverByte !== null) {
    buf = new Uint8Array(bytes.length + 1);
    buf[0] = leftoverByte;
    buf.set(bytes, 1);
  } else {
    buf = bytes;
  }

  const evenLength = buf.length - (buf.length % 2);
  const nextLeftover = buf.length % 2 === 1 ? buf[buf.length - 1] : null;
  const sampleCount = evenLength / 2;
  const floats = new Float32Array(sampleCount);
  const view = new DataView(buf.buffer, buf.byteOffset, evenLength);

  for (let i = 0; i < sampleCount; i++) {
    floats[i] = view.getInt16(i * 2, true) / 32768;
  }
  return { floats, nextLeftover };
}

function splitIntoSpeechChunks(text: string, maxLen = 160): string[] {
  const sentences = text
    .split(/(?<=[.!?।\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= maxLen) {
      chunks.push(sentence);
    } else {
      const words = sentence.split(/\s+/);
      let current = '';
      for (const word of words) {
        if (current && current.length + 1 + word.length > maxLen) {
          chunks.push(current);
          current = word;
        } else {
          current = current ? `${current} ${word}` : word;
        }
      }
      if (current) chunks.push(current);
    }
  }
  return chunks.length > 0 ? chunks : [text];
}

function waitForBrowserVoices(timeoutMs = 350): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return Promise.resolve([]);
  }
  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) return Promise.resolve(existing);

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', finish);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', finish);
    window.setTimeout(finish, timeoutMs);
  });
}

class SingletonAudioController {
  private listeners = new Set<() => void>();
  private state: AudioPlayerSnapshot = {
    status: 'idle',
    activeClipId: null,
    errorClipId: null,
    label: '',
    language: 'en',
    currentTimeSec: 0,
    durationSec: 0,
    isStreaming: false,
    error: null,
  };

  private sessionSeq = 0;
  private audioCtx: AudioContext | null = null;
  private activeSources: AudioBufferSourceNode[] = [];
  private abortController: AbortController | null = null;
  private playStartCtxTime: number | null = null;
  private nextScheduleTime = 0;
  private totalScheduledSec = 0;
  private streamFinished = false;
  private progressTimer: number | null = null;
  private playbackRate = 1.0;

  // Browser speechSynthesis fallback state (chunked for reliable Pause/Resume/Stop)
  private usingSpeechSynthesis = false;
  private synthChunks: string[] = [];
  private synthIndex = 0;
  private synthLanguage: LanguageCode = 'en';
  private synthVoice: SpeechSynthesisVoice | null = null;
  private synthElapsedMs = 0;
  private synthLastTickMs = 0;
  private synthEstimatedTotalSec = 0;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): AudioPlayerSnapshot => this.state;

  private emit(partial: Partial<AudioPlayerSnapshot>) {
    this.state = { ...this.state, ...partial };
    this.listeners.forEach((fn) => fn());
  }

  /**
   * Call synchronously inside click handlers before async fetches so Chrome
   * unlocks Web Audio inside iframes before user gesture activation expires.
   */
  prime = () => {
    if (typeof window === 'undefined') return;
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return;
    try {
      if (!this.audioCtx || this.audioCtx.state === 'closed') {
        this.audioCtx = new AudioCtxCtor();
      }
      if (this.audioCtx.state === 'suspended' && this.state.status !== 'paused') {
        void this.audioCtx.resume().catch(() => {});
      }
    } catch {
      // Ignore audio prime failures
    }
  };

  private clearProgressTimer() {
    if (this.progressTimer !== null) {
      window.clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
  }

  private startProgressTimer(seq: number) {
    this.clearProgressTimer();
    this.progressTimer = window.setInterval(() => {
      if (seq !== this.sessionSeq) return;

      if (this.usingSpeechSynthesis) {
        if (this.state.status === 'playing') {
          const nowMs = Date.now();
          this.synthElapsedMs += Math.max(0, nowMs - this.synthLastTickMs);
          this.synthLastTickMs = nowMs;
          const sec = this.synthElapsedMs / 1000;
          this.emit({
            currentTimeSec:
              this.synthEstimatedTotalSec > 0
                ? Math.min(sec, this.synthEstimatedTotalSec)
                : sec,
            durationSec: this.synthEstimatedTotalSec,
          });
        }
        return;
      }

      if (this.audioCtx && this.playStartCtxTime !== null && this.state.status === 'playing') {
        const elapsed = Math.max(0, this.audioCtx.currentTime - this.playStartCtxTime);
        const clamped =
          this.totalScheduledSec > 0 ? Math.min(elapsed, this.totalScheduledSec) : elapsed;
        this.emit({
          currentTimeSec: clamped,
          durationSec: this.totalScheduledSec,
        });
        if (this.streamFinished && this.totalScheduledSec > 0 && elapsed >= this.totalScheduledSec + 0.12) {
          this.stop();
        }
      }
    }, 120);
  }

  private cleanupAudioResources(keepContext = false) {
    this.clearProgressTimer();

    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeSources = [];

    if (!keepContext && this.audioCtx) {
      const ctxToClose = this.audioCtx;
      this.audioCtx = null;
      ctxToClose.close().catch(() => {});
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.usingSpeechSynthesis = false;
    this.synthChunks = [];
    this.synthIndex = 0;
    this.synthElapsedMs = 0;
    this.synthEstimatedTotalSec = 0;

    this.playStartCtxTime = null;
    this.nextScheduleTime = 0;
    this.totalScheduledSec = 0;
    this.streamFinished = false;
  }

  stop = () => {
    this.sessionSeq += 1;
    this.cleanupAudioResources(false);
    this.emit({
      status: 'idle',
      activeClipId: null,
      errorClipId: null,
      label: '',
      currentTimeSec: 0,
      durationSec: 0,
      isStreaming: false,
      error: null,
    });
  };

  pause = async () => {
    if (this.state.status !== 'playing') return;
    if (this.usingSpeechSynthesis && 'speechSynthesis' in window) {
      this.synthElapsedMs += Math.max(0, Date.now() - this.synthLastTickMs);
      window.speechSynthesis.pause();
      this.emit({
        status: 'paused',
        currentTimeSec: this.synthElapsedMs / 1000,
      });
      return;
    }
    if (this.audioCtx && this.audioCtx.state === 'running') {
      try {
        await this.audioCtx.suspend();
      } catch {
        // Ignore suspend errors
      }
      const exactTime =
        this.playStartCtxTime !== null
          ? Math.max(0, this.audioCtx.currentTime - this.playStartCtxTime)
          : this.state.currentTimeSec;
      this.emit({
        status: 'paused',
        currentTimeSec: Math.min(exactTime, this.totalScheduledSec || exactTime),
      });
    }
  };

  resume = async () => {
    if (this.state.status !== 'paused') return;
    if (this.usingSpeechSynthesis && 'speechSynthesis' in window) {
      this.synthLastTickMs = Date.now();
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        this.emit({ status: 'playing' });
      } else {
        // If browser speech queue dropped while paused, continue from exact chunk index
        this.emit({ status: 'playing' });
        this.speakNextSynthChunk(this.sessionSeq);
      }
      return;
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      try {
        await this.audioCtx.resume();
      } catch {
        // Ignore resume errors
      }
      this.emit({ status: 'playing' });
    }
  };

  private scheduleFloatChunk(seq: number, floats: Float32Array) {
    if (seq !== this.sessionSeq || !this.audioCtx || floats.length === 0) return;

    const ctx = this.audioCtx;
    if (ctx.state === 'suspended' && this.state.status !== 'paused') {
      void ctx.resume().catch(() => {});
    }

    const buffer = ctx.createBuffer(1, floats.length, SAMPLE_RATE);
    buffer.getChannelData(0).set(floats);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = this.playbackRate;
    source.connect(ctx.destination);

    const effectiveDuration = buffer.duration / this.playbackRate;
    const now = ctx.currentTime;
    const startAt =
      this.playStartCtxTime === null
        ? now + 0.03
        : Math.max(now + 0.01, this.nextScheduleTime);

    if (this.playStartCtxTime === null) {
      this.playStartCtxTime = startAt;
    }

    source.start(startAt);
    this.nextScheduleTime = startAt + effectiveDuration;
    this.totalScheduledSec = this.nextScheduleTime - this.playStartCtxTime;
    this.activeSources.push(source);

    source.onended = () => {
      if (seq !== this.sessionSeq) return;
      const idx = this.activeSources.indexOf(source);
      if (idx >= 0) this.activeSources.splice(idx, 1);
      if (this.streamFinished && this.activeSources.length === 0) {
        this.stop();
      }
    };

    if (this.state.status === 'loading') {
      this.emit({
        status: 'playing',
        durationSec: this.totalScheduledSec,
      });
    } else {
      this.emit({
        durationSec: this.totalScheduledSec,
      });
    }
  }

  private speakNextSynthChunk(seq: number) {
    if (seq !== this.sessionSeq || !this.usingSpeechSynthesis) return;
    if (this.synthIndex >= this.synthChunks.length) {
      this.stop();
      return;
    }

    const chunkText = this.synthChunks[this.synthIndex];
    const locale =
      SUPPORTED_LANGUAGES.find((l) => l.code === this.synthLanguage)?.speechLocale || 'en-IN';
    const utterance = new SpeechSynthesisUtterance(chunkText);
    utterance.lang = locale;
    utterance.rate = this.playbackRate;
    if (this.synthVoice) {
      utterance.voice = this.synthVoice;
    }

    utterance.onstart = () => {
      if (seq !== this.sessionSeq) return;
      this.synthLastTickMs = Date.now();
      if (this.state.status === 'loading') {
        this.emit({ status: 'playing', isStreaming: false });
      }
    };

    utterance.onend = () => {
      if (seq !== this.sessionSeq) return;
      this.synthIndex += 1;
      if (this.synthIndex >= this.synthChunks.length) {
        this.stop();
      } else if (this.state.status === 'playing') {
        this.speakNextSynthChunk(seq);
      }
    };

    utterance.onerror = (ev) => {
      if (seq !== this.sessionSeq) return;
      if (ev.error === 'interrupted' || ev.error === 'canceled') return;
      const failedClipId = this.state.activeClipId;
      this.sessionSeq += 1;
      this.cleanupAudioResources(false);
      this.emit({
        status: 'idle',
        activeClipId: null,
        errorClipId: failedClipId,
        isStreaming: false,
        error:
          'Voice audio could not start in this browser right now. Please tap Listen Aloud again in a few seconds.',
      });
    };

    window.speechSynthesis.speak(utterance);
  }

  private async playWithBrowserFallback(
    seq: number,
    clipId: string,
    cleanText: string,
    language: LanguageCode
  ) {
    if (seq !== this.sessionSeq) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.sessionSeq += 1;
      this.cleanupAudioResources(false);
      this.emit({
        status: 'idle',
        activeClipId: null,
        errorClipId: clipId,
        isStreaming: false,
        error: 'Voice playback is temporarily busy. Please try Listen Aloud again in a moment.',
      });
      return;
    }

    const voices = await waitForBrowserVoices(350);
    if (seq !== this.sessionSeq) return;

    const locale = SUPPORTED_LANGUAGES.find((l) => l.code === language)?.speechLocale || 'en-IN';
    const matchingVoice =
      voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(language.toLowerCase())) ||
      null;

    this.usingSpeechSynthesis = true;
    this.synthLanguage = language;
    this.synthVoice = matchingVoice;
    this.synthChunks = splitIntoSpeechChunks(cleanText, 160);
    this.synthIndex = 0;
    this.synthElapsedMs = 0;
    this.synthLastTickMs = Date.now();
    // Rough duration estimate (~13 chars/sec at 1x speed) for smooth progress display
    this.synthEstimatedTotalSec = Math.max(
      2,
      Math.round(cleanText.length / (13 * this.playbackRate))
    );

    window.speechSynthesis.cancel();
    this.startProgressTimer(seq);
    this.emit({
      status: 'playing',
      isStreaming: false,
      durationSec: this.synthEstimatedTotalSec,
      currentTimeSec: 0,
      error: null,
      errorClipId: null,
    });
    this.speakNextSynthChunk(seq);
  }

  play = async (opts: PlaySpeechOptions) => {
    const cleanText = opts.text.replace(/[*#_`]/g, '').trim().slice(0, 1200);
    if (!cleanText) return;

    // If clicking play on the exact same clip & language that is currently paused, resume from exact position
    if (
      this.state.activeClipId === opts.clipId &&
      this.state.language === opts.language &&
      this.state.status === 'paused'
    ) {
      await this.resume();
      return;
    }

    // Always stop any active audio first to guarantee ZERO overlapping audio
    this.sessionSeq += 1;
    const seq = this.sessionSeq;

    const AudioCtxCtor =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;

    // Stop prior sources while keeping any primed/unlocked AudioContext alive for iframe playback
    this.cleanupAudioResources(true);

    this.playbackRate = Math.max(0.75, Math.min(1.4, opts.playbackRate || 1.0));
    const cacheKey = makeCacheKey(opts.language, cleanText);

    this.emit({
      status: 'loading',
      activeClipId: opts.clipId,
      errorClipId: null,
      label: opts.label || 'Voice Explanation',
      language: opts.language,
      currentTimeSec: 0,
      durationSec: 0,
      isStreaming: true,
      error: null,
    });

    if (!AudioCtxCtor) {
      await this.playWithBrowserFallback(seq, opts.clipId, cleanText, opts.language);
      return;
    }

    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = new AudioCtxCtor();
    }
    const ctx = this.audioCtx;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    this.startProgressTimer(seq);

    // 1. Instant 0ms playback if already in client memory cache
    const cachedFloats = pcmFloatCache.get(cacheKey);
    if (cachedFloats && cachedFloats.length > 0) {
      this.streamFinished = true;
      this.emit({ isStreaming: false });
      this.scheduleFloatChunk(seq, cachedFloats);
      return;
    }

    // 2. Low-latency progressive streaming PCM from Gemini 3.8 TTS (lite -> flash failover on server)
    const controller = new AbortController();
    this.abortController = controller;

    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/voice/speak-stream', {
        method: 'POST',
        headers,
        body: JSON.stringify({ text: cleanText, language: opts.language }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`Stream error (${res.status})`);
      }

      const reader = res.body.getReader();
      let leftoverByte: number | null = null;
      const accumulated: Float32Array[] = [];
      let receivedAnyAudio = false;

      while (true) {
        const { done, value } = await reader.read();
        if (seq !== this.sessionSeq) return;
        if (done) break;
        if (!value || value.length === 0) continue;

        const { floats, nextLeftover } = decodePcm16Chunk(value, leftoverByte);
        leftoverByte = nextLeftover;
        if (floats.length > 0) {
          receivedAnyAudio = true;
          accumulated.push(floats);
          this.scheduleFloatChunk(seq, floats);
        }
      }

      if (seq !== this.sessionSeq) return;
      this.streamFinished = true;
      this.emit({ isStreaming: false });

      if (!receivedAnyAudio) {
        throw new Error('Empty audio stream');
      }

      // Cache decoded audio for instant 0ms replay
      cacheClip(cacheKey, concatFloat32(accumulated));

      if (this.activeSources.length === 0) {
        this.stop();
      }
    } catch (err) {
      if (seq !== this.sessionSeq) return;
      if ((err as { name?: string })?.name === 'AbortError') return;
      // Cleanly fall back to chunked browser speech synthesis in the selected language (Telugu/Hindi/English)
      this.cleanupAudioResources(false);
      await this.playWithBrowserFallback(seq, opts.clipId, cleanText, opts.language);
    }
  };
}

export const audioController = new SingletonAudioController();

export function useAudioPlayer(): AudioPlayerSnapshot {
  const [snapshot, setSnapshot] = useState<AudioPlayerSnapshot>(() => audioController.getSnapshot());

  useEffect(() => {
    setSnapshot(audioController.getSnapshot());
    return audioController.subscribe(() => {
      setSnapshot(audioController.getSnapshot());
    });
  }, []);

  return snapshot;
}

export function formatAudioTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
