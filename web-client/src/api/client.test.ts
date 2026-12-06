import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApi } from './client';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('api client', () => {
  it('sends same-origin credentials and JSON body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { id: 1 }));
    const api = createApi(fetchMock);

    await api.recordPayment(7, '12.50');

    const [path, init] = fetchMock.mock.calls[0];
    expect(path).toBe('/api/payment');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    expect(JSON.parse(init.body)).toEqual({ member_id: 7, amount: '12.50' });
  });

  it('encodes the search query', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, []));
    await createApi(fetchMock).searchMembers('Γιώργος & co');
    const url = new URL(fetchMock.mock.calls[0][0], 'http://x');
    expect(url.pathname).toBe('/api/members');
    expect(url.searchParams.get('q')).toBe('Γιώργος & co');
  });

  it('raises ApiError with the server detail', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(404, { detail: 'Member not found' }));
    const error = await createApi(fetchMock).checkIn(99).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(404);
    expect(error.message).toBe('Member not found');
  });

  it('flattens validation error details', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(422, { detail: [{ msg: 'too big' }, { msg: 'bad' }] }));
    const error = await createApi(fetchMock).recordPayment(1, '5000').catch((e) => e);
    expect(error.message).toBe('too big; bad');
  });

  it('reports network failures as status 0', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const error = await createApi(fetchMock).today().catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
  });

  it('calls the unauthorized handler on 401, except for login', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(401, { detail: 'nope' }));
    const api = createApi(fetchMock);
    const handler = vi.fn();
    api.setUnauthorizedHandler(handler);

    await api.login('wrong').catch(() => {});
    expect(handler).not.toHaveBeenCalled();

    await api.today().catch(() => {});
    expect(handler).toHaveBeenCalledOnce();
  });
});
