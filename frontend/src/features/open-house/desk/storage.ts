import { emptyDesk, type DeskState } from './model';

const KEY = 'sn-practice-desk-v1';

export function loadDesk(): DeskState {
  if (typeof window === 'undefined') return emptyDesk();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return emptyDesk();
    const parsed = JSON.parse(raw) as DeskState;
    if (!parsed || !Array.isArray(parsed.chats) || !Array.isArray(parsed.folders)) return emptyDesk();
    return {
      folders: parsed.folders,
      chats: parsed.chats,
      activeChatId: parsed.activeChatId ?? null,
    };
  } catch {
    return emptyDesk();
  }
}

export function saveDesk(state: DeskState) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(KEY, JSON.stringify(state));
}
