export function mediaUrl(value) {
  if (!value) return '';
  return value.startsWith('http') ? value : 'http://localhost:4000' + value;
}
