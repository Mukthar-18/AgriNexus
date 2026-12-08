import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, getAuthToken, setAuthToken } from '../../src/lib/api';

describe('src/lib/api — in-memory auth token & fetch client', () => {
  afterEach(() => {
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('stores and clears the session token strictly in memory', () => {
    expect(getAuthToken()).toBeNull();
    setAuthToken('abc123token');
    expect(getAuthToken()).toBe('abc123token');
    setAuthToken(null);
    expect(getAuthToken()).toBeNull();
  });

  it('attaches Authorization Bearer header and JSON Content-Type for object payloads', async () => {
    setAuthToken('secret-token-xyz');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );

    const res = await apiRequest<{ ok: boolean }>('/api/example', {
      method: 'POST',
      body: { crop: 'Wheat' },
    });

    expect(res).toEqual({ ok: true });
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/example',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer secret-token-xyz',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ crop: 'Wheat' }),
      })
    );
  });

  it('does not override Content-Type when sending FormData', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ uploaded: true }), { status: 201 })
    );

    const fd = new FormData();
    fd.append('plotName', 'South Plot');
    await apiRequest('/api/soil/analyze-image', { method: 'POST', formData: fd });

    const callInit = fetchSpy.mock.calls[0][1] as RequestInit;
    expect((callInit.headers as Record<string, string>)['Content-Type']).toBeUndefined();
    expect(callInit.body).toBe(fd);
  });

  it('throws server-provided error messages and falls back to HTTP status when body is not JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Invalid username or password.' }), { status: 401 })
    );
    await expect(apiRequest('/api/auth/login', { method: 'POST', body: {} })).rejects.toThrow(
      'Invalid username or password.'
    );

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<html>503</html>', { status: 503 })
    );
    await expect(apiRequest('/api/health')).rejects.toThrow('Request failed with status 503');
  });
});
