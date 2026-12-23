// SPDX-License-Identifier: MIT

const DAY = 86_400_000;
const LIMIT = 100_000_000_000; // $1 billion, in cents

function cents(value, label) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(value)) {
    throw new Error(`Enter ${label} in dollars, such as 1200 or 1200.50. Use up to two decimal places and no signs or commas.`);
  }
  const [whole, fraction = ''] = value.split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (amount > LIMIT) {
    throw new Error(`Keep ${label} at or below $1,000,000,000.`);
  }
  return amount;
}

function iso(time) {
  return new Date(time).toISOString().slice(0, 10);
}

function date(value, label) {
  if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(value)) {
    throw new Error(`Enter ${label} as YYYY-MM-DD with a year from 2000 through 2099.`);
  }
  const time = Date.parse(value + 'T00:00:00Z');
  // Some engines normalize February 30 into March instead of rejecting it.
  if (!Number.isFinite(time) || iso(time) !== value) {
    throw new Error(`Check ${label}. ${value} is not a real date.`);
  }
  return time;
}

/**
 * Plan an inclusive date range. Inputs are plain dollar strings and ISO dates.
 * All monetary outputs are integer cents. An explicit pause takes priority
 * over a weekend. Remaining and over are separate, nonnegative balances.
 */
export function plan(input) {
  if (!input || typeof input !== 'object') {
    throw new Error('Enter the budget, amount spent, and planning dates.');
  }
  const {budget, spent, start, end, cap = '', weekdays = false, paused = ''} = input;
  const total = cents(budget, 'the budget');
  if (!total) throw new Error('Enter a budget greater than zero.');
  const used = cents(spent, 'the amount spent');
  const dailyLimit = cap === '' ? LIMIT : cents(cap, 'the daily limit');
  if (!dailyLimit) throw new Error('Enter a daily limit greater than zero or leave it blank.');
  const first = date(start, 'the start date');
  const last = date(end, 'the end date');
  if (last < first) throw new Error('Choose an end date on or after the start date.');
  if (last - first >= 366 * DAY) {
    throw new Error('Choose a period of 366 days or fewer, including both dates.');
  }
  if (typeof weekdays !== 'boolean') throw new Error('Set weekdays to true or false.');
  if (typeof paused !== 'string') {
    throw new Error('Separate paused dates with commas, spaces, or new lines.');
  }
  const pauses = new Set(paused.split(/[,\s]+/).filter(Boolean));
  for (const value of pauses) {
    const time = date(value, 'each paused date');
    if (time < first || time > last) {
      throw new Error(`Paused date ${value} falls outside the planning period. Remove it or adjust the dates.`);
    }
  }

  const days = [];
  let active = 0;
  for (let time = first; time <= last; time += DAY) {
    const key = iso(time);
    const weekday = new Date(time).getUTCDay();
    let reason = 'Active';
    if (pauses.has(key)) reason = 'Paused';
    else if (weekdays && (weekday === 0 || weekday === 6)) reason = 'Weekend';
    else active++;
    days.push({date: key, reason, amount: 0});
  }

  const remaining = Math.max(0, total - used);
  const over = Math.max(0, used - total);
  const allocated = Math.min(remaining, active * dailyLimit);
  const gap = remaining - allocated;
  if (active) {
    const share = Math.floor(allocated / active);
    const extra = allocated % active;
    let index = 0;
    for (const day of days) {
      if (day.reason === 'Active') {
        day.amount = share + (index < extra ? 1 : 0);
        index++;
      }
    }
  }
  return {remaining, allocated, gap, over, active, days};
}
