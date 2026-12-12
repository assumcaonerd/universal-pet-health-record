export const staging = 'https://backend-staging-3cd4d1af.up.railway.app/api';
export function normalizeUrl(value = 'https://railway.app') {
  // The Railway portal is a shorthand, never a destination for patient data.
  const raw = value.trim().replace(/\/+$/, '');
  if (!raw || /^https:\/\/railway\.app(?:\/api)*$/i.test(raw)) return staging;
  const error = new Error('Configure uma URL HTTPS externa, sem credenciais nem parâmetros.');
  if (
    !/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?(?:\/[\w.-]+)*$/i.test(raw) ||
    /\/\.{1,2}(\/|$)/.test(raw)
  )
    throw error;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw error;
  }
  const host = u.hostname;
  if (
    !/^[a-z0-9.-]+\.[a-z]{2,63}$/i.test(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    (/(^|\.)railway\.app$/.test(host) && !host.endsWith('.up.railway.app')) ||
    host.includes('..') ||
    u.port === '0'
  )
    throw error;
  return u.origin + u.pathname.replace(/\/+$/, '').replace(/(\/api)+$/, '') + '/api';
}
export type User = { id: string; name: string; email: string; role: string };
export type Session = {
  user: User;
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: string;
};
export type Vault = {
  read: () => Promise<string | null>;
  write: (raw: string) => Promise<void>;
  clear: () => Promise<void>;
};
type Reply = { status: number; text(): Promise<string> };
type Network = (url: string, init: RequestInit) => Promise<Reply>;
export class ApiError extends Error {
  constructor(
    public status: number,
    message?: string,
  ) {
    super(
      message ??
        (
          {
            0: 'Sem resposta do servidor. Confira sua conexão antes de repetir.',
            400: 'Confira os dados enviados.',
            401: 'Sessão expirada. Entre novamente.',
            403: 'Acesso negado. Confira as permissões, a verificação e a validade do código.',
            404: 'Registro não encontrado.',
            409: 'Conflito de dados. Confira o cadastro ou a versão mais recente.',
            429: 'Muitas tentativas. Aguarde antes de tentar novamente.',
            503: 'Serviço indisponível. O envio de e-mail ainda está pendente na homologação.',
          } as Record<number, string>
        )[status] ??
        'O servidor não conseguiu concluir a operação.',
    );
  }
}
function validate(s: Session) {
  if (
    !s?.user?.id ||
    !s.accessToken ||
    !s.refreshToken ||
    !(Date.parse(s.refreshExpiresAt) > Date.now())
  )
    throw new ApiError(401);
  return s;
}
export class Api {
  readonly base: string;
  private current: Session | null = null;
  private epoch = 0;
  private rotating?: Promise<void>;
  private changes = Promise.resolve();
  constructor(
    base: string | undefined,
    private vault: Vault,
    private request: Network,
    private notify: (user: User | null) => void,
    private deviceId?: string,
  ) {
    this.base = normalizeUrl(base);
  }
  private serial(work: () => Promise<void>) {
    const next = this.changes.then(work);
    this.changes = next.catch(() => {});
    return next;
  }
  async restore() {
    const text = await this.vault.read();
    if (!text) return;
    let saved;
    try {
      saved = JSON.parse(text);
      if (saved.base !== this.base) throw new Error();
      this.current = validate(saved.session);
    } catch {
      await this.vault.clear();
      return;
    }
    this.notify(this.current.user);
  }
  private guard(epoch: number) {
    if (epoch !== this.epoch) throw new ApiError(401);
  }
  private async accept(session: Session, epoch: number) {
    validate(session);
    await this.serial(async () => {
      this.guard(epoch);
      await this.vault.write(JSON.stringify({ base: this.base, session }));
      this.guard(epoch);
      this.current = session;
      this.notify(session.user);
    });
  }
  private forget() {
    this.epoch++;
    this.rotating = undefined;
    this.current = null;
    this.notify(null);
    return this.serial(() => this.vault.clear());
  }
  async signIn(mode: 'register' | 'login', body: object) {
    const epoch = ++this.epoch;
    const session = await this.raw<Session>('/auth/' + mode, 'POST', body);
    await this.accept(session, epoch);
  }
  async logout() {
    const old = this.current;
    const clearing = this.forget();
    try {
      if (old) await this.raw('/auth/logout', 'POST', { refreshToken: old.refreshToken });
    } finally {
      await clearing;
    }
  }
  confirmEmail(token: string) {
    return this.raw<{ verified: boolean }>('/account/email-verification/confirm', 'POST', {
      token,
    });
  }
  private async raw<T>(path: string, method: string, body?: object, jwt?: string): Promise<T> {
    if (!/^\/[a-zA-Z0-9_/-]+$/.test(path) || path.includes('//')) throw new Error('Rota inválida.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (jwt) headers.Authorization = 'Bearer ' + jwt;
      if (this.deviceId) headers['X-Device-Id'] = this.deviceId;
      if (body) headers['Content-Type'] = 'application/json';
      const res = await this.request(this.base + path, {
        headers,
        method,
        body: body && JSON.stringify(body),
        signal: controller.signal,
        redirect: 'error',
      });
      const text = await res.text();
      if (res.status < 200 || res.status >= 300) {
        if (res.status === 401 && path === '/auth/login') {
          throw new ApiError(
            401,
            /MFA/i.test(text)
              ? 'Digite o código de seis dígitos do autenticador.'
              : 'Confira seu e-mail e a senha.',
          );
        }
        if (res.status === 401 && path.endsWith('/confirm'))
          throw new ApiError(401, 'Código inválido, já usado ou expirado.');
        throw new ApiError(res.status);
      }
      return (text ? JSON.parse(text) : null) as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(0);
    } finally {
      clearTimeout(timer);
    }
  }
  private async rotate(old: Session, epoch: number) {
    const next = await this.raw<Session>('/auth/refresh', 'POST', {
      refreshToken: old.refreshToken,
    });
    if (next?.user?.id !== old.user.id) throw new ApiError(401);
    await this.accept(next, epoch);
  }
  async call<T>(path: string, method = 'GET', body?: object): Promise<T> {
    const active = this.current,
      epoch = this.epoch;
    if (!active) throw new ApiError(401);
    const send = async (token: string) => {
      const data = await this.raw<T>(path, method, body, token);
      this.guard(epoch);
      return data;
    };
    try {
      return await send(active.accessToken);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
      this.guard(epoch);
      try {
        if (this.current === active) {
          this.rotating ??= this.rotate(active, epoch).finally(() => {
            if (epoch === this.epoch) this.rotating = undefined;
          });
          await this.rotating;
        }
        this.guard(epoch);
        if (!this.current) throw new ApiError(401);
        return await send(this.current.accessToken);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401 && epoch === this.epoch) await this.forget();
        throw e;
      }
    }
  }
  post<T>(path: string, data: object = {}) {
    return this.call<T>(path, 'POST', data);
  }
}
