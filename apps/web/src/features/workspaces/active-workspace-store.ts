const STORAGE_KEY = 'linkforge.activeWorkspaceId';

let currentWorkspaceId: string | null | undefined;
const listeners = new Set<() => void>();

function readStoredWorkspaceId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getActiveWorkspaceIdSnapshot(): string | null {
  if (currentWorkspaceId === undefined) {
    currentWorkspaceId = typeof window === 'undefined' ? null : readStoredWorkspaceId();
  }

  return currentWorkspaceId;
}

export function setActiveWorkspaceId(workspaceId: string): void {
  if (getActiveWorkspaceIdSnapshot() === workspaceId) {
    return;
  }

  currentWorkspaceId = workspaceId;

  try {
    window.localStorage.setItem(STORAGE_KEY, workspaceId);
  } catch {
    // The in-memory selection still works when storage is unavailable.
  }

  for (const listener of listeners) {
    listener();
  }
}

export function subscribeActiveWorkspaceId(listener: () => void): () => void {
  listeners.add(listener);

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) {
      return;
    }

    currentWorkspaceId = readStoredWorkspaceId();
    listener();
  };

  window.addEventListener('storage', handleStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
}
