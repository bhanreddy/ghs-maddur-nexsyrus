import titles from '../Locale/notifications.json';

const regionalTitles: Record<string, string> = titles;

// Preserve the server's dynamic body, including student names, dates and amounts.
export function translateNotification(type: string, title: string, body: string) {
  return { title: Object.prototype.hasOwnProperty.call(regionalTitles, type) ? regionalTitles[type] : title, body };
}
