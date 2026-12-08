export interface OperatorSession {
  token: string;
  email: string;
  role: string;
}

const STORAGE_KEY = "sentinella_operator_session";

export function loadStoredOperator(): OperatorSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OperatorSession;
    return parsed?.token && parsed?.email ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStoredOperator(session: OperatorSession | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!session) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage quota errors
  }
}
