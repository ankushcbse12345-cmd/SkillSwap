/**
 * app.js
 * Main UI controller for SkillSwap.
 * Connects DOM events to modular business logic without global namespace pollution.
 */

import {
  BOOKING_STATUS,
  bookSession,
  calculateRefundPreview,
  cancelBooking,
  getMemberSessions,
  rateCompletedSession,
} from './booking.js';
import { CATEGORIES, SKILL_LEVELS } from './data.js';
import {
  getAvailableSlots,
  getFilteredOffers,
  getOfferById,
  getRecommendedOffers,
} from './marketplace.js';
import {
  addSlotToOffer,
  canCompleteBooking,
  completeSession,
  createSkillOffer,
  getMentorBookings,
  getMentorLeaderboard,
  getMentorOffers,
} from './mentor.js';
import {
  getCurrentMember,
  getState,
  initStorage,
  markMemberNotificationsRead,
  resetDemoState,
  setCurrentMember,
  setDarkMode,
} from './storage.js';
import {
  escapeHtml,
  formatDate,
  formatDateTime,
  formatRelativeTime,
  formatTimeRange,
  showConfirmDialog,
  showToast,
} from './utils.js';
import { exportWalletCsv, getWalletSummary } from './wallet.js';

const VIEW_META = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Overview of your time credits, upcoming sessions, and recommendations',
  },
  marketplace: {
    title: 'Skill Marketplace',
    subtitle: 'Discover peer mentors and book 1-on-1 skill sessions',
  },
  wallet: {
    title: 'My Wallet',
    subtitle: 'Ledger-verified time credit balance and transaction history',
  },
  sessions: {
    title: 'My Sessions',
    subtitle: 'Track upcoming bookings, cancellations, and mentor ratings',
  },
  mentor: {
    title: 'Mentor Desk',
    subtitle: 'Publish skill offers, manage learner bookings, and complete sessions',
  },
  leaderboard: {
    title: 'Leaderboard',
    subtitle: 'Top peer mentors ranked by completed teaching sessions',
  },
};

const uiState = {
  activeView: 'dashboard',
  sessionTab: 'all',
  marketFilters: {
    search: '',
    category: 'all',
    level: 'all',
    sortBy: 'featured',
  },
  ratingTargetBookingId: null,
  selectedStars: 5,
  addSlotOfferId: null,
};

/* ==========================================================================
   Initialization
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  initStorage();
  populateStaticSelects();
  applyThemeFromState();
  resetOfferFormSlots();
  bindEvents();
  renderAll();
});

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

function populateStaticSelects() {
  const state = getState();

  const memberSelect = document.getElementById('member-select');
  if (memberSelect) {
    memberSelect.innerHTML = state.members
      .map(
        (m) =>
          `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)} (${escapeHtml(m.id)})</option>`
      )
      .join('');
    memberSelect.value = state.currentMemberId;
  }

  const marketCat = document.getElementById('market-category');
  const offerCat = document.getElementById('offer-category');
  const catOptions = CATEGORIES.map(
    (c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`
  ).join('');
  if (marketCat) marketCat.innerHTML = `<option value="all">All Categories</option>${catOptions}`;
  if (offerCat) offerCat.innerHTML = catOptions;

  const marketLevel = document.getElementById('market-level');
  const offerLevel = document.getElementById('offer-level');
  const levelOptions = SKILL_LEVELS.map(
    (l) => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`
  ).join('');
  if (marketLevel) marketLevel.innerHTML = `<option value="all">All Levels</option>${levelOptions}`;
  if (offerLevel) offerLevel.innerHTML = levelOptions;
}

function applyThemeFromState() {
  const state = getState();
  const isDark = Boolean(state.preferences?.darkMode);
  document.body.classList.toggle('dark-mode', isDark);
  const toggleBtn = document.getElementById('dark-mode-toggle');
  if (toggleBtn) {
    toggleBtn.innerHTML = `<i data-lucide="${isDark ? 'sun' : 'moon'}"></i>`;
  }
}

/* ==========================================================================
   Event Binding (Single Registration)
   ========================================================================== */

