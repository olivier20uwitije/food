const config = require('../config/env');

const DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: config.timeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const TIME_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: config.timeZone,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function todayKigali() {
  return DATE_FORMATTER.format(new Date());
}

function currentTimeKigali() {
  return TIME_FORMATTER.format(new Date());
}

function addDays(dateString, days) {
  const date = new Date(`${dateString}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function diffDaysInclusive(start, end) {
  const startDate = new Date(`${start}T12:00:00Z`);
  const endDate = new Date(`${end}T12:00:00Z`);
  return Math.max(0, Math.floor((endDate - startDate) / 86400000) + 1);
}

function currentMealWindow() {
  const [hour, minute] = currentTimeKigali().split(':').map(Number);
  const minutes = hour * 60 + minute;
  if (minutes >= 10 * 60 && minutes < 16 * 60) return 'lunch';
  if (minutes >= 17 * 60 && minutes < 22 * 60) return 'dinner';
  return null;
}

function toMysqlDateTime(date = new Date()) {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

function formatDateHuman(dateString) {
  if (!dateString) return '';
  return new Date(`${dateString}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

module.exports = {
  todayKigali,
  currentTimeKigali,
  addDays,
  diffDaysInclusive,
  currentMealWindow,
  toMysqlDateTime,
  formatDateHuman,
  timeZone: config.timeZone,
};
