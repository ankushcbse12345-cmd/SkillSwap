/**
 * data.js
 * Defines domain constants and generates initial seed data for SkillSwap.
 */

import { createAvatarDataUri } from './utils.js';

export const INITIAL_CREDITS = 10;
export const MAX_ACTIVE_BOOKINGS = 3;
export const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

export const CATEGORIES = [
  'Technology',
  'Design',
  'Music',
  'Languages',
  'Academics',
  'Communication',
];

export const SKILL_LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
export const DURATIONS = [30, 60];

export const PROJECT_META = {
  name: 'SkillSwap',
  rollNumber: '2601070045',
  tagline: 'Teach What You Know. Learn What You Love.',
  description:
    'A peer-to-peer student skill exchange powered by time credits. Every member starts with 10 credits—spend credits to book 1-on-1 learning sessions and earn credits back by mentoring peers.',
};

/**
 * Generates an ISO timestamp offset from now by days and set to a specific hour/minute.
 * Ensures all seeded slots fall cleanly within the next 1 to 7 days.
 * @param {number} daysAhead
 * @param {number} hour
 * @param {number} minute
 * @returns {string}
 */
function futureDateAt(daysAhead, hour, minute = 0) {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  date.setHours(hour, minute, 0, 0);
  // Safety guard: if somehow in the past (e.g. daysAhead=0 and hour passed), push to tomorrow
  if (date.getTime() <= Date.now() + 15 * 60 * 1000) {
    date.setDate(date.getDate() + 1);
  }
  return date.toISOString();
}

/**
 * Builds a slot object for an offer.
 * @param {string} id
 * @param {number} daysAhead
 * @param {number} hour
 * @param {number} minute
 * @param {number} durationMinutes
 */
function makeSlot(id, daysAhead, hour, minute, durationMinutes) {
  const startIso = futureDateAt(daysAhead, hour, minute);
  const endIso = new Date(new Date(startIso).getTime() + durationMinutes * 60000).toISOString();
  return {
    id,
    startTime: startIso,
    endTime: endIso,
    isBooked: false,
    bookedBy: null,
    bookingId: null,
  };
}

/**
 * Creates a fresh copy of the initial demo state.
 * @returns {Object}
 */
