/**
 * Locale-friendly time-of-day labels for dashboard greetings.
 * Morning 5:00 to 11:59, afternoon 12:00 to 16:59, evening otherwise.
 */
export type TimeOfDaySegment = 'morning' | 'afternoon' | 'evening';

export function getTimeOfDaySegment(date = new Date()): TimeOfDaySegment {
  const h = date.getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  return 'evening';
}

export function greetingWithName(firstName: string, date = new Date()): string {
  const segment = getTimeOfDaySegment(date);
  const name = firstName.trim() || 'there';
  if (segment === 'morning') return `Good morning, ${name}`;
  if (segment === 'afternoon') return `Good afternoon, ${name}`;
  return `Good evening, ${name}`;
}
