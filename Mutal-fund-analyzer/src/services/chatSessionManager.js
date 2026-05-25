/**
 * Chat Session Manager
 *
 * Manages multiple named AI chat sessions in localStorage.
 * Each session has: id, title, createdAt, messages[]
 */

const SESSIONS_INDEX_KEY = 'fundlens_sessions_index';
const SESSION_PREFIX = 'fundlens_session_';

function getNamespace(namespace = 'global') {
  return String(namespace || 'global').replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
}

function getIndexKey(namespace = 'global') {
  return `${SESSIONS_INDEX_KEY}_${getNamespace(namespace)}`;
}

function getSessionKey(id, namespace = 'global') {
  return `${SESSION_PREFIX}${getNamespace(namespace)}_${id}`;
}

/** Get all session metadata (index) */
export function getAllSessions(namespace = 'global') {
  try {
    return JSON.parse(localStorage.getItem(getIndexKey(namespace)) || '[]');
  } catch {
    return [];
  }
}

/** Save index back to localStorage */
function saveIndex(index, namespace = 'global') {
  localStorage.setItem(getIndexKey(namespace), JSON.stringify(index));
}

/** Create a new session, returns its id */
export function createSession(title = '', namespace = 'global') {
  const id = `sess_${Date.now()}`;
  const session = {
    id,
    title: title || `Chat ${new Date().toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}`,
    createdAt: Date.now(),
    messageCount: 0,
  };
  const index = getAllSessions(namespace);
  index.unshift(session); // newest first
  saveIndex(index, namespace);
  localStorage.setItem(getSessionKey(id, namespace), JSON.stringify([]));
  return id;
}

/** Load messages for a session */
export function loadSession(id, namespace = 'global') {
  try {
    return JSON.parse(localStorage.getItem(getSessionKey(id, namespace)) || '[]');
  } catch {
    return [];
  }
}

/** Save messages for a session, update title on first user message */
export function saveSession(id, messages, namespace = 'global') {
  localStorage.setItem(getSessionKey(id, namespace), JSON.stringify(messages));
  // Update messageCount and auto-title from first user message
  const index = getAllSessions(namespace);
  const meta = index.find(s => s.id === id);
  if (meta) {
    meta.messageCount = messages.length;
    const firstUser = messages.find(m => m.role === 'user');
    if (firstUser && meta.title.startsWith('Chat ')) {
      meta.title = firstUser.text.slice(0, 40) + (firstUser.text.length > 40 ? '…' : '');
    }
    saveIndex(index, namespace);
  }
}

/** Delete a session */
export function deleteSession(id, namespace = 'global') {
  localStorage.removeItem(getSessionKey(id, namespace));
  const index = getAllSessions(namespace).filter(s => s.id !== id);
  saveIndex(index, namespace);
}

/** Rename a session */
export function renameSession(id, newTitle, namespace = 'global') {
  const index = getAllSessions(namespace);
  const meta = index.find(s => s.id === id);
  if (meta) { meta.title = newTitle; saveIndex(index, namespace); }
}
