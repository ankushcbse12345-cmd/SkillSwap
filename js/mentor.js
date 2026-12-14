/**
 * mentor.js
 * Mentor Desk: creating skill offers, managing mentor bookings,
 * completing sessions, and computing the mentor leaderboard.
 */

import { BOOKING_STATUS } from './booking.js';
import { CATEGORIES, DURATIONS, SKILL_LEVELS } from './data.js';
import { addNotification, getState, saveState } from './storage.js';
import { generateOfferId, generateSlotId } from './utils.js';
import { recordLedgerTransaction, TRANSACTION_TYPES } from './wallet.js';

/**
 * Creates a new skill offer for the current mentor with full validation.
 * @param {Object} params
 * @param {string} params.mentorId
 * @param {string} params.title
 * @param {string} params.description
 * @param {string} params.category
 * @param {string} params.level
 * @param {number} params.duration
 * @param {number} params.creditCost
 * @param {string[]} params.slotStarts Array of date-time strings
 * @returns {{ ok: boolean, offer?: Object, error?: string }}
 */
export function createSkillOffer({
  mentorId,
  title,
  description,
  category,
  level,
  duration,
  creditCost,
  slotStarts,
}) {
  const state = getState();
  const mentor = state.members.find((m) => m.id === mentorId);
  if (!mentor) {
    return { ok: false, error: 'Mentor account not found.' };
  }

  const cleanTitle = String(title || '').trim();
  const cleanDescription = String(description || '').trim();

  if (!cleanTitle) {
    return { ok: false, error: 'Skill title cannot be empty.' };
  }
  if (cleanTitle.length < 2) {
    return { ok: false, error: 'Skill title must be at least 2 characters.' };
  }
  if (!cleanDescription) {
    return { ok: false, error: 'Skill description cannot be empty.' };
  }
  if (!CATEGORIES.includes(category)) {
    return { ok: false, error: 'Please select a valid category.' };
  }
  if (!SKILL_LEVELS.includes(level)) {
    return { ok: false, error: 'Please select a valid skill level.' };
  }

  const numericDuration = Number(duration);
  if (!DURATIONS.includes(numericDuration)) {
    return { ok: false, error: 'Duration must be 30 or 60 minutes.' };
  }

  const numericCost = Number(creditCost);
  if (!Number.isInteger(numericCost) || numericCost < 1 || numericCost > 5) {
    return { ok: false, error: 'Credit cost must be a whole number between 1 and 5.' };
  }

  // Reject duplicate title by the same mentor
  const duplicateOffer = state.offers.find(
    (o) =>
      o.mentorId === mentorId &&
      o.title.trim().toLowerCase() === cleanTitle.toLowerCase()
  );
  if (duplicateOffer) {
    return {
      ok: false,
      error: `You already have an active offer titled "${duplicateOffer.title}".`,
    };
  }

  if (!Array.isArray(slotStarts) || slotStarts.length === 0) {
    return { ok: false, error: 'At least one valid future time slot is mandatory.' };
  }

  const now = Date.now();
  const seenTimes = new Set();
  const slots = [];

  for (const rawStart of slotStarts) {
    const startDate = new Date(rawStart);
    if (Number.isNaN(startDate.getTime())) {
      return { ok: false, error: 'One or more time slots have an invalid date/time.' };
    }
    if (startDate.getTime() <= now) {
      return { ok: false, error: 'All time slots must be in the future.' };
    }

    const startIso = startDate.toISOString();
    if (seenTimes.has(startIso)) {
      return { ok: false, error: 'Duplicate time slots are not allowed on the same offer.' };
    }
    seenTimes.add(startIso);

    const endIso = new Date(startDate.getTime() + numericDuration * 60000).toISOString();
    slots.push({
      id: generateSlotId(),
      startTime: startIso,
      endTime: endIso,
      isBooked: false,
      bookedBy: null,
      bookingId: null,
    });
  }

  slots.sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  const offer = {
    id: generateOfferId(),
    title: cleanTitle,
    description: cleanDescription,
    category,
    level,
    duration: numericDuration,
    creditCost: numericCost,
    mentorId: mentor.id,
    mentorName: mentor.name,
    mentorAvatar: mentor.avatar,
    ratingSum: 0,
    reviewCount: 0,
    averageRating: 0,
    slots,
    createdAt: new Date().toISOString(),
  };

  state.offers.unshift(offer);
  addNotification(
    mentorId,
    `Published new skill offer "${offer.title}" (${offer.creditCost} credits, ${offer.slots.length} slot(s)).`,
    'success'
  );
  saveState();

  return { ok: true, offer };
}

/**
 * Adds a new future time slot to an existing offer owned by the mentor.
 * @param {Object} params
 * @param {string} params.mentorId
 * @param {string} params.offerId
 * @param {string} params.startTime
 * @returns {{ ok: boolean, slot?: Object, error?: string }}
 */
export function addSlotToOffer({ mentorId, offerId, startTime }) {
  const state = getState();
  const offer = state.offers.find((o) => o.id === offerId);
  if (!offer) return { ok: false, error: 'Offer not found.' };
  if (offer.mentorId !== mentorId) {
    return { ok: false, error: 'You can only add slots to your own offers.' };
  }

  const startDate = new Date(startTime);
  if (Number.isNaN(startDate.getTime()) || startDate.getTime() <= Date.now()) {
    return { ok: false, error: 'New slot must be a valid future date and time.' };
  }

  const startIso = startDate.toISOString();
  if (offer.slots.some((s) => s.startTime === startIso)) {
    return { ok: false, error: 'This exact slot already exists on the offer.' };
  }

  const slot = {
    id: generateSlotId(),
    startTime: startIso,
    endTime: new Date(startDate.getTime() + offer.duration * 60000).toISOString(),
    isBooked: false,
    bookedBy: null,
    bookingId: null,
  };

  offer.slots.push(slot);
  offer.slots.sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  saveState();

  return { ok: true, slot };
}

