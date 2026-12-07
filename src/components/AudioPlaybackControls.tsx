import React from 'react';
import { Play, Pause, Square, Volume2, Loader2 } from 'lucide-react';
import {
  audioController,
  formatAudioTime,
  useAudioPlayer,
} from '../lib/audioController';
import { SUPPORTED_LANGUAGES, type LanguageCode } from '../types';

interface AudioPlaybackControlsProps {
  clipId: string;
  text: string;
  language: LanguageCode;
  label?: string;
  playbackRate?: number;
  compact?: boolean;
  disabled?: boolean;
}

export default function AudioPlaybackControls({
  clipId,
  text,
  language,
  label,
  playbackRate = 1.0,
  compact = false,
  disabled = false,
}: AudioPlaybackControlsProps) {
  const player = useAudioPlayer();
  const isThisClip = player.activeClipId === clipId;
  const isLoading = isThisClip && player.status === 'loading';
  const isPlaying = isThisClip && player.status === 'playing';
  const isPaused = isThisClip && player.status === 'paused';
  const clipError = player.errorClipId === clipId ? player.error : null;

  const langNative =
    SUPPORTED_LANGUAGES.find((l) => l.code === language)?.nativeLabel || 'English';

  const handlePlayOrResume = () => {
    if (disabled || !text.trim()) return;
    if (isPaused) {
      void audioController.resume();
    } else {
      void audioController.play({
        clipId,
        text,
        language,
        label: label || `Audio (${langNative})`,
        playbackRate,
      });
    }
  };

  const progressPct =
    isThisClip && player.durationSec > 0
      ? Math.min(100, Math.round((player.currentTimeSec / player.durationSec) * 100))
      : 0;

  if (compact) {
    return (
      <div className="inline-flex items-center gap-2 flex-wrap">
        {!isPlaying && !isLoading && (
          <button
            type="button"
            disabled={disabled || !text.trim()}
            onClick={handlePlayOrResume}
            className="px-3.5 py-2 rounded-lg bg-[#EAF4EE] hover:bg-[#D8ECE0] text-[#0D331F] border border-[#BBD6C6] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {isPaused ? <Play className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#1B5E3A]" />}
            <span>{isPaused ? 'Resume' : 'Listen'}</span>
          </button>
        )}

        {isLoading && (
          <span className="px-3.5 py-2 rounded-lg bg-[#EAF4EE] text-[#0D331F] border border-[#BBD6C6] text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
            <Loader2 className="w-4 h-4 animate-spin text-[#1B5E3A]" />
            <span>Starting...</span>
          </span>
        )}

        {isPlaying && (
          <button
            type="button"
            onClick={() => void audioController.pause()}
            className="px-3.5 py-2 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Pause className="w-4 h-4" />
            <span>Pause</span>
          </button>
        )}

        {(isPlaying || isPaused || isLoading) && (
          <button
            type="button"
            onClick={() => audioController.stop()}
            className="px-3.5 py-2 rounded-lg border border-[#F5A8A8] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#991B1B] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Square className="w-3.5 h-3.5" />
            <span>Stop</span>
          </button>
        )}

        {(isPlaying || isPaused) && player.durationSec > 0 && (
          <span className="text-xs font-mono tabular-nums font-semibold text-[#2B3E33] ml-1">
            {formatAudioTime(player.currentTimeSec)} / {formatAudioTime(player.durationSec)}
          </span>
        )}

        {clipError && (
          <span className="text-sm text-[#991B1B] font-medium ml-1">{clipError}</span>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        {!isPlaying && !isPaused && !isLoading && (
          <button
            type="button"
            disabled={disabled || !text.trim()}
            onClick={handlePlayOrResume}
            className="px-5 py-2.5 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] disabled:opacity-60 text-white text-sm sm:text-[15px] font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            <Volume2 className="w-4 h-4 shrink-0" />
            <span>Listen Aloud</span>
          </button>
        )}

        {isLoading && (
          <button
            type="button"
            disabled
            className="px-5 py-2.5 rounded-lg bg-[#1B5E3A]/90 text-white text-sm sm:text-[15px] font-semibold inline-flex items-center gap-2 whitespace-nowrap min-h-[44px]"
          >
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>Starting Audio...</span>
          </button>
        )}

        {isPlaying && (
          <button
            type="button"
            onClick={() => void audioController.pause()}
            className="px-5 py-2.5 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-sm sm:text-[15px] font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            <Pause className="w-4 h-4 shrink-0" />
            <span>Pause</span>
          </button>
        )}

        {isPaused && (
          <button
            type="button"
            onClick={() => void audioController.resume()}
            className="px-5 py-2.5 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-sm sm:text-[15px] font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            <Play className="w-4 h-4 shrink-0" />
            <span>Resume</span>
          </button>
        )}

        {(isPlaying || isPaused || isLoading) && (
          <button
            type="button"
            onClick={() => audioController.stop()}
            className="px-4 py-2.5 rounded-lg border border-[#F5A8A8] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#991B1B] text-sm sm:text-[15px] font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            <Square className="w-4 h-4 shrink-0" />
            <span>Stop</span>
          </button>
        )}

        {(isPlaying || isPaused) && (
          <span className="text-sm font-mono tabular-nums font-semibold text-[#2B3E33] ml-auto">
            {isPaused ? 'Paused · ' : ''}
            {formatAudioTime(player.currentTimeSec)}
            {player.durationSec > 0 ? ` / ${formatAudioTime(player.durationSec)}` : ''}
          </span>
        )}
      </div>

      {(isPlaying || isPaused) && player.durationSec > 0 && (
        <div className="w-full h-2 rounded-full bg-[#D5E6DC] overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-150 ${
              isPaused ? 'bg-[#7D552F]' : 'bg-[#1B5E3A]'
            }`}
            style={{ width: `${Math.max(2, progressPct)}%` }}
          />
        </div>
      )}

      {clipError && (
        <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#F5A8A8] text-sm text-[#991B1B] font-medium">
          {clipError}
        </div>
      )}
    </div>
  );
}
