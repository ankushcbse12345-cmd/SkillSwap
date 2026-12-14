/**
 * booking.js
 * Centralized session booking, validation, cancellation, refund, and rating logic.
 */

import { MAX_ACTIVE_BOOKINGS, TWO_HOURS_MS } from './data.js';
import { getAvailableSlots } from './marketplace.js';
import { addNotification, getState, saveState } from './storage.js';
import { formatDateTime, formatSequentialId } from './utils.js';
import {
  getMemberBalance,
  recordLedgerTransaction,
  TRANSACTION_TYPES,
} from './wallet.js';

export const BOOKING_STATUS = {
  BOOKED: 'Booked',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

/**
 * Checks whether two time intervals [startA, endA) and [startB, endB) overlap.
 * @param {string} startA
 * @param {string} endA
 * @param {string} startB
 * @param {string} endB
 * @returns {boolean}
 */
export function doIntervalsOverlap(startA, endA, startB, endB) {
  const sA = new Date(startA).getTime();
  const eA = new Date(endA).getTime();
  const sB = new Date(startB).getTime();
  const eB = new Date(endB).getTime();
  return sA < eB && eA > sB;
}

/**
 * Validates all 7 mandatory booking rules before any state mutation.
 * @param {Object} params
 * @param {string} params.learnerId
 * @param {string} params.offerId
 * @param {string} params.slotId
 * @returns {{ ok: boolean, error?: string, offer?: Object, slot?: Object, learner?: Object }}
 */
export function validateBooking({ learnerId, offerId, slotId }) {
  const state = getState();
  const learner = state.members.find((m) => m.id === learnerId);
  if (!learner) {
    return { ok: false, error: 'Selected learner account was not found.' };
  }

  const offer = state.offers.find((o) => o.id === offerId);
  if (!offer) {
    return { ok: false, error: 'Skill offer was not found.' };
  }

  // Rule 6: Learner cannot book their own offer
  if (offer.mentorId === learnerId) {
    return { ok: false, error: 'You cannot book your own skill offer.' };
  }

  // Rule 7: Offer must have available slots
  const availableSlots = getAvailableSlots(offer);
  if (availableSlots.length === 0) {
    return { ok: false, error: 'This offer is currently Fully Booked.' };
  }

  const slot = offer.slots.find((s) => s.id === slotId);
  if (!slot) {
    return { ok: false, error: 'Selected time slot was not found.' };
  }

  // Rule 2: Slot is already taken
  if (slot.isBooked) {
    return { ok: false, error: 'This time slot has already been booked by another learner.' };
  }

  // Rule 3: Slot is in the past
  if (new Date(slot.startTime).getTime() <= Date.now()) {
    return { ok: false, error: 'Cannot book a time slot in the past.' };
  }

  // Rule 1: Learner has sufficient credits
  const balance = getMemberBalance(learnerId);
  if (balance < offer.creditCost) {
    return {
      ok: false,
      error: `Insufficient credits. You have ${balance} credit(s), but this session costs ${offer.creditCost} credit(s).`,
    };
  }

  // Rule 4: Learner already has 3 active Booked sessions
  const activeBookings = state.bookings.filter(
    (b) => b.learnerId === learnerId && b.status === BOOKING_STATUS.BOOKED
  );
  if (activeBookings.length >= MAX_ACTIVE_BOOKINGS) {
    return {
      ok: false,
      error: `Booking limit reached. You can have at most ${MAX_ACTIVE_BOOKINGS} active Booked sessions at a time.`,
    };
  }

  // Rule 5: Learner has another overlapping session (using actual start & end times)
  const overlapping = activeBookings.find((b) =>
    doIntervalsOverlap(slot.startTime, slot.endTime, b.startTime, b.endTime)
  );
  if (overlapping) {
    return {
      ok: false,
      error: `Time conflict: You already have "${overlapping.skillTitle}" (${overlapping.id}) booked during this time.`,
    };
  }

  return { ok: true, offer, slot, learner };
}

/**
 * Books a session after validating all rules, deducting credits via the ledger,
 * and marking the slot unavailable.
 * @param {Object} params
 * @param {string} params.learnerId
 * @param {string} params.offerId
 * @param {string} params.slotId
 * @returns {{ ok: boolean, booking?: Object, error?: string }}
 */
export function bookSession({ learnerId, offerId, slotId }) {
  const validation = validateBooking({ learnerId, offerId, slotId });
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const state = getState();
  const { offer, slot, learner } = validation;
  const bookingId = formatSequentialId('SS', state.counters.booking++);

  const txResult = recordLedgerTransaction({
    memberId: learnerId,
    type: TRANSACTION_TYPES.BOOKING,
    amount: -offer.creditCost,
    bookingId,
    description: `Booked "${offer.title}" with ${offer.mentorName} (${formatDateTime(slot.startTime)})`,
  });

  if (!txResult.ok) {
    // Roll back counter if transaction failed
    state.counters.booking--;
    return { ok: false, error: txResult.error };
  }

  slot.isBooked = true;
  slot.bookedBy = learnerId;
  slot.bookingId = bookingId;

  const booking = {
    id: bookingId,
    offerId: offer.id,
    skillTitle: offer.title,
    category: offer.category,
    mentorId: offer.mentorId,
    mentorName: offer.mentorName,
    learnerId: learner.id,
    learnerName: learner.name,
    slotId: slot.id,
    startTime: slot.startTime,
    endTime: slot.endTime,
    duration: offer.duration,
    creditCost: offer.creditCost,
    status: BOOKING_STATUS.BOOKED,
    createdAt: new Date().toISOString(),
    completedAt: null,
    cancelledAt: null,
    refundAmount: 0,
    rated: false,
    rating: null,
    ratedAt: null,
  };

  state.bookings.push(booking);
  addNotification(
    learnerId,
    `Booked "${offer.title}" (${bookingId}) with ${offer.mentorName} for ${offer.creditCost} credit(s).`,
    'success'
  );
  addNotification(
    offer.mentorId,
    `${learner.name} booked your "${offer.title}" session (${bookingId}) for ${formatDateTime(slot.startTime)}.`,
    'info'
  );
  saveState();

  return { ok: true, booking };
}

/**
 * Calculates the eligible refund for a booking based on the real current time.
 * >= 2 hours before start: 100% refund.
 * < 2 hours before start: floor(cost * 0.5).
 * @param {Object} booking
 * @returns {{ eligible: boolean, refundAmount: number, isFullRefund: boolean, msRemaining: number }}
 */
export function calculateRefundPreview(booking) {
  if (!booking || booking.status !== BOOKING_STATUS.BOOKED) {
    return { eligible: false, refundAmount: 0, isFullRefund: false, msRemaining: 0 };
  }

  const msRemaining = new Date(booking.startTime).getTime() - Date.now();
  const isFullRefund = msRemaining >= TWO_HOURS_MS;
  const refundAmount = isFullRefund
    ? booking.creditCost
    : Math.floor(booking.creditCost * 0.5);

  return {
    eligible: true,
    refundAmount,
    isFullRefund,
    msRemaining,
  };
}

/**
 * Cancels a Booked session, issues the eligible refund to the ledger,
 * and frees the original slot.
 * @param {Object} params
 * @param {string} params.bookingId
 * @param {string} params.actorMemberId
 * @returns {{ ok: boolean, refundAmount?: number, booking?: Object, error?: string }}
 */
export function cancelBooking({ bookingId, actorMemberId }) {
  const state = getState();
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking) {
    return { ok: false, error: 'Booking not found.' };
  }

  if (booking.learnerId !== actorMemberId) {
    return { ok: false, error: 'You can only cancel your own learner sessions.' };
  }

  if (booking.status !== BOOKING_STATUS.BOOKED) {
    return {
      ok: false,
      error: `Cannot cancel a session that is already ${booking.status}.`,
    };
  }

  const { refundAmount, isFullRefund } = calculateRefundPreview(booking);

  const txResult = recordLedgerTransaction({
    memberId: booking.learnerId,
    type: TRANSACTION_TYPES.REFUND,
    amount: refundAmount,
    bookingId: booking.id,
    description: `Refund (${isFullRefund ? '100%' : '50% <2h notice'}) for cancelled "${booking.skillTitle}" (${booking.id})`,
  });

  if (!txResult.ok) {
    return { ok: false, error: txResult.error };
  }

  booking.status = BOOKING_STATUS.CANCELLED;
  booking.cancelledAt = new Date().toISOString();
  booking.refundAmount = refundAmount;

  // Make original slot available again
  const offer = state.offers.find((o) => o.id === booking.offerId);
  if (offer) {
    const slot = offer.slots.find((s) => s.id === booking.slotId);
    if (slot) {
      slot.isBooked = false;
      slot.bookedBy = null;
      slot.bookingId = null;
    }
  }

  addNotification(
    booking.learnerId,
    `Cancelled "${booking.skillTitle}" (${booking.id}). ${refundAmount} credit(s) refunded.`,
    'warning'
  );
  addNotification(
    booking.mentorId,
    `${booking.learnerName} cancelled "${booking.skillTitle}" (${booking.id}). The slot is open again.`,
    'info'
  );
  saveState();

  return { ok: true, refundAmount, booking };
}

