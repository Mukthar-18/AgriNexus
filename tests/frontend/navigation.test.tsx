// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuthToken, setAuthToken } from '../../src/lib/api';

// Lightweight ResizeObserver stub for Recharts inside Dashboard/Profit views
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.mock('../../src/i18n/SiteTranslator', () => ({
  useSiteTranslator: () => ({ isTranslating: false }),
}));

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

vi.mock('@vis.gl/react-google-maps', () => ({
  APIProvider: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Map: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  AdvancedMarker: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  Pin: () => null,
  InfoWindow: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  useMap: () => null,
  useMapsLibrary: () => null,
}));

import App from '../../src/App';

const DEMO_USER = {
  id: 10,
  username: 'farmer_nav',
  full_name: 'Ramesh Reddy',
  state_region: 'Telangana',
  district: 'Warangal',
  farm_size_acres: 4.5,
  preferred_language: 'en',
  is_demo: 1,
};

function stubAuthenticatedFetch() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url === '/api/auth/demo-session') {
      return new Response(JSON.stringify({ token: 'nav_session_token', user: DEMO_USER }), {
        status: 201,
      });
    }
    if (url === '/api/auth/me') {
      return new Response(
        JSON.stringify({
          user: DEMO_USER,
          preferences: {
            preferred_language: 'en',
            default_area_unit: 'acres',
            voice_speed: 1.0,
            voice_enabled: 1,
          },
        }),
        { status: 200 }
      );
    }
    if (url === '/api/history/overview') {
      return new Response(
        JSON.stringify({
          soilAnalyses: [],
          uploadedReports: [],
          cropRecommendations: [],
          plantScans: [],
          diseaseDetections: [],
          profitCalculations: [],
          savedPdfs: [],
        }),
        { status: 200 }
      );
    }
    if (url === '/api/chat/history') {
      return new Response(JSON.stringify({ messages: [] }), { status: 200 });
    }
    if (url === '/api/crops/catalog') {
      return new Response(JSON.stringify({ crops: [] }), { status: 200 });
    }
    if (url === '/api/location/popular') {
      return new Response(JSON.stringify({ locations: [] }), { status: 200 });
    }
    if (url.startsWith('/api/market/prices')) {
      return new Response(JSON.stringify({ records: [], isLiveApi: false, notice: 'Demo' }), {
        status: 200,
      });
    }
    if (url === '/api/auth/logout') {
      return new Response(JSON.stringify({ message: 'Signed out' }), { status: 200 });
    }
    return new Response(JSON.stringify({}), { status: 200 });
  });
}

describe('Frontend — App navigation, responsive sidebar/drawer & session lifecycle', () => {
  beforeEach(() => {
    globalThis.ResizeObserver = ResizeObserverStub;
    window.scrollTo = vi.fn();
    HTMLElement.prototype.scrollIntoView = vi.fn();
    sessionStorage.clear();
    setAuthToken(null);
  });

  afterEach(() => {
    cleanup();
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('navigates across core sections, collapses desktop sidebar, shows Maps quota banner, and clears session on logout', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1280 });
    const user = userEvent.setup();
    stubAuthenticatedFetch();

    const { container } = render(<App />);

    // Unauthenticated shows AuthScreen
    expect(screen.getByRole('heading', { name: 'Farmer Sign In' })).toBeInTheDocument();

    // Sign in via demo workspace
    await user.click(screen.getByRole('button', { name: /Open Sample Farmer Workspace/i }));
    expect(await screen.findByLabelText('Toggle navigation sidebar')).toBeInTheDocument();

    const aside = container.querySelector('aside')!;
    expect(aside.className).toContain('lg:translate-x-0');

    // Toggle desktop sidebar collapse
    await user.click(screen.getByLabelText('Toggle navigation sidebar'));
    expect(aside.className).toContain('lg:hidden');

    // Re-open desktop sidebar and switch sections
    await user.click(screen.getByLabelText('Toggle navigation sidebar'));
    expect(aside.className).toContain('lg:translate-x-0');

    await user.click(screen.getByRole('button', { name: 'AI Farming Chatbot' }));
    expect(await screen.findByRole('heading', { name: 'AI Farming Chatbot' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Voice Assistant' }));
    expect(await screen.findByRole('button', { name: 'Start voice recording' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Nearby Fertilizer Shops' }));
    expect(
      await screen.findByRole('heading', { name: /Nearby Fertilizer Shops/i })
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'How to Use' }));
    expect(window.scrollTo).toHaveBeenCalled();

    // Global Google Maps quota banner reacts to custom window event
    act(() => {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    });
    expect(await screen.findByText(/Google Maps Platform quota reached/i)).toBeInTheDocument();

    // Logout resets to AuthScreen and clears in-memory auth token
    await user.click(screen.getByRole('button', { name: /Logout/i }));
    expect(await screen.findByRole('heading', { name: 'Farmer Sign In' })).toBeInTheDocument();
    expect(getAuthToken()).toBeNull();
  });

  it('opens and auto-closes the mobile slide-over drawer at 375px viewport width', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 375 });
    const user = userEvent.setup();
    stubAuthenticatedFetch();

    const { container } = render(<App />);
    await user.click(screen.getByRole('button', { name: /Open Sample Farmer Workspace/i }));

    const menuBtn = await screen.findByLabelText('Toggle navigation sidebar');
    const aside = container.querySelector('aside')!;

    // Closed by default on mobile
    expect(aside.className).toContain('-translate-x-full');

    // Open mobile drawer
    await user.click(menuBtn);
    expect(aside.className).toContain('translate-x-0');

    // Selecting a route navigates and automatically closes mobile drawer
    await user.click(screen.getByRole('button', { name: 'AI Farming Chatbot' }));
    await waitFor(() => {
      expect(aside.className).toContain('-translate-x-full');
    });
    expect(await screen.findByRole('heading', { name: 'AI Farming Chatbot' })).toBeInTheDocument();
  });
});