/**
 * Returns all offers owned by a mentor.
 * @param {string} mentorId
 * @returns {Array<Object>}
 */
export function getMentorOffers(mentorId) {
  const state = getState();
  return state.offers.filter((o) => o.mentorId === mentorId);
}

/**
 * Returns all bookings made on offers owned by the current mentor,
 * sorted by session start time ascending.
 * @param {string} mentorId
 * @returns {Array<Object>}
 */
export function getMentorBookings(mentorId) {
  const state = getState();
  const ownedOfferIds = new Set(
    state.offers.filter((o) => o.mentorId === mentorId).map((o) => o.id)
  );
  return state.bookings
    .filter((b) => ownedOfferIds.has(b.offerId) || b.mentorId === mentorId)
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
}

/**
 * Checks if a mentor can mark a booking as Completed right now.
 * @param {Object} booking
 * @param {string} mentorId
 * @returns {{ allowed: boolean, reason?: string }}
 */
export function canCompleteBooking(booking, mentorId) {
  if (!booking) return { allowed: false, reason: 'Booking not found.' };
  if (booking.mentorId !== mentorId) {
    return { allowed: false, reason: 'Only the offer owner can complete this session.' };
  }
  if (booking.status === BOOKING_STATUS.COMPLETED) {
    return { allowed: false, reason: 'Session is already marked Completed.' };
  }
  if (booking.status === BOOKING_STATUS.CANCELLED) {
    return { allowed: false, reason: 'Cancelled sessions cannot be completed.' };
  }
  if (booking.status !== BOOKING_STATUS.BOOKED) {
    return { allowed: false, reason: 'Only Booked sessions can be completed.' };
  }
  if (Date.now() < new Date(booking.startTime).getTime()) {
    return {
      allowed: false,
      reason: 'Session cannot be completed before its scheduled start time.',
    };
  }
  return { allowed: true };
}

/**
 * Marks a booking Completed and awards the session credits to the mentor's ledger.
 * @param {Object} params
 * @param {string} params.bookingId
 * @param {string} params.mentorId
 * @returns {{ ok: boolean, booking?: Object, error?: string }}
 */
export function completeSession({ bookingId, mentorId }) {
  const state = getState();
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking) {
    return { ok: false, error: 'Booking not found.' };
  }

  const offer = state.offers.find((o) => o.id === booking.offerId);
  if (!offer || offer.mentorId !== mentorId) {
    return { ok: false, error: 'You are not the owner of this skill offer.' };
  }

  const check = canCompleteBooking(booking, mentorId);
  if (!check.allowed) {
    return { ok: false, error: check.reason };
  }

  const txResult = recordLedgerTransaction({
    memberId: mentorId,
    type: TRANSACTION_TYPES.EARNING,
    amount: booking.creditCost,
    bookingId: booking.id,
    description: `Earned credits for teaching "${booking.skillTitle}" to ${booking.learnerName} (${booking.id})`,
  });

  if (!txResult.ok) {
    return { ok: false, error: txResult.error };
  }

  booking.status = BOOKING_STATUS.COMPLETED;
  booking.completedAt = new Date().toISOString();

  addNotification(
    mentorId,
    `Completed "${booking.skillTitle}" (${booking.id})! +${booking.creditCost} credit(s) added to your wallet.`,
    'success'
  );
  addNotification(
    booking.learnerId,
    `Your "${booking.skillTitle}" session (${booking.id}) is Completed. You can now rate ${booking.mentorName}!`,
    'info'
  );
  saveState();

  return { ok: true, booking };
}

/**
 * Computes the Mentor Leaderboard ranked by completed teaching sessions,
 * then total teaching credits earned, then average rating.
 * @returns {Array<Object>}
 */
export function getMentorLeaderboard() {
  const state = getState();

  return state.members
    .map((member) => {
      const completedTaught = state.bookings.filter(
        (b) => b.mentorId === member.id && b.status === BOOKING_STATUS.COMPLETED
      );
      const creditsEarned = completedTaught.reduce((sum, b) => sum + b.creditCost, 0);

      const memberOffers = state.offers.filter((o) => o.mentorId === member.id);
      const totalReviews = memberOffers.reduce((sum, o) => sum + (o.reviewCount || 0), 0);
      const totalRatingSum = memberOffers.reduce((sum, o) => sum + (o.ratingSum || 0), 0);
      const avgRating = totalReviews > 0 ? Number((totalRatingSum / totalReviews).toFixed(2)) : 0;

      return {
        memberId: member.id,
        name: member.name,
        avatar: member.avatar,
        role: member.role,
        completedCount: completedTaught.length,
        creditsEarned,
        offersCount: memberOffers.length,
        avgRating,
        totalReviews,
      };
    })
    .sort(
      (a, b) =>
        b.completedCount - a.completedCount ||
        b.creditsEarned - a.creditsEarned ||
        b.avgRating - a.avgRating
    );
}
