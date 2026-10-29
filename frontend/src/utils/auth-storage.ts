export const AUTH_STORAGE_KEY = "sgcs_auth";

export interface StoredAuth {
  access: string;
  refresh: string;
}

export function getStoredAuth(): StoredAuth | null {
  const raw = localStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as StoredAuth;
  } catch {
    return null;
  }
}

export function setStoredAuth(tokens: StoredAuth): void {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(tokens));
}

export function clearStoredAuth(): void {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

/** Disparado quando o servidor recusa renovar a sessão (ex.: conta desactivada pela receção). */
export const SESSION_ENDED_EVENT = "sgcs:session-ended";

const SESSION_NOTICE_KEY = "sgcs_session_notice";

export function endSession(): void {
  clearStoredAuth();
  try {
    sessionStorage.setItem(SESSION_NOTICE_KEY, "A sua sessão terminou. Inicie sessão novamente.");
  } catch {
    // sessionStorage indisponível — o redireccionamento continua a funcionar
  }
  window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
}

/** Lê (e apaga) o aviso a mostrar no ecrã de login. */
export function takeSessionNotice(): string | null {
  try {
    const notice = sessionStorage.getItem(SESSION_NOTICE_KEY);
    sessionStorage.removeItem(SESSION_NOTICE_KEY);
    return notice;
  } catch {
    return null;
  }
}
