import { create } from 'zustand';

/** Legacy key — cleared on boot so old sessions cannot trap users on the splash. */
export const LOGIN_SPLASH_STORAGE_KEY = 'sn-login-splash';

type LoginSplashState = {
  active: boolean;
  show: () => void;
  hide: () => void;
};

/** In-memory only — splash must never persist across full page loads. */
export const useLoginSplashStore = create<LoginSplashState>((set) => ({
  active: false,
  show: () => set({ active: true }),
  hide: () => set({ active: false }),
}));

/** Clear any stuck splash from a previous build / failed login. */
export function resetLoginSplash() {
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.removeItem(LOGIN_SPLASH_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
  useLoginSplashStore.getState().hide();
}
