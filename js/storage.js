/**
 * storage.js
 * Centralized LocalStorage state management with safe initialization,
 * corruption recovery, and atomic persistence.
 */

import { createInitialState } from './data.js';
import { formatSequentialId } from './utils.js';

const STORAGE_KEY = 'skillswap_app_state_v1';

let appState = null;

/**
 * Validates that loaded state has the required top-level structure.
 * @param {any} data
 * @returns {boolean}
 */
function isValidState(data) {
  return (
    data &&
    typeof data === 'object' &&
    Array.isArray(data.members) &&
    data.members.length > 0 &&
    Array.isArray(data.offers) &&
    Array.isArray(data.bookings) &&
    Array.isArray(data.transactions) &&
    typeof data.currentMemberId === 'string' &&
    data.counters &&
    typeof data.counters.booking === 'number' &&
    typeof data.counters.transaction === 'number'
  );
}

/**
 * Loads state from LocalStorage, initializing seed data only on first visit
 * or if stored data is missing/corrupted.
 * @returns {Object}
 */
export function initStorage() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidState(parsed)) {
        // Ensure optional collections exist for backward compatibility
        if (!Array.isArray(parsed.notifications)) parsed.notifications = [];
        if (!parsed.preferences || typeof parsed.preferences !== 'object') {
          parsed.preferences = { darkMode: false };
        }
        if (typeof parsed.counters.notification !== 'number') {
          parsed.counters.notification = parsed.notifications.length + 1;
        }
        appState = parsed;
        return appState;
      }
    }
  } catch (err) {
    console.warn('SkillSwap: LocalStorage corrupted or unreadable, re-initializing.', err);
  }

  appState = createInitialState();
  saveState();
  return appState;
}

/**
 * Returns the live in-memory state (initializing if needed).
 * @returns {Object}
 */
export function getState() {
  if (!appState) {
    return initStorage();
  }
  return appState;
}

/**
 * Persists the current state to LocalStorage.
 */
export function saveState() {
  if (!appState) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
  } catch (err) {
    console.error('SkillSwap: Failed to save state to LocalStorage.', err);
  }
}

/**
 * Resets all application data to the initial sample state.
 * @returns {Object}
 */
export function resetDemoState() {
  const preserveDarkMode = appState?.preferences?.darkMode ?? false;
  appState = createInitialState();
  appState.preferences.darkMode = preserveDarkMode;
  saveState();
  return appState;
}

/**
 * Returns the currently selected member object.
 * @returns {Object}
 */
export function getCurrentMember() {
  const state = getState();
  return (
    state.members.find((m) => m.id === state.currentMemberId) ||
    state.members[0]
  );
}

/**
 * Switches the active demo member and persists the selection.
 * @param {string} memberId
 * @returns {Object|null}
 */
export function setCurrentMember(memberId) {
  const state = getState();
  const member = state.members.find((m) => m.id === memberId);
  if (!member) return null;
  state.currentMemberId = member.id;
  saveState();
  return member;
}

/**
 * Toggles dark mode preference and persists it.
 * @param {boolean} enabled
 */
export function setDarkMode(enabled) {
  const state = getState();
  state.preferences.darkMode = Boolean(enabled);
  saveState();
}

/**
 * Adds a notification for a specific member.
 * @param {string} memberId
 * @param {string} message
 * @param {'info'|'success'|'warning'|'error'} type
 */
export function addNotification(memberId, message, type = 'info') {
  const state = getState();
  const id = formatSequentialId('NTF', state.counters.notification++);
  state.notifications.unshift({
    id,
    memberId,
    message,
    type,
    createdAt: new Date().toISOString(),
    read: false,
  });
  // Keep latest 30 notifications per state to avoid unbounded growth
  if (state.notifications.length > 50) {
    state.notifications = state.notifications.slice(0, 50);
  }
  saveState();
}

/**
 * Marks all notifications for a member as read.
 * @param {string} memberId
 */
export function markMemberNotificationsRead(memberId) {
  const state = getState();
  let changed = false;
  for (const notif of state.notifications) {
    if (notif.memberId === memberId && !notif.read) {
      notif.read = true;
      changed = true;
    }
  }
  if (changed) saveState();
}
