const acronyms: Record<string, string> = { sms: 'SMS', iot: 'IoT', aqi: 'AQI' };

/** WASTE_INCINERATION becomes Waste incineration. */
export function humanize(value: string): string {
  const words = value.toLowerCase().split('_').map((word) => acronyms[word] ?? word).join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const dateTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const formatDateTime = (value: string) => dateTime.format(new Date(value));

const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const windFrom = (degrees: number) => compass[Math.round(degrees / 45) % 8];

export const count = (value: number, noun: string) => `${value} ${noun}${value === 1 ? '' : 's'}`;