export function createInitialState() {
  const members = [
    {
      id: 'M001',
      name: 'Ankush',
      role: 'Full-Stack & Media Mentor',
      bio: 'Passionate about semantic web design, CSS architecture, and clean video storytelling.',
      avatar: createAvatarDataUri('Ankush', '#4f46e5'),
      initialCredits: INITIAL_CREDITS,
    },
    {
      id: 'M002',
      name: 'Rahul',
      role: 'JS, Math & Speaking Coach',
      bio: 'Computer science undergrad helping peers master JavaScript fundamentals, calculus, and stage confidence.',
      avatar: createAvatarDataUri('Rahul', '#0ea5e9'),
      initialCredits: INITIAL_CREDITS,
    },
    {
      id: 'M003',
      name: 'Priya',
      role: 'Python, Design & English Tutor',
      bio: 'Data science enthusiast and visual designer who loves breaking down complex topics simply.',
      avatar: createAvatarDataUri('Priya', '#8b5cf6'),
      initialCredits: INITIAL_CREDITS,
    },
    {
      id: 'M004',
      name: 'Aditi',
      role: 'Product & UI/UX Designer',
      bio: 'Design systems nerd teaching wireframing, user flows, and component libraries in Figma.',
      avatar: createAvatarDataUri('Aditi', '#ec4899'),
      initialCredits: INITIAL_CREDITS,
    },
    {
      id: 'M005',
      name: 'Arjun',
      role: 'Physics & Acoustic Guitar',
      bio: 'Engineering senior by day, acoustic guitarist by evening. Happy to help with mechanics or chords.',
      avatar: createAvatarDataUri('Arjun', '#10b981'),
      initialCredits: INITIAL_CREDITS,
    },
  ];

  const memberMap = Object.fromEntries(members.map((m) => [m.id, m]));

  const offers = [
    {
      id: 'OFFER-001',
      title: 'HTML & CSS',
      description:
        'Master semantic HTML5, Flexbox, CSS Grid, and responsive layouts by building a clean landing page together.',
      category: 'Technology',
      level: 'Beginner',
      duration: 60,
      creditCost: 2,
      mentorId: 'M001',
      mentorName: memberMap.M001.name,
      mentorAvatar: memberMap.M001.avatar,
      ratingSum: 24,
      reviewCount: 5,
      averageRating: 4.8,
      slots: [
        makeSlot('SLOT-001-A', 1, 10, 0, 60),
        makeSlot('SLOT-001-B', 2, 16, 0, 60),
        makeSlot('SLOT-001-C', 4, 18, 0, 60),
      ],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'OFFER-002',
      title: 'JavaScript Basics',
      description:
        'Understand variables, functions, array methods, DOM manipulation, and async fetch with hands-on exercises.',
      category: 'Technology',
      level: 'Beginner',
      duration: 60,
      creditCost: 3,
      mentorId: 'M002',
      mentorName: memberMap.M002.name,
      mentorAvatar: memberMap.M002.avatar,
      ratingSum: 19,
      reviewCount: 4,
      averageRating: 4.75,
      slots: [
        makeSlot('SLOT-002-A', 1, 14, 0, 60),
        makeSlot('SLOT-002-B', 3, 11, 0, 60),
        makeSlot('SLOT-002-C', 5, 17, 0, 60),
      ],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'OFFER-003',
      title: 'Python Programming',
      description:
        'Write clean Pythonic code covering data structures, list comprehensions, file I/O, and problem-solving patterns.',
      category: 'Technology',
      level: 'Intermediate',
      duration: 60,
      creditCost: 4,
      mentorId: 'M003',
      mentorName: memberMap.M003.name,
      mentorAvatar: memberMap.M003.avatar,
      ratingSum: 29,
      reviewCount: 6,
      averageRating: 4.83,
      slots: [
        makeSlot('SLOT-003-A', 1, 17, 0, 60),
        makeSlot('SLOT-003-B', 3, 15, 0, 60),
        makeSlot('SLOT-003-C', 6, 11, 0, 60),
      ],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'OFFER-004',
      title: 'UI/UX Design',
      description:
        'Learn user research synthesis, information architecture, visual hierarchy, and usability heuristics for web apps.',
      category: 'Design',
      level: 'Intermediate',
      duration: 60,
      creditCost: 4,
      mentorId: 'M004',
      mentorName: memberMap.M004.name,
      mentorAvatar: memberMap.M004.avatar,
      ratingSum: 25,
      reviewCount: 5,
      averageRating: 5.0,
      slots: [
        makeSlot('SLOT-004-A', 2, 11, 0, 60),
        makeSlot('SLOT-004-B', 4, 15, 0, 60),
        makeSlot('SLOT-004-C', 6, 16, 0, 60),
      ],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'OFFER-005',
      title: 'Figma',
      description:
        'Get up to speed with Figma frames, Auto Layout, reusable components, variants, and interactive prototyping.',
      category: 'Design',
      level: 'Beginner',
      duration: 30,
      creditCost: 2,
      mentorId: 'M004',
      mentorName: memberMap.M004.name,
      mentorAvatar: memberMap.M004.avatar,
      ratingSum: 14,
      reviewCount: 3,
      averageRating: 4.67,
      slots: [
        makeSlot('SLOT-005-A', 1, 12, 0, 30),
        makeSlot('SLOT-005-B', 3, 18, 30, 30),
        makeSlot('SLOT-005-C', 5, 14, 0, 30),
      ],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'OFFER-006',
      title: 'Guitar Lessons',
      description:
        'Learn essential open chords, strumming patterns, finger positioning, and play your first acoustic song.',
      category: 'Music',
      level: 'Beginner',
      duration: 30,
      creditCost: 2,
      mentorId: 'M005',
      mentorName: memberMap.M005.name,
      mentorAvatar: memberMap.M005.avatar,
      ratingSum: 18,
      reviewCount: 4,
      averageRating: 4.5,
      slots: [
        makeSlot('SLOT-006-A', 2, 19, 0, 30),
        makeSlot('SLOT-006-B', 4, 19, 30, 30),
      ],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'OFFER-007',
      title: 'Spoken English',
      description:
        'Practice conversational fluency, pronunciation, everyday idioms, and confident interview responses.',
      category: 'Languages',
      level: 'Beginner',
      duration: 30,
      creditCost: 1,
      mentorId: 'M003',
      mentorName: memberMap.M003.name,
      mentorAvatar: memberMap.M003.avatar,
      ratingSum: 13,
      reviewCount: 3,
      averageRating: 4.33,
      slots: [
        makeSlot('SLOT-007-A', 1, 19, 0, 30),
        makeSlot('SLOT-007-B', 3, 20, 0, 30),
        makeSlot('SLOT-007-C', 5, 10, 30, 30),
      ],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'OFFER-008',
      title: 'Mathematics',
      description:
        'Clear up linear algebra, derivatives, integrals, and probability intuition with step-by-step problem solving.',
      category: 'Academics',
      level: 'Intermediate',
      duration: 60,
      creditCost: 3,
      mentorId: 'M002',
      mentorName: memberMap.M002.name,
      mentorAvatar: memberMap.M002.avatar,
      ratingSum: 17,
      reviewCount: 4,
      averageRating: 4.25,
      slots: [
        makeSlot('SLOT-008-A', 2, 14, 0, 60),
        makeSlot('SLOT-008-B', 5, 11, 0, 60),
      ],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'OFFER-009',
      title: 'Physics',
      description:
        'Deep dive into classical mechanics, electromagnetism, and exam-level numerical problem strategies.',
      category: 'Academics',
      level: 'Advanced',
      duration: 60,
      creditCost: 5,
      mentorId: 'M005',
      mentorName: memberMap.M005.name,
      mentorAvatar: memberMap.M005.avatar,
      ratingSum: 15,
      reviewCount: 3,
      averageRating: 5.0,
      slots: [
        makeSlot('SLOT-009-A', 2, 17, 0, 60),
        makeSlot('SLOT-009-B', 6, 14, 0, 60),
      ],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'OFFER-010',
      title: 'Video Editing',
      description:
        'Learn pacing, B-roll storytelling, color correction, audio leveling, and crisp export settings.',
      category: 'Design',
      level: 'Intermediate',
      duration: 60,
      creditCost: 3,
      mentorId: 'M001',
      mentorName: memberMap.M001.name,
      mentorAvatar: memberMap.M001.avatar,
      ratingSum: 14,
      reviewCount: 3,
      averageRating: 4.67,
      slots: [
        makeSlot('SLOT-010-A', 3, 14, 0, 60),
        makeSlot('SLOT-010-B', 5, 16, 0, 60),
      ],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'OFFER-011',
      title: 'Graphic Design',
      description:
        'Create balanced posters, social media graphics, typography pairings, and brand color palettes.',
      category: 'Design',
      level: 'Beginner',
      duration: 30,
      creditCost: 2,
      mentorId: 'M003',
      mentorName: memberMap.M003.name,
      mentorAvatar: memberMap.M003.avatar,
      ratingSum: 9,
      reviewCount: 2,
      averageRating: 4.5,
      slots: [
        makeSlot('SLOT-011-A', 2, 10, 0, 30),
        makeSlot('SLOT-011-B', 4, 12, 30, 30),
      ],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'OFFER-012',
      title: 'Public Speaking',
      description:
        'Structure persuasive presentations, control pacing and body language, and handle Q&A with poise.',
      category: 'Communication',
      level: 'Advanced',
      duration: 30,
      creditCost: 4,
      mentorId: 'M002',
      mentorName: memberMap.M002.name,
      mentorAvatar: memberMap.M002.avatar,
      ratingSum: 20,
      reviewCount: 4,
      averageRating: 5.0,
      slots: [
        makeSlot('SLOT-012-A', 3, 16, 0, 30),
        makeSlot('SLOT-012-B', 6, 18, 0, 30),
      ],
      createdAt: new Date().toISOString(),
    },
  ];

  return {
    version: 1,
    currentMemberId: 'M001',
    members,
    offers,
    bookings: [],
    transactions: [],
    notifications: [
      {
        id: 'NOTIF-INIT-1',
        memberId: 'M001',
        message: 'Welcome to SkillSwap! You have 10 initial time credits ready to spend.',
        type: 'info',
        createdAt: new Date().toISOString(),
        read: false,
      },
    ],
    counters: {
      booking: 1,
      transaction: 1,
      notification: 2,
    },
    preferences: {
      darkMode: false,
    },
  };
}
