const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export const formatPrice = (value: number) => money.format(value);
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