function bindEvents() {
  // Sidebar navigation
  document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // Quick-navigation buttons inside views
  document.body.addEventListener('click', (e) => {
    const goBtn = e.target.closest('[data-go-view]');
    if (goBtn) {
      switchView(goBtn.dataset.goView);
    }
  });

  document.getElementById('topbar-wallet-pill')?.addEventListener('click', () => {
    switchView('wallet');
  });

  // Mobile sidebar drawer
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const closeDrawer = () => {
    sidebar?.classList.remove('is-open');
    backdrop?.classList.remove('is-open');
  };
  document.getElementById('sidebar-open-btn')?.addEventListener('click', () => {
    sidebar?.classList.add('is-open');
    backdrop?.classList.add('is-open');
  });
  document.getElementById('sidebar-close-btn')?.addEventListener('click', closeDrawer);
  backdrop?.addEventListener('click', closeDrawer);

  // Member switcher
  document.getElementById('member-select')?.addEventListener('change', (e) => {
    const member = setCurrentMember(e.target.value);
    if (member) {
      renderAll();
      showToast(`Switched active member to ${member.name} (${member.id})`, 'info');
    }
  });

  // Dark mode toggle
  document.getElementById('dark-mode-toggle')?.addEventListener('click', () => {
    const nextDark = !document.body.classList.contains('dark-mode');
    setDarkMode(nextDark);
    applyThemeFromState();
    refreshIcons();
  });

  // Notifications dropdown
  const notifBtn = document.getElementById('notification-btn');
  const notifDropdown = document.getElementById('notification-dropdown');
  notifBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = notifDropdown.hidden;
    notifDropdown.hidden = !isHidden;
    notifBtn.setAttribute('aria-expanded', String(isHidden));
  });
  document.addEventListener('click', (e) => {
    if (notifDropdown && !notifDropdown.hidden && !e.target.closest('.notification-wrapper')) {
      notifDropdown.hidden = true;
      notifBtn?.setAttribute('aria-expanded', 'false');
    }
  });
  document.getElementById('mark-notifications-read')?.addEventListener('click', () => {
    const member = getCurrentMember();
    markMemberNotificationsRead(member.id);
    renderNotifications();
  });

  // Reset Demo button
  document.getElementById('reset-demo-btn')?.addEventListener('click', async () => {
    const confirmed = await showConfirmDialog({
      title: 'Reset Demo Data',
      message:
        'This will restore all 5 demo members, 12 sample skill offers, and reset all bookings and wallet ledgers to 10 initial credits.\n\nContinue?',
      confirmText: 'Reset Demo',
      variant: 'danger',
    });
    if (!confirmed) return;
    resetDemoState();
    populateStaticSelects();
    resetOfferFormSlots();
    renderAll();
    showToast('Demo data has been restored to its initial state.', 'success');
  });

  // Marketplace filters
  const marketSearch = document.getElementById('market-search');
  const marketCat = document.getElementById('market-category');
  const marketLevel = document.getElementById('market-level');
  const marketSort = document.getElementById('market-sort');

  marketSearch?.addEventListener('input', (e) => {
    uiState.marketFilters.search = e.target.value;
    renderMarketplace();
  });
  marketCat?.addEventListener('change', (e) => {
    uiState.marketFilters.category = e.target.value;
    renderMarketplace();
  });
  marketLevel?.addEventListener('change', (e) => {
    uiState.marketFilters.level = e.target.value;
    renderMarketplace();
  });
  marketSort?.addEventListener('change', (e) => {
    uiState.marketFilters.sortBy = e.target.value;
    renderMarketplace();
  });
  document.getElementById('market-clear-filters')?.addEventListener('click', () => {
    uiState.marketFilters = { search: '', category: 'all', level: 'all', sortBy: 'featured' };
    if (marketSearch) marketSearch.value = '';
    if (marketCat) marketCat.value = 'all';
    if (marketLevel) marketLevel.value = 'all';
    if (marketSort) marketSort.value = 'featured';
    renderMarketplace();
  });

  // Marketplace & Dashboard Recommended card clicks (open Offer Modal)
  const handleOfferOpen = (e) => {
    const btn = e.target.closest('[data-open-offer]');
    if (!btn) return;
    openOfferModal(btn.dataset.openOffer);
  };
  document.getElementById('marketplace-grid')?.addEventListener('click', handleOfferOpen);
  document.getElementById('dash-recommended-grid')?.addEventListener('click', handleOfferOpen);

  // Offer modal close & booking slot click
  const offerModal = document.getElementById('offer-modal');
  document.getElementById('offer-modal-close')?.addEventListener('click', () => closeModal(offerModal));
  offerModal?.addEventListener('click', (e) => {
    if (e.target === offerModal) closeModal(offerModal);
  });
  document.getElementById('offer-modal-body')?.addEventListener('click', async (e) => {
    const bookBtn = e.target.closest('[data-book-slot]');
    if (!bookBtn) return;
    const offerId = bookBtn.dataset.offerId;
    const slotId = bookBtn.dataset.bookSlot;
    await handleBookSlotClick(offerId, slotId);
  });

  // Export Wallet CSV
  document.getElementById('export-csv-btn')?.addEventListener('click', () => {
    const member = getCurrentMember();
    exportWalletCsv(member.id, member.name);
    showToast('Wallet transaction ledger exported as CSV.', 'success');
  });

  // My Sessions tabs
  document.querySelectorAll('.tab-btn[data-session-tab]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      uiState.sessionTab = tabBtn.dataset.sessionTab;
      document.querySelectorAll('.tab-btn[data-session-tab]').forEach((b) => {
        b.classList.toggle('is-active', b === tabBtn);
      });
      renderSessions();
    });
  });

  // My Sessions actions (Cancel / Rate)
  document.getElementById('sessions-list')?.addEventListener('click', async (e) => {
    const cancelBtn = e.target.closest('[data-cancel-booking]');
    if (cancelBtn) {
      await handleCancelBookingClick(cancelBtn.dataset.cancelBooking);
      return;
    }
    const rateBtn = e.target.closest('[data-rate-booking]');
    if (rateBtn) {
      openRatingModal(rateBtn.dataset.rateBooking);
    }
  });

  // Rating modal
  const ratingModal = document.getElementById('rating-modal');
  document.getElementById('rating-modal-close')?.addEventListener('click', () => closeModal(ratingModal));
  document.getElementById('rating-modal-cancel')?.addEventListener('click', () => closeModal(ratingModal));
  ratingModal?.addEventListener('click', (e) => {
    if (e.target === ratingModal) closeModal(ratingModal);
  });
  document.getElementById('star-picker')?.addEventListener('click', (e) => {
    const starBtn = e.target.closest('.star-btn');
    if (!starBtn) return;
    uiState.selectedStars = Number(starBtn.dataset.stars);
    updateStarPickerUI();
  });
  document.getElementById('rating-modal-submit')?.addEventListener('click', () => {
    const member = getCurrentMember();
    if (!uiState.ratingTargetBookingId) return;
    const res = rateCompletedSession({
      bookingId: uiState.ratingTargetBookingId,
      learnerId: member.id,
      stars: uiState.selectedStars,
    });
    if (!res.ok) {
      showToast(res.error, 'error');
      return;
    }
    closeModal(ratingModal);
    renderAll();
    showToast(`Submitted ${uiState.selectedStars}/5 star rating!`, 'success');
  });

  // Mentor Desk: Create Offer Form
  document.getElementById('add-form-slot-btn')?.addEventListener('click', () => {
    appendSlotInputRow();
  });
  document.getElementById('form-slots-container')?.addEventListener('click', (e) => {
    const removeBtn = e.target.closest('[data-remove-slot-row]');
    if (!removeBtn) return;
    const container = document.getElementById('form-slots-container');
    if (container && container.children.length > 1) {
      removeBtn.closest('.slot-input-row')?.remove();
    } else {
      showToast('At least one time slot row is required.', 'warning');
    }
  });
  document.getElementById('create-offer-form')?.addEventListener('submit', handleCreateOfferSubmit);

  // Mentor Desk: Complete session & Add slot to existing offer
  document.getElementById('mentor-bookings-list')?.addEventListener('click', async (e) => {
    const completeBtn = e.target.closest('[data-complete-booking]');
    if (!completeBtn) return;
    await handleCompleteBookingClick(completeBtn.dataset.completeBooking);
  });

  document.getElementById('mentor-offers-list')?.addEventListener('click', (e) => {
    const addBtn = e.target.closest('[data-add-offer-slot]');
    if (!addBtn) return;
    openAddSlotModal(addBtn.dataset.addOfferSlot);
  });

  // Add Slot modal
  const addSlotModal = document.getElementById('add-slot-modal');
  document.getElementById('add-slot-modal-close')?.addEventListener('click', () => closeModal(addSlotModal));
  document.getElementById('add-slot-cancel')?.addEventListener('click', () => closeModal(addSlotModal));
  addSlotModal?.addEventListener('click', (e) => {
    if (e.target === addSlotModal) closeModal(addSlotModal);
  });
  document.getElementById('add-slot-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const member = getCurrentMember();
    const dtInput = document.getElementById('add-slot-datetime');
    const res = addSlotToOffer({
      mentorId: member.id,
      offerId: uiState.addSlotOfferId,
      startTime: dtInput?.value,
    });
    if (!res.ok) {
      showToast(res.error, 'error');
      return;
    }
    closeModal(addSlotModal);
    renderAll();
    showToast('Added new future time slot to your offer.', 'success');
  });
}

