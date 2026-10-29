import { emptyDesk, type DeskState } from './model';

const PREFIX = 'sn-practice-desk-v2:';
/** Before v2 every account on a browser shared this one desk, so its owner is unknown and nobody may inherit it. */
const SHARED_KEY = 'sn-practice-desk-v1';

/** This browser's copy of one account's desk. `synced` means the server already has everything in it. */
export type CachedDesk = { desk: DeskState; synced: boolean };

export function deskKey(userId: string): string {
  return `${PREFIX}${userId}`;
}

function parse(raw: string | null): (DeskState & { synced?: boolean }) | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as DeskState & { synced?: boolean };
    if (!parsed || !Array.isArray(parsed.chats) || !Array.isArray(parsed.folders)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function loadDesk(userId: string): CachedDesk {
  if (typeof window === 'undefined' || !userId) return { desk: emptyDesk(), synced: false };
  try {
    window.localStorage.removeItem(SHARED_KEY);
    const saved = parse(window.localStorage.getItem(deskKey(userId)));
    if (!saved) return { desk: emptyDesk(), synced: false };
    return {
      desk: { folders: saved.folders, chats: saved.chats, activeChatId: saved.activeChatId ?? null },
      synced: saved.synced === true,
    };
  } catch {
    return { desk: emptyDesk(), synced: false };
  }
}

export function saveDesk(userId: string, state: DeskState, synced = false) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(deskKey(userId), JSON.stringify({ ...state, synced }));
  } catch {
    // Storage full or blocked; the server copy still holds the desk.
  }
}

/** Server copy wins; chats and libraries that only this browser has are kept, never dropped. */
export function mergeDesks(server: DeskState, local: DeskState): DeskState {
  const chatIds = new Set(server.chats.map((chat) => chat.id));
  const folderIds = new Set(server.folders.map((folder) => folder.id));
  const chats = [...server.chats, ...local.chats.filter((chat) => !chatIds.has(chat.id))];
  const folders = [...server.folders, ...local.folders.filter((folder) => !folderIds.has(folder.id))];
  const activeChatId = [local.activeChatId, server.activeChatId].find(
    (id) => id && chats.some((chat) => chat.id === id),
  );
  return { folders, chats, activeChatId: activeChatId ?? null };
}
