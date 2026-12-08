// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AuthScreen from '../../src/components/AuthScreen';
import { getAuthToken, setAuthToken } from '../../src/lib/api';

describe('Frontend — AuthScreen', () => {
  afterEach(() => {
    cleanup();
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('switches between Sign In, Register, and Recover modes and exposes accessible language selector', async () => {
    const user = userEvent.setup();
    const onLang = vi.fn();

    render(
      <AuthScreen
        language="en"
        onLanguageChange={onLang}
        isTranslating={false}
        onAuthenticated={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { name: 'Farmer Sign In' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Register' }));
    expect(screen.getByRole('heading', { name: 'Create Farmer Account' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Recover' }));
    expect(screen.getByRole('heading', { name: 'Recover Your Password' })).toBeInTheDocument();

    const langSelect = screen.getByLabelText('Select website language');
    await user.selectOptions(langSelect, 'te');
    expect(onLang).toHaveBeenCalledWith('te');
  });

  it('displays server error on invalid credentials and authenticates on valid login', async () => {
    const user = userEvent.setup();
    const onAuthenticated = vi.fn();
    const mockUser = {
      id: 7,
      username: 'ramesh_farm',
      full_name: 'Ramesh Reddy',
      state_region: 'Telangana',
      district: 'Warangal',
      farm_size_acres: 4.5,
      preferred_language: 'en' as const,
      is_demo: 0,
    };

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Invalid username or password.' }), { status: 401 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ token: 'tok_valid_12345', user: mockUser }), { status: 200 })
      );

    render(
      <AuthScreen
        language="en"
        onLanguageChange={vi.fn()}
        isTranslating={false}
        onAuthenticated={onAuthenticated}
      />
    );

    await user.type(screen.getByPlaceholderText('e.g. ramesh_farm'), 'ramesh_farm');
    await user.type(screen.getByPlaceholderText('Enter your password'), 'wrong');
    await user.click(screen.getByRole('button', { name: /Sign In to AgriNexcus/i }));

    expect(await screen.findByText('Invalid username or password.')).toBeInTheDocument();
    expect(onAuthenticated).not.toHaveBeenCalled();

    await user.clear(screen.getByPlaceholderText('Enter your password'));
    await user.type(screen.getByPlaceholderText('Enter your password'), 'correct123');
    await user.click(screen.getByRole('button', { name: /Sign In to AgriNexcus/i }));

    expect(await screen.findByRole('button', { name: /Sign In to AgriNexcus/i })).toBeEnabled();
    expect(onAuthenticated).toHaveBeenCalledWith(mockUser);
    expect(getAuthToken()).toBe('tok_valid_12345');
  });

  it('opens isolated sample farmer workspace via POST /api/auth/demo-session', async () => {
    const user = userEvent.setup();
    const onAuthenticated = vi.fn();
    const demoUser = {
      id: 99,
      username: 'farmer_demo_abcd',
      full_name: 'Ramesh Reddy (Sample Farmer)',
      state_region: 'Telangana',
      district: 'Warangal',
      farm_size_acres: 4.5,
      preferred_language: 'en' as const,
      is_demo: 1,
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ token: 'demo_tok_999', user: demoUser }), { status: 201 })
    );

    render(
      <AuthScreen
        language="en"
        onLanguageChange={vi.fn()}
        isTranslating={false}
        onAuthenticated={onAuthenticated}
      />
    );

    await user.click(screen.getByRole('button', { name: /Open Sample Farmer Workspace/i }));

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/auth/demo-session',
      expect.objectContaining({ method: 'POST' })
    );
    expect(onAuthenticated).toHaveBeenCalledWith(demoUser);
    expect(getAuthToken()).toBe('demo_tok_999');
  });
});
