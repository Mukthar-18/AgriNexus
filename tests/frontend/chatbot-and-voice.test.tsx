// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ChatbotView from '../../src/components/ChatbotView';
import VoiceAssistantView from '../../src/components/VoiceAssistantView';

vi.mock('../../src/lib/audioController', () => ({
  audioController: {
    play: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn().mockResolvedValue(undefined),
    resume: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn(),
    prime: vi.fn(),
    getSnapshot: vi.fn(() => ({
      clipId: null,
      label: '',
      status: 'idle',
      currentTimeSec: 0,
      durationSec: 0,
      error: null,
    })),
    subscribe: vi.fn(() => () => {}),
  },
  useAudioPlayer: () => ({
    clipId: null,
    label: '',
    status: 'idle',
    currentTimeSec: 0,
    durationSec: 0,
    error: null,
  }),
  formatAudioTime: (s: number) => `0:${String(Math.floor(s)).padStart(2, '0')}`,
}));

describe('Frontend — ChatbotView & VoiceAssistantView', () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('loads chat history, sends a farming question, handles server errors, and clears history', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method || 'GET';
      if (url === '/api/chat/history' && method === 'GET') {
        return new Response(
          JSON.stringify({
            messages: [
              {
                id: 1,
                role: 'assistant',
                content: 'Welcome! Ask about your saved soil report.',
                language: 'en',
                created_at: '2026-12-07T09:00:00Z',
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url === '/api/chat/message' && method === 'POST') {
        const body = JSON.parse(String(init?.body || '{}')) as { message: string };
        if (body.message.includes('fail')) {
          return new Response(JSON.stringify({ error: 'AI service overloaded.' }), { status: 502 });
        }
        return new Response(
          JSON.stringify({
            id: 2,
            reply: 'Add 2 tonnes of FYM per acre before sowing.',
            language: 'en',
          }),
          { status: 200 }
        );
      }
      if (url === '/api/chat/history' && method === 'DELETE') {
        return new Response(JSON.stringify({ cleared: true }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    render(<ChatbotView language="en" history={null} />);

    expect(await screen.findByText('Welcome! Ask about your saved soil report.')).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/Ask about soil pH/i);
    await user.type(input, 'How to raise organic carbon?');
    await user.click(screen.getByRole('button', { name: /Send/i }));

    expect(await screen.findByText('Add 2 tonnes of FYM per acre before sowing.')).toBeInTheDocument();

    // Error handling on 502
    await user.type(input, 'trigger fail');
    await user.click(screen.getByRole('button', { name: /Send/i }));
    expect(await screen.findByText('AI service overloaded.')).toBeInTheDocument();

    // Clear history
    await user.click(screen.getByRole('button', { name: /Clear History/i }));
    await waitFor(() => {
      expect(screen.queryByText('Welcome! Ask about your saved soil report.')).not.toBeInTheDocument();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/chat/history',
      expect.objectContaining({ method: 'DELETE' })
    );
  });

  it('sends targetLang (not targetLanguage) to /api/translate when switching chat language to Telugu', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/chat/history') {
        return new Response(
          JSON.stringify({
            messages: [
              { id: 1, role: 'assistant', content: 'Soil looks healthy.', language: 'en', created_at: '2026-12-07' },
            ],
          }),
          { status: 200 }
        );
      }
      if (url === '/api/translate') {
        return new Response(
          JSON.stringify({ translations: { 'Soil looks healthy.': 'నేల ఆరోగ్యంగా ఉంది.' } }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const { rerender } = render(<ChatbotView language="en" history={null} />);
    expect(await screen.findByText('Soil looks healthy.')).toBeInTheDocument();

    rerender(<ChatbotView language="te" history={null} />);
    expect(await screen.findByText('నేల ఆరోగ్యంగా ఉంది.')).toBeInTheDocument();

    const translateCall = fetchSpy.mock.calls.find(([url]) => String(url) === '/api/translate');
    expect(translateCall).toBeDefined();
    const sentBody = JSON.parse(String((translateCall![1] as RequestInit).body));
    expect(sentBody.targetLang).toBe('te');
    expect(sentBody.targetLanguage).toBeUndefined();
  });

  it('shows clear errors in VoiceAssistantView when microphone is unavailable or permission is denied', async () => {
    const user = userEvent.setup();
    const originalMedia = navigator.mediaDevices;

    try {
      // Case 1: browser lacks mediaDevices
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: undefined,
      });

      render(
        <VoiceAssistantView language="en" onLanguageChange={vi.fn()} history={null} />
      );

      await user.click(screen.getByRole('button', { name: 'Start voice recording' }));
      expect(
        await screen.findByText(/Microphone recording is not available in this browser/i)
      ).toBeInTheDocument();

      // Case 2: permission denied by user
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError')),
        },
      });

      await user.click(screen.getByRole('button', { name: 'Start voice recording' }));
      expect(await screen.findByText(/Microphone access was denied/i)).toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: originalMedia,
      });
    }
  });

  it('displays API error when typed voice assistant question fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Voice assistant unavailable right now.' }), {
        status: 502,
      })
    );

    render(<VoiceAssistantView language="en" onLanguageChange={vi.fn()} history={null} />);
    await user.type(screen.getByPlaceholderText(/Type your farming question/i), 'What is soil EC?');
    await user.click(screen.getByRole('button', { name: /^Ask$/i }));

    expect(await screen.findByText('Voice assistant unavailable right now.')).toBeInTheDocument();
  });
});
