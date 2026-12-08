import { DEFAULT_TIMEZONE } from './time.js';

export function getUserTimezone(state) {
  return state.auth?.data?.timezone || DEFAULT_TIMEZONE;
}
