import { Api, normalizeUrl, staging, Session } from '../src/core/api';
const user = { id: 'u1', email: 't@example.org', name: 'Teste', role: 'OWNER' };
const make = (n: number): Session => ({
  user,
  accessToken: 'jwt' + n,
  refreshToken: 'refresh' + n,
  refreshExpiresAt: '2099-01-01T00:00:00Z',
});
const reply = (status: number, obj: object = {}) => ({
  status,
  text: async () => JSON.stringify(obj),
});
function setup(handler: (path: string, init: RequestInit) => Promise<ReturnType<typeof reply>>) {
  let data: string | null = JSON.stringify({ base: staging, session: make(1) });
  const notify = jest.fn();
  const vault = {
    read: async () => data,
    write: async (s: string) => {
      data = s;
    },
    clear: async () => {
      data = null;
    },
  };
  const request = jest.fn(handler);
  const api = new Api(undefined, vault, request, notify);
  return { api, request, vault, notify };
}
const bearer = (i: RequestInit) => (i.headers as Record<string, string>).Authorization;
test('resolve o atalho Railway para a API real e normaliza o sufixo', () => {
  expect(normalizeUrl()).toBe(staging);
  expect(normalizeUrl('https://railway.app/api/')).toBe(staging);
  expect(normalizeUrl('https://example.org/v1/api/api///')).toBe('https://example.org/v1/api');
  expect(normalizeUrl('https://example.org')).toBe('https://example.org/api');
});
test.each([
  'http://example.org',
  'https://a@b.org',
  'https://example.org?key=code',
  'https://localhost:8080',
  'https://127.0.0.1',
  'https://example.org/#x',
  'https://example.org/../',
])('recusa %s', (url) => expect(() => normalizeUrl(url)).toThrow());
test('duas recusas simultâneas compartilham uma rotação sem trocar o corpo', async () => {
  let rotations = 0;
  const { api, request, vault } = setup(async (url, i) => {
    if (url.endsWith('/auth/refresh')) {
      rotations++;
      expect(bearer(i)).toBeUndefined();
      expect(JSON.parse(String(i.body))).toEqual({ refreshToken: 'refresh1' });
      return reply(201, make(2));
    }
    return bearer(i) === 'Bearer jwt1' ? reply(401) : reply(200, { ok: true });
  });
  await api.restore();
  const code = 'Z'.repeat(43);
  const rows = await Promise.all([
    api.call('/pets'),
    api.post('/access-grants/status', { accessToken: code }),
  ]);
  expect(rows).toEqual([{ ok: true }, { ok: true }]);
  expect(rotations).toBe(1);
  expect(request).toHaveBeenCalledTimes(5);
  expect(request.mock.calls.every(([url]) => !url.includes(code))).toBe(true);
  expect(
    request.mock.calls.filter(([url]) => url.endsWith('/status')).map(([, i]) => i.body),
  ).toEqual(Array(2).fill(JSON.stringify({ accessToken: code })));
  expect(await vault.read()).toContain('refresh2');
});
test.each([401, 201])(
  '401 após renovar ou falha na renovação %i encerra sessão',
  async (status) => {
    const { api, request, vault } = setup(async (url) =>
      url.endsWith('refresh') ? reply(status, make(2)) : reply(401),
    );
    await api.restore();
    await expect(api.call('/pets')).rejects.toMatchObject({ status: 401 });
    expect(request).toHaveBeenCalledTimes(status === 401 ? 2 : 3);
    expect(await vault.read()).toBeNull();
  },
);
test('403 não renova nem encerra a sessão', async () => {
  const { api, request, vault } = setup(async () => reply(403));
  await api.restore();
  await expect(api.call('/pets')).rejects.toMatchObject({ status: 403 });
  expect(await vault.read()).toContain('jwt1');
  expect(request).toHaveBeenCalledTimes(1);
});
test('não renova o login nem confunde MFA com expiração de sessão', async () => {
  const { api, request } = setup(async () => reply(401, { message: 'MFA code required' }));
  await expect(api.signIn('login', {})).rejects.toThrow('autenticador');
  expect(request).toHaveBeenCalledTimes(1);
});
test('logout durante rotação nunca restaura a sessão', async () => {
  let complete!: (r: ReturnType<typeof reply>) => void;
  let start!: () => void;
  const ready = new Promise<void>((ok) => {
    start = ok;
  });
  const { api, vault, notify } = setup(async (url) => {
    if (url.endsWith('refresh')) {
      start();
      return new Promise((ok) => {
        complete = ok;
      });
    }
    if (url.endsWith('logout')) return reply(201);
    return reply(401);
  });
  await api.restore();
  const task = api.call('/pets');
  await ready;
  await api.logout();
  complete(reply(201, make(2)));
  await expect(task).rejects.toThrow();
  expect(await vault.read()).toBeNull();
  expect(notify).toHaveBeenLastCalledWith(null);
});
test('não envia sessão armazenada para outro domínio', async () => {
  const { api, request, vault } = setup(async () => reply(200));
  await vault.write(JSON.stringify({ base: 'https://example.org/api', session: make(1) }));
  await api.restore();
  await expect(api.call('/pets')).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
});