/* ==========================================================================
   Navigation & Modals
   ========================================================================== */

function switchView(viewName) {
  if (!VIEW_META[viewName]) return;
  uiState.activeView = viewName;

  document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.view === viewName);
  });
  document.querySelectorAll('.view').forEach((sec) => {
    sec.classList.toggle('is-active', sec.id === `view-${viewName}`);
  });

  const titleEl = document.getElementById('topbar-title');
  const subEl = document.getElementById('topbar-subtitle');
  if (titleEl) titleEl.textContent = VIEW_META[viewName].title;
  if (subEl) subEl.textContent = VIEW_META[viewName].subtitle;

  // Close mobile drawer if open
  document.getElementById('sidebar')?.classList.remove('is-open');
  document.getElementById('sidebar-backdrop')?.classList.remove('is-open');
}

function openModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.add('is-open');
  modalEl.setAttribute('aria-hidden', 'false');
}

function closeModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.remove('is-open');
  modalEl.setAttribute('aria-hidden', 'true');
}

/* ==========================================================================
   Render Orchestrator
   ========================================================================== */

function renderAll() {
  renderTopbarAndBadges();
  renderNotifications();
  renderDashboard();
  renderMarketplace();
  renderWallet();
  renderSessions();
  renderMentorDesk();
  renderLeaderboard();
  refreshIcons();
}

function renderTopbarAndBadges() {
  const member = getCurrentMember();
  const summary = getWalletSummary(member.id);

  const memberSelect = document.getElementById('member-select');
  if (memberSelect && memberSelect.value !== member.id) {
    memberSelect.value = member.id;
  }

  const avatarEl = document.getElementById('topbar-member-avatar');
  if (avatarEl) {
    avatarEl.src = member.avatar;
    avatarEl.alt = member.name;
  }

  const balEl = document.getElementById('topbar-balance');
  if (balEl) balEl.textContent = String(summary.balance);

  // Nav badges
  const upcomingLearner = getMemberSessions(member.id, 'upcoming').length;
  const sessionsBadge = document.getElementById('nav-sessions-badge');
  if (sessionsBadge) {
    sessionsBadge.textContent = String(upcomingLearner);
    sessionsBadge.hidden = upcomingLearner === 0;
  }

  const pendingMentor = getMentorBookings(member.id).filter(
    (b) => b.status === BOOKING_STATUS.BOOKED
  ).length;
  const mentorBadge = document.getElementById('nav-mentor-badge');
  if (mentorBadge) {
    mentorBadge.textContent = String(pendingMentor);
    mentorBadge.hidden = pendingMentor === 0;
  }
}

