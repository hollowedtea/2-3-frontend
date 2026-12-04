export function mediaUrl(value) {
  if (!value) return '';
  return value.startsWith('http') ? value : value;
}
