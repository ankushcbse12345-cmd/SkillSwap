/**
 * wallet.js
 * Ledger-driven credit wallet module.
 * Enforces the rule: Current Balance = Initial Credits + Sum(Ledger Transactions).
 */

import { INITIAL_CREDITS } from './data.js';
import { getState, saveState } from './storage.js';
import { downloadCsv, formatDateTime, formatSequentialId } from './utils.js';

export const TRANSACTION_TYPES = {
  BOOKING: 'Booking',
  REFUND: 'Refund',
  EARNING: 'Earning',
};

/**
 * Returns all ledger transactions for a given member, sorted newest first.
 * @param {string} memberId
 * @returns {Array<Object>}
 */
export function getMemberTransactions(memberId) {
  const state = getState();
  return state.transactions
    .filter((tx) => tx.memberId === memberId)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

/**
 * Computes a member's current wallet balance strictly from initial credits + ledger sum.
 * @param {string} memberId
 * @returns {number}
 */
export function getMemberBalance(memberId) {
  const state = getState();
  const member = state.members.find((m) => m.id === memberId);
  const initial = member ? member.initialCredits : INITIAL_CREDITS;
  const ledgerSum = state.transactions
    .filter((tx) => tx.memberId === memberId)
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
  return initial + ledgerSum;
}

/**
 * Returns complete wallet summary metrics derived from the ledger.
 * @param {string} memberId
 */
export function getWalletSummary(memberId) {
  const state = getState();
  const member = state.members.find((m) => m.id === memberId);
  const initialCredits = member ? member.initialCredits : INITIAL_CREDITS;
  const transactions = getMemberTransactions(memberId);

  let totalEarned = 0;
  let totalSpent = 0;
  let totalRefunds = 0;
  let ledgerSum = 0;

  for (const tx of transactions) {
    const amt = Number(tx.amount || 0);
    ledgerSum += amt;
    if (tx.type === TRANSACTION_TYPES.EARNING) {
      totalEarned += amt;
    } else if (tx.type === TRANSACTION_TYPES.BOOKING) {
      totalSpent += Math.abs(amt);
    } else if (tx.type === TRANSACTION_TYPES.REFUND) {
      totalRefunds += amt;
    }
  }

  return {
    initialCredits,
    balance: initialCredits + ledgerSum,
    totalEarned,
    totalSpent,
    totalRefunds,
    transactions,
  };
}

/**
 * Appends an immutable transaction entry to the ledger.
 * Validates transaction type and ensures balance never drops below zero.
 * @param {Object} params
 * @param {string} params.memberId
 * @param {'Booking'|'Refund'|'Earning'} params.type
 * @param {number} params.amount Signed integer (negative for Booking, non-negative for Refund/Earning)
 * @param {string} params.bookingId
 * @param {string} params.description
 * @returns {{ ok: boolean, transaction?: Object, error?: string }}
 */
export function recordLedgerTransaction({
  memberId,
  type,
  amount,
  bookingId,
  description,
}) {
  const state = getState();
  const member = state.members.find((m) => m.id === memberId);
  if (!member) {
    return { ok: false, error: 'Member not found.' };
  }

  if (!Object.values(TRANSACTION_TYPES).includes(type)) {
    return { ok: false, error: 'Invalid transaction type.' };
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount)) {
    return { ok: false, error: 'Invalid transaction amount.' };
  }

  const currentBalance = getMemberBalance(memberId);
  if (currentBalance + numericAmount < 0) {
    return { ok: false, error: 'Insufficient credits: balance cannot be negative.' };
  }

  const transaction = {
    id: formatSequentialId('TXN', state.counters.transaction++),
    memberId,
    type,
    amount: numericAmount,
    timestamp: new Date().toISOString(),
    bookingId,
    description,
  };

  state.transactions.push(transaction);
  saveState();

  return { ok: true, transaction };
}

/**
 * Exports the member's wallet ledger as a CSV file.
 * @param {string} memberId
 * @param {string} memberName
 */
export function exportWalletCsv(memberId, memberName) {
  const transactions = getMemberTransactions(memberId);
  const headers = [
    'Transaction ID',
    'Member ID',
    'Type',
    'Amount (Credits)',
    'Date & Time',
    'Related Booking ID',
    'Description',
  ];

  const rows = transactions.map((tx) => [
    tx.id,
    tx.memberId,
    tx.type,
    tx.amount > 0 ? `+${tx.amount}` : String(tx.amount),
    formatDateTime(tx.timestamp),
    tx.bookingId || '-',
    tx.description,
  ]);

  const safeName = String(memberName || memberId)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  downloadCsv(`skillswap-wallet-${safeName}-${memberId}.csv`, headers, rows);
}