function renderNotifications() {
  const state = getState();
  const member = getCurrentMember();
  const list = state.notifications.filter((n) => n.memberId === member.id);
  const unreadCount = list.filter((n) => !n.read).length;

  const dot = document.getElementById('notification-dot');
  if (dot) {
    dot.textContent = String(unreadCount);
    dot.hidden = unreadCount === 0;
  }

  const listEl = document.getElementById('notification-list');
  if (!listEl) return;

  if (list.length === 0) {
    listEl.innerHTML = `<div class="notification-item"><span class="muted-text">No notifications yet.</span></div>`;
    return;
  }

  listEl.innerHTML = list
    .slice(0, 12)
    .map(
      (n) => `
      <div class="notification-item ${n.read ? '' : 'is-unread'}">
        <span>${escapeHtml(n.message)}</span>
        <span class="notification-time">${escapeHtml(formatDateTime(n.createdAt))}</span>
      </div>
    `
    )
    .join('');
}

/* ==========================================================================
   1. Dashboard
   ========================================================================== */

function renderDashboard() {
  const member = getCurrentMember();
  const wallet = getWalletSummary(member.id);
  const learnerSessions = getMemberSessions(member.id, 'all');
  const mentorBookings = getMentorBookings(member.id);

  const upcomingLearner = learnerSessions.filter((b) => b.status === BOOKING_STATUS.BOOKED);
  const upcomingMentor = mentorBookings.filter((b) => b.status === BOOKING_STATUS.BOOKED);
  const allUpcoming = [
    ...upcomingLearner.map((b) => ({ ...b, roleLabel: 'Learning' })),
    ...upcomingMentor.map((b) => ({ ...b, roleLabel: 'Mentoring' })),
  ].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  const learnedCompleted = learnerSessions.filter((b) => b.status === BOOKING_STATUS.COMPLETED).length;
  const taughtCompleted = mentorBookings.filter((b) => b.status === BOOKING_STATUS.COMPLETED).length;

  document.getElementById('dash-member-avatar').src = member.avatar;
  document.getElementById('dash-welcome-name').textContent = `Welcome back, ${member.name}`;
  document.getElementById('dash-member-id').textContent = `Member ID: ${member.id} · ${member.role}`;
  document.getElementById('dash-balance-big').textContent = `${wallet.balance} Credits`;

  document.getElementById('stat-balance').textContent = String(wallet.balance);
  document.getElementById('stat-upcoming').textContent = String(allUpcoming.length);
  document.getElementById('stat-completed').textContent = String(learnedCompleted + taughtCompleted);
  document.getElementById('stat-taught-learned').textContent = `${taughtCompleted} / ${learnedCompleted}`;

  // Upcoming Calendar / Timeline
  const upcomingEl = document.getElementById('dash-upcoming-list');
  if (allUpcoming.length === 0) {
    upcomingEl.innerHTML = `
      <div class="empty-state">
        <i data-lucide="calendar"></i>
        <h4>No upcoming sessions</h4>
        <p>Browse the Skill Marketplace to book your next 1-on-1 session.</p>
      </div>
    `;
  } else {
    upcomingEl.innerHTML = allUpcoming
      .slice(0, 5)
      .map(
        (b) => `
        <div class="list-row">
          <div class="list-row-main">
            <span class="list-row-title">${escapeHtml(b.skillTitle)}</span>
            <span class="muted-text">
              ${escapeHtml(formatDate(b.startTime))} · ${escapeHtml(formatTimeRange(b.startTime, b.endTime))}
              &bull; ${b.roleLabel === 'Learning' ? `with ${escapeHtml(b.mentorName)}` : `Learner: ${escapeHtml(b.learnerName)}`}
            </span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="badge ${b.roleLabel === 'Mentoring' ? 'badge-indigo' : 'badge-sky'}">${b.roleLabel}</span>
            <span class="badge badge-neutral">${escapeHtml(formatRelativeTime(b.startTime))}</span>
          </div>
        </div>
      `
      )
      .join('');
  }

  // Recent Transactions
  const recentTxEl = document.getElementById('dash-recent-tx');
  if (wallet.transactions.length === 0) {
    recentTxEl.innerHTML = `
      <div class="empty-state">
        <i data-lucide="receipt"></i>
        <h4>No transactions yet</h4>
        <p>Your initial 10 credits are ready. Book a session or teach to see ledger entries.</p>
      </div>
    `;
  } else {
    recentTxEl.innerHTML = wallet.transactions
      .slice(0, 5)
      .map((tx) => {
        const signClass =
          tx.amount > 0 ? 'tx-amount-pos' : tx.amount < 0 ? 'tx-amount-neg' : 'tx-amount-zero';
        const signText = tx.amount > 0 ? `+${tx.amount}` : String(tx.amount);
        return `
          <div class="list-row">
            <div class="list-row-main">
              <span class="list-row-title">${escapeHtml(tx.type)} · ${escapeHtml(tx.bookingId || '')}</span>
              <span class="muted-text">${escapeHtml(tx.description)}</span>
            </div>
            <span class="${signClass}">${signText} cr</span>
          </div>
        `;
      })
      .join('');
  }

  // Recommended Skills
  const recEl = document.getElementById('dash-recommended-grid');
  const recs = getRecommendedOffers(member.id, 3);
  if (recs.length === 0) {
    recEl.innerHTML = `<p class="muted-text">No recommendations available right now.</p>`;
  } else {
    recEl.innerHTML = recs
      .map((offer) => {
        const slots = getAvailableSlots(offer);
        return `
          <div class="offer-card">
            <div class="offer-card-top">
              <span class="badge badge-indigo">${escapeHtml(offer.category)}</span>
              <span class="badge badge-neutral">${escapeHtml(offer.level)}</span>
            </div>
            <div>
              <h4 class="offer-title">${escapeHtml(offer.title)}</h4>
              <p class="muted-text">by ${escapeHtml(offer.mentorName)} · ${offer.duration}m</p>
            </div>
            <div class="offer-card-footer">
              <span class="credit-tag">${offer.creditCost} Credits</span>
              <button class="btn btn-secondary btn-sm" data-open-offer="${escapeHtml(offer.id)}" type="button">
                ${slots.length} slot${slots.length === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }
}

/* ==========================================================================
   2. Skill Marketplace
   ========================================================================== */

function renderMarketplace() {
  const member = getCurrentMember();
  const offers = getFilteredOffers(uiState.marketFilters);
  const grid = document.getElementById('marketplace-grid');
  const countEl = document.getElementById('market-results-count');
  const clearBtn = document.getElementById('market-clear-filters');

  const hasFilters =
    uiState.marketFilters.search.trim() !== '' ||
    uiState.marketFilters.category !== 'all' ||
    uiState.marketFilters.level !== 'all' ||
    uiState.marketFilters.sortBy !== 'featured';

  if (clearBtn) clearBtn.hidden = !hasFilters;
  if (countEl) countEl.textContent = `Showing ${offers.length} skill offer${offers.length === 1 ? '' : 's'}`;

  if (offers.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <i data-lucide="search-x"></i>
        <h4>No matching skill offers</h4>
        <p>Try adjusting your search query, category, or skill level filters.</p>
      </div>
    `;
    refreshIcons();
    return;
  }

  grid.innerHTML = offers
    .map((offer) => {
      const availableSlots = getAvailableSlots(offer);
      const isFullyBooked = availableSlots.length === 0;
      const isOwnOffer = offer.mentorId === member.id;
      const ratingText =
        offer.reviewCount > 0
          ? `${offer.averageRating.toFixed(1)} (${offer.reviewCount})`
          : 'New (0)';

      let actionBtnHtml = '';
      if (isOwnOffer) {
        actionBtnHtml = `<button class="btn btn-secondary btn-sm" data-open-offer="${escapeHtml(offer.id)}" type="button">Your Offer</button>`;
      } else if (isFullyBooked) {
        actionBtnHtml = `<button class="btn btn-secondary btn-sm" disabled type="button">Fully Booked</button>`;
      } else {
        actionBtnHtml = `<button class="btn btn-primary btn-sm" data-open-offer="${escapeHtml(offer.id)}" type="button">View &amp; Book</button>`;
      }

      return `
        <article class="offer-card">
          <div class="offer-card-top">
            <span class="badge badge-indigo">${escapeHtml(offer.category)}</span>
            ${
              isFullyBooked
                ? '<span class="badge badge-danger">Fully Booked</span>'
                : `<span class="badge badge-success">${availableSlots.length} slot${availableSlots.length === 1 ? '' : 's'} left</span>`
            }
          </div>

          <div>
            <h3 class="offer-title">${escapeHtml(offer.title)}</h3>
            <p class="offer-desc">${escapeHtml(offer.description)}</p>
          </div>

          <div class="offer-mentor">
            <img src="${escapeHtml(offer.mentorAvatar)}" alt="${escapeHtml(offer.mentorName)}" class="avatar-md">
            <div class="offer-mentor-meta">
              <strong>${escapeHtml(offer.mentorName)} ${isOwnOffer ? '(You)' : ''}</strong>
              <span class="muted-text">Mentor ID: ${escapeHtml(offer.mentorId)}</span>
            </div>
          </div>

          <div class="offer-meta-row">
            <span class="offer-meta-item"><i data-lucide="bar-chart-2"></i>${escapeHtml(offer.level)}</span>
            <span class="offer-meta-item"><i data-lucide="clock"></i>${offer.duration} min</span>
            <span class="offer-meta-item"><i data-lucide="star" class="star-inline"></i>${ratingText}</span>
          </div>

          <div class="offer-card-footer">
            <span class="credit-tag">${offer.creditCost} Credit${offer.creditCost === 1 ? '' : 's'}</span>
            ${actionBtnHtml}
          </div>
        </article>
      `;
    })
    .join('');

  refreshIcons();
}

function openOfferModal(offerId) {
  const offer = getOfferById(offerId);
  if (!offer) return;

  const member = getCurrentMember();
  const availableSlots = getAvailableSlots(offer);
  const isOwnOffer = offer.mentorId === member.id;
  const modal = document.getElementById('offer-modal');

  document.getElementById('offer-modal-category').textContent = `${offer.category} · ${offer.level}`;
  document.getElementById('offer-modal-title').textContent = offer.title;

  const ratingText =
    offer.reviewCount > 0
      ? `${offer.averageRating.toFixed(2)} / 5 (${offer.reviewCount} review${offer.reviewCount === 1 ? '' : 's'})`
      : 'No reviews yet';

  let slotsHtml = '';
  if (availableSlots.length === 0) {
    slotsHtml = `
      <div class="empty-state">
        <i data-lucide="calendar-x"></i>
        <h4>Fully Booked</h4>
        <p>All time slots for this skill are currently booked.</p>
      </div>
    `;
  } else {
    slotsHtml = `
      <div class="slot-list">
        ${availableSlots
          .map(
            (slot) => `
          <div class="slot-option">
            <div>
              <strong>${escapeHtml(formatDate(slot.startTime))}</strong>
              <div class="muted-text">${escapeHtml(formatTimeRange(slot.startTime, slot.endTime))} (${offer.duration} min)</div>
            </div>
            ${
              isOwnOffer
                ? '<span class="badge badge-neutral">Your Offer</span>'
                : `<button class="btn btn-primary btn-sm" data-book-slot="${escapeHtml(slot.id)}" data-offer-id="${escapeHtml(offer.id)}" type="button">
                     Book (${offer.creditCost} cr)
                   </button>`
            }
          </div>
        `
          )
          .join('')}
      </div>
    `;
  }

  document.getElementById('offer-modal-body').innerHTML = `
    <div class="offer-mentor">
      <img src="${escapeHtml(offer.mentorAvatar)}" alt="${escapeHtml(offer.mentorName)}" class="avatar-lg">
      <div>
        <strong>${escapeHtml(offer.mentorName)} (${escapeHtml(offer.mentorId)})</strong>
        <p class="muted-text">Rating: ${ratingText} &bull; Duration: ${offer.duration} minutes &bull; Cost: ${offer.creditCost} credit(s)</p>
      </div>
    </div>
    <p>${escapeHtml(offer.description)}</p>
    <div>
      <h4 style="margin-bottom: 10px;">Available Time Slots (${availableSlots.length})</h4>
      ${slotsHtml}
    </div>
  `;

  openModal(modal);
  refreshIcons();
}

async function handleBookSlotClick(offerId, slotId) {
  const member = getCurrentMember();
  const offer = getOfferById(offerId);
  const slot = offer?.slots.find((s) => s.id === slotId);
  if (!offer || !slot) {
    showToast('Offer or slot not found.', 'error');
    return;
  }

  const confirmed = await showConfirmDialog({
    title: 'Confirm Session Booking',
    message:
      `Skill: ${offer.title}\n` +
      `Mentor: ${offer.mentorName}\n` +
      `When: ${formatDate(slot.startTime)} (${formatTimeRange(slot.startTime, slot.endTime)})\n` +
      `Duration: ${offer.duration} minutes\n` +
      `Cost: ${offer.creditCost} credit(s)\n\n` +
      `${offer.creditCost} credit(s) will be deducted immediately from your wallet.`,
    confirmText: `Confirm & Pay ${offer.creditCost} Credit(s)`,
    variant: 'primary',
  });

  if (!confirmed) return;

  const res = bookSession({
    learnerId: member.id,
    offerId,
    slotId,
  });

  if (!res.ok) {
    showToast(res.error, 'error');
    return;
  }

  closeModal(document.getElementById('offer-modal'));
  renderAll();
  showToast(`Booked "${offer.title}"! Booking ID: ${res.booking.id}`, 'success');
}

/* ==========================================================================
   3. My Wallet
   ========================================================================== */

function renderWallet() {
  const member = getCurrentMember();
  const summary = getWalletSummary(member.id);
  const ledgerSum = summary.balance - summary.initialCredits;

  document.getElementById('wallet-balance').textContent = `${summary.balance} Credits`;
  document.getElementById('wallet-earned').textContent = `${summary.totalEarned} Credits`;
  document.getElementById('wallet-spent').textContent = `${summary.totalSpent} Credits`;
  document.getElementById('wallet-refunds').textContent = `${summary.totalRefunds} Credits`;
  document.getElementById('wallet-ledger-formula').textContent =
    `Integrity Check: ${summary.initialCredits} initial + (${ledgerSum >= 0 ? '+' : ''}${ledgerSum} ledger) = ${summary.balance} credits`;

  const tbody = document.getElementById('wallet-tx-body');
  if (summary.transactions.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="muted-text" style="text-align:center;padding:28px;">
          No ledger transactions yet for ${escapeHtml(member.name)}. Initial balance is ${summary.initialCredits} credits.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = summary.transactions
    .map((tx) => {
      const badgeClass =
        tx.type === 'Earning'
          ? 'badge-success'
          : tx.type === 'Refund'
          ? 'badge-warning'
          : 'badge-indigo';
      const amtClass =
        tx.amount > 0 ? 'tx-amount-pos' : tx.amount < 0 ? 'tx-amount-neg' : 'tx-amount-zero';
      const amtText = tx.amount > 0 ? `+${tx.amount}` : String(tx.amount);

      return `
        <tr>
          <td><code>${escapeHtml(tx.id)}</code></td>
          <td><span class="badge ${badgeClass}">${escapeHtml(tx.type)}</span></td>
          <td class="${amtClass}">${amtText}</td>
          <td>${escapeHtml(formatDateTime(tx.timestamp))}</td>
          <td><code>${escapeHtml(tx.bookingId || '-')}</code></td>
          <td>${escapeHtml(tx.description)}</td>
        </tr>
      `;
    })
    .join('');
}

/* ==========================================================================
   4. My Sessions
   ========================================================================== */

function renderSessions() {
  const member = getCurrentMember();
  const sessions = getMemberSessions(member.id, uiState.sessionTab);
  const container = document.getElementById('sessions-list');

  if (sessions.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <i data-lucide="calendar-off"></i>
        <h4>No sessions in this view</h4>
        <p>Book a session from the Skill Marketplace to get started.</p>
      </div>
    `;
    refreshIcons();
    return;
  }

  container.innerHTML = sessions
    .map((b) => {
      const statusBadge =
        b.status === BOOKING_STATUS.BOOKED
          ? 'badge-indigo'
          : b.status === BOOKING_STATUS.COMPLETED
          ? 'badge-success'
          : 'badge-danger';

      let actionHtml = '';
      if (b.status === BOOKING_STATUS.BOOKED) {
        actionHtml = `
          <button class="btn btn-danger btn-sm" data-cancel-booking="${escapeHtml(b.id)}" type="button">
            Cancel Session
          </button>
        `;
      } else if (b.status === BOOKING_STATUS.COMPLETED && !b.rated) {
        actionHtml = `
          <button class="btn btn-primary btn-sm" data-rate-booking="${escapeHtml(b.id)}" type="button">
            <i data-lucide="star"></i> Rate Session
          </button>
        `;
      } else if (b.status === BOOKING_STATUS.COMPLETED && b.rated) {
        actionHtml = `<span class="badge badge-warning">Rated ${b.rating}/5 ★</span>`;
      } else if (b.status === BOOKING_STATUS.CANCELLED) {
        actionHtml = `<span class="muted-text">Refunded: ${b.refundAmount} credit(s)</span>`;
      }

      return `
        <article class="session-card">
          <div class="session-card-head">
            <div>
              <span class="session-id">${escapeHtml(b.id)}</span>
              <h3 class="offer-title">${escapeHtml(b.skillTitle)}</h3>
            </div>
            <span class="badge ${statusBadge}">${escapeHtml(b.status)}</span>
          </div>

          <div class="session-details-grid">
            <div><strong>Mentor:</strong> ${escapeHtml(b.mentorName)}</div>
            <div><strong>Cost:</strong> ${b.creditCost} credit(s)</div>
            <div><strong>Date:</strong> ${escapeHtml(formatDate(b.startTime))}</div>
            <div><strong>Time:</strong> ${escapeHtml(formatTimeRange(b.startTime, b.endTime))}</div>
            <div><strong>Duration:</strong> ${b.duration} min</div>
            <div><strong>Category:</strong> ${escapeHtml(b.category)}</div>
          </div>

          <div class="session-actions">
            <span class="muted-text">${b.status === BOOKING_STATUS.BOOKED ? escapeHtml(formatRelativeTime(b.startTime)) : ''}</span>
            ${actionHtml}
          </div>
        </article>
      `;
    })
    .join('');

  refreshIcons();
}

async function handleCancelBookingClick(bookingId) {
  const member = getCurrentMember();
  const state = getState();
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking) return;

  const preview = calculateRefundPreview(booking);
  const policyText = preview.isFullRefund
    ? 'More than 2 hours remaining: 100% refund.'
    : 'Less than 2 hours remaining: 50% (floored) refund.';

  const confirmed = await showConfirmDialog({
    title: 'Cancel Booked Session',
    message:
      `Cancel "${booking.skillTitle}" (${booking.id})?\n\n` +
      `${policyText}\n` +
      `Eligible Refund: ${preview.refundAmount} credit(s).`,
    confirmText: `Cancel & Refund ${preview.refundAmount} Credit(s)`,
    variant: 'danger',
  });

  if (!confirmed) return;

  const res = cancelBooking({ bookingId, actorMemberId: member.id });
  if (!res.ok) {
    showToast(res.error, 'error');
    return;
  }

  renderAll();
  showToast(`Session ${bookingId} cancelled. ${res.refundAmount} credit(s) refunded.`, 'success');
}

function openRatingModal(bookingId) {
  const state = getState();
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking) return;

  uiState.ratingTargetBookingId = bookingId;
  uiState.selectedStars = 5;
  document.getElementById('rating-modal-desc').textContent =
    `How was your "${booking.skillTitle}" session with ${booking.mentorName}?`;
  updateStarPickerUI();
  openModal(document.getElementById('rating-modal'));
  refreshIcons();
}

function updateStarPickerUI() {
  document.querySelectorAll('#star-picker .star-btn').forEach((btn) => {
    const val = Number(btn.dataset.stars);
    btn.classList.toggle('is-active', val <= uiState.selectedStars);
  });
}

/* ==========================================================================
   5. Mentor Desk
   ========================================================================== */

function getDefaultFutureDatetimeLocal(daysAhead = 1, hour = 15) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, 0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function appendSlotInputRow(defaultValue = '') {
  const container = document.getElementById('form-slots-container');
  if (!container) return;
  const row = document.createElement('div');
  row.className = 'slot-input-row';
  row.innerHTML = `
    <input type="datetime-local" class="offer-slot-input" value="${escapeHtml(defaultValue)}" required>
    <button class="icon-btn" type="button" data-remove-slot-row aria-label="Remove slot">
      <i data-lucide="trash-2"></i>
    </button>
  `;
  container.appendChild(row);
  refreshIcons();
}

function resetOfferFormSlots() {
  const container = document.getElementById('form-slots-container');
  if (!container) return;
  container.innerHTML = '';
  appendSlotInputRow(getDefaultFutureDatetimeLocal(1, 15));
}

function handleCreateOfferSubmit(e) {
  e.preventDefault();
  const member = getCurrentMember();

  const title = document.getElementById('offer-title')?.value;
  const description = document.getElementById('offer-description')?.value;
  const category = document.getElementById('offer-category')?.value;
  const level = document.getElementById('offer-level')?.value;
  const duration = Number(document.getElementById('offer-duration')?.value);
  const creditCost = Number(document.getElementById('offer-cost')?.value);

  const slotInputs = Array.from(document.querySelectorAll('.offer-slot-input'));
  const slotStarts = slotInputs.map((inp) => inp.value).filter((v) => v.trim() !== '');

  const res = createSkillOffer({
    mentorId: member.id,
    title,
    description,
    category,
    level,
    duration,
    creditCost,
    slotStarts,
  });

  if (!res.ok) {
    showToast(res.error, 'error');
    return;
  }

  e.target.reset();
  resetOfferFormSlots();
  renderAll();
  showToast(`Published "${res.offer.title}" to the Skill Marketplace!`, 'success');
}

function renderMentorDesk() {
  const member = getCurrentMember();
  const bookings = getMentorBookings(member.id);
  const offers = getMentorOffers(member.id);

  const bookingsEl = document.getElementById('mentor-bookings-list');
  if (bookings.length === 0) {
    bookingsEl.innerHTML = `
      <div class="empty-state">
        <i data-lucide="users"></i>
        <h4>No learner bookings yet</h4>
        <p>When learners book your skill offers, they will appear here sorted by start time.</p>
      </div>
    `;
  } else {
    bookingsEl.innerHTML = bookings
      .map((b) => {
        const statusBadge =
          b.status === BOOKING_STATUS.BOOKED
            ? 'badge-indigo'
            : b.status === BOOKING_STATUS.COMPLETED
            ? 'badge-success'
            : 'badge-danger';
        const completeCheck = canCompleteBooking(b, member.id);

        return `
          <div class="list-row">
            <div class="list-row-main">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="list-row-title">${escapeHtml(b.skillTitle)}</span>
                <span class="session-id">${escapeHtml(b.id)}</span>
                <span class="badge ${statusBadge}">${escapeHtml(b.status)}</span>
              </div>
              <span class="muted-text">
                Learner: <strong>${escapeHtml(b.learnerName)}</strong> &bull;
                ${escapeHtml(formatDate(b.startTime))} (${escapeHtml(formatTimeRange(b.startTime, b.endTime))}) &bull;
                ${b.creditCost} credit(s)
              </span>
            </div>
            <div>
              ${
                b.status === BOOKING_STATUS.BOOKED
                  ? `<button class="btn ${completeCheck.allowed ? 'btn-success' : 'btn-secondary'} btn-sm"
                             data-complete-booking="${escapeHtml(b.id)}"
                             type="button"
                             title="${escapeHtml(completeCheck.reason || 'Mark session completed')}">
                       Mark Completed
                     </button>`
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');
  }

  const offersEl = document.getElementById('mentor-offers-list');
  if (offers.length === 0) {
    offersEl.innerHTML = `
      <div class="empty-state">
        <i data-lucide="book-open"></i>
        <h4>No offers published yet</h4>
        <p>Use the form on the left to publish your first skill offer.</p>
      </div>
    `;
  } else {
    offersEl.innerHTML = offers
      .map((o) => {
        const avail = getAvailableSlots(o).length;
        return `
          <div class="list-row">
            <div class="list-row-main">
              <span class="list-row-title">${escapeHtml(o.title)}</span>
              <span class="muted-text">
                ${escapeHtml(o.category)} · ${escapeHtml(o.level)} · ${o.duration}m · ${o.creditCost} cr · ${avail} open slot(s)
              </span>
            </div>
            <button class="btn btn-secondary btn-sm" data-add-offer-slot="${escapeHtml(o.id)}" type="button">
              <i data-lucide="plus"></i> Add Slot
            </button>
          </div>
        `;
      })
      .join('');
  }
}

async function handleCompleteBookingClick(bookingId) {
  const member = getCurrentMember();
  const state = getState();
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking) return;

  // Check eligibility first so early completion attempts get an immediate clear error
  const check = canCompleteBooking(booking, member.id);
  if (!check.allowed) {
    showToast(check.reason, 'error');
    return;
  }

  const confirmed = await showConfirmDialog({
    title: 'Complete Mentoring Session',
    message:
      `Mark "${booking.skillTitle}" (${booking.id}) with ${booking.learnerName} as Completed?\n\n` +
      `+${booking.creditCost} credit(s) will be awarded to your wallet.`,
    confirmText: `Complete & Earn ${booking.creditCost} Credit(s)`,
    variant: 'primary',
  });

  if (!confirmed) return;

  const res = completeSession({ bookingId, mentorId: member.id });
  if (!res.ok) {
    showToast(res.error, 'error');
    return;
  }

  renderAll();
  showToast(`Session ${bookingId} completed! +${booking.creditCost} credit(s) earned.`, 'success');
}

function openAddSlotModal(offerId) {
  const offer = getOfferById(offerId);
  if (!offer) return;
  uiState.addSlotOfferId = offerId;
  document.getElementById('add-slot-offer-name').textContent =
    `Adding a ${offer.duration}-minute slot to "${offer.title}".`;
  document.getElementById('add-slot-datetime').value = getDefaultFutureDatetimeLocal(2, 16);
  openModal(document.getElementById('add-slot-modal'));
}

/* ==========================================================================
   6. Leaderboard
   ========================================================================== */

function renderLeaderboard() {
  const currentMember = getCurrentMember();
  const rows = getMentorLeaderboard();
  const tbody = document.getElementById('leaderboard-body');

  tbody.innerHTML = rows
    .map((entry, idx) => {
      const isMe = entry.memberId === currentMember.id;
      const ratingStr =
        entry.totalReviews > 0 ? `${entry.avgRating.toFixed(2)} ★ (${entry.totalReviews})` : 'No reviews';

      return `
        <tr>
          <td><strong>#${idx + 1}</strong></td>
          <td>
            <div style="display:flex;align-items:center;gap:10px;">
              <img src="${escapeHtml(entry.avatar)}" alt="${escapeHtml(entry.name)}" class="avatar-sm">
              <div>
                <strong>${escapeHtml(entry.name)}</strong> ${isMe ? '<span class="badge badge-indigo">You</span>' : ''}
                <div class="muted-text">${escapeHtml(entry.memberId)} · ${escapeHtml(entry.role)}</div>
              </div>
            </div>
          </td>
          <td><strong>${entry.completedCount}</strong></td>
          <td><span class="tx-amount-pos">+${entry.creditsEarned} cr</span></td>
          <td>${entry.offersCount}</td>
          <td>${ratingStr}</td>
        </tr>
      `;
    })
    .join('');
}
