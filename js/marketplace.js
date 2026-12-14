/**
 * marketplace.js
 * Skill marketplace query, filtering, sorting, slot availability, and recommendations.
 */

import { getState } from './storage.js';

/**
 * Returns future unbooked slots for an offer, sorted chronologically.
 * @param {Object} offer
 * @returns {Array<Object>}
 */
export function getAvailableSlots(offer) {
  if (!offer || !Array.isArray(offer.slots)) return [];
  const now = Date.now();
  return offer.slots
    .filter((slot) => !slot.isBooked && new Date(slot.startTime).getTime() > now)
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
}

/**
 * Finds an offer by ID.
 * @param {string} offerId
 * @returns {Object|null}
 */
export function getOfferById(offerId) {
  const state = getState();
  return state.offers.find((o) => o.id === offerId) || null;
}

/**
 * Filters and sorts marketplace offers.
 * @param {Object} filters
 * @param {string} [filters.search='']
 * @param {string} [filters.category='all']
 * @param {string} [filters.level='all']
 * @param {string} [filters.sortBy='featured']
 * @returns {Array<Object>}
 */
export function getFilteredOffers({
  search = '',
  category = 'all',
  level = 'all',
  sortBy = 'featured',
} = {}) {
  const state = getState();
  const query = String(search).trim().toLowerCase();

  const filtered = state.offers.filter((offer) => {
    const matchesSearch =
      !query ||
      offer.title.toLowerCase().includes(query) ||
      offer.mentorName.toLowerCase().includes(query);

    const matchesCategory = category === 'all' || offer.category === category;
    const matchesLevel = level === 'all' || offer.level === level;

    return matchesSearch && matchesCategory && matchesLevel;
  });

  const sorted = [...filtered];
  switch (sortBy) {
    case 'cost-asc':
      sorted.sort((a, b) => a.creditCost - b.creditCost || b.averageRating - a.averageRating);
      break;
    case 'cost-desc':
      sorted.sort((a, b) => b.creditCost - a.creditCost || b.averageRating - a.averageRating);
      break;
    case 'rating-desc':
      sorted.sort((a, b) => b.averageRating - a.averageRating || b.reviewCount - a.reviewCount);
      break;
    case 'rating-asc':
      sorted.sort((a, b) => a.averageRating - b.averageRating || a.reviewCount - b.reviewCount);
      break;
    default:
      // Featured: available offers first, then highest rating
      sorted.sort((a, b) => {
        const aAvail = getAvailableSlots(a).length > 0 ? 1 : 0;
        const bAvail = getAvailableSlots(b).length > 0 ? 1 : 0;
        if (bAvail !== aAvail) return bAvail - aAvail;
        return b.averageRating - a.averageRating;
      });
      break;
  }

  return sorted;
}

/**
 * Recommends skills based on categories of the member's previously booked sessions.
 * Falls back to top-rated available offers from other mentors.
 * @param {string} memberId
 * @param {number} [limit=3]
 * @returns {Array<Object>}
 */
export function getRecommendedOffers(memberId, limit = 3) {
  const state = getState();
  const memberBookings = state.bookings.filter((b) => b.learnerId === memberId);

  const preferredCategories = new Set();
  const bookedOfferIds = new Set();

  for (const booking of memberBookings) {
    bookedOfferIds.add(booking.offerId);
    const offer = state.offers.find((o) => o.id === booking.offerId);
    if (offer) preferredCategories.add(offer.category);
  }

  const candidates = state.offers.filter(
    (offer) =>
      offer.mentorId !== memberId &&
      getAvailableSlots(offer).length > 0
  );

  candidates.sort((a, b) => {
    const aPreferred = preferredCategories.has(a.category) && !bookedOfferIds.has(a.id) ? 1 : 0;
    const bPreferred = preferredCategories.has(b.category) && !bookedOfferIds.has(b.id) ? 1 : 0;
    if (bPreferred !== aPreferred) return bPreferred - aPreferred;
    return b.averageRating - a.averageRating;
  });

  return candidates.slice(0, limit);
}