/**
 * Submits a 1-5 star rating for a Completed session (once per booking).
 * @param {Object} params
 * @param {string} params.bookingId
 * @param {string} params.learnerId
 * @param {number} params.stars
 * @returns {{ ok: boolean, booking?: Object, offer?: Object, error?: string }}
 */
export function rateCompletedSession({ bookingId, learnerId, stars }) {
  const state = getState();
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking) {
    return { ok: false, error: 'Booking not found.' };
  }

  if (booking.learnerId !== learnerId) {
    return { ok: false, error: 'You can only rate your own sessions.' };
  }

  if (booking.status !== BOOKING_STATUS.COMPLETED) {
    return { ok: false, error: 'Only Completed sessions can be rated.' };
  }

  if (booking.rated) {
    return { ok: false, error: 'You have already rated this session.' };
  }

  const numericStars = Number(stars);
  if (!Number.isInteger(numericStars) || numericStars < 1 || numericStars > 5) {
    return { ok: false, error: 'Rating must be an integer between 1 and 5 stars.' };
  }

  const offer = state.offers.find((o) => o.id === booking.offerId);
  if (!offer) {
    return { ok: false, error: 'Related skill offer could not be found.' };
  }

  booking.rated = true;
  booking.rating = numericStars;
  booking.ratedAt = new Date().toISOString();

  offer.ratingSum = Number(offer.ratingSum || 0) + numericStars;
  offer.reviewCount = Number(offer.reviewCount || 0) + 1;
  offer.averageRating = Number((offer.ratingSum / offer.reviewCount).toFixed(2));

  addNotification(
    offer.mentorId,
    `${booking.learnerName} rated your "${offer.title}" session ${numericStars}/5 stars!`,
    'success'
  );
  saveState();

  return { ok: true, booking, offer };
}

/**
 * Returns learner sessions for a member filtered by tab.
 * @param {string} memberId
 * @param {'all'|'upcoming'|'completed'|'cancelled'} [tab='all']
 * @returns {Array<Object>}
 */
export function getMemberSessions(memberId, tab = 'all') {
  const state = getState();
  const list = state.bookings.filter((b) => b.learnerId === memberId);

  let filtered = list;
  if (tab === 'upcoming') {
    filtered = list.filter((b) => b.status === BOOKING_STATUS.BOOKED);
  } else if (tab === 'completed') {
    filtered = list.filter((b) => b.status === BOOKING_STATUS.COMPLETED);
  } else if (tab === 'cancelled') {
    filtered = list.filter((b) => b.status === BOOKING_STATUS.CANCELLED);
  }

  return [...filtered].sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );
}
