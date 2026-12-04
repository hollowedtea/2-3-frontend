// Time-of-day pick for the hero page description.

export const HOME_DESCRIPTIONS = {
  morning: [
    'Rise and shine - the sound is waiting.',
    'Start the day loud with a track you love.',
    'A fresh morning beat is one play away.',
    'Good morning, hit play and make today matter.',
    'Coffee in hand, music on the speaker.',
  ],
  afternoon: [
    'The afternoon needs a soundtrack of its own.',
    'Steady days sound better with a good groove.',
    'Midday reset: press play on something new.',
    'Afternoon energy, welcome to the good part of the day.',
  ],
  evening: [
    'Evening plans start with the perfect track.',
    'Close the day with a song that hits different.',
    'Sunset hours are soundtrack hours.',
    'Wind the day down with a playlist you trust.',
    'Nightfall is easier when the speakers are loud.',
  ],
  night: [
    'Night drive, good night, tracks you love.',
    'After hours music finds its way to you.',
    'The dark hours deserve a strong bass line.',
    'Late night listening is a sacred ritual.',
    'Moonlight sessions — pick the track, press play.',
  ],
};

// Map the local hour onto a time-of-day bucket.
export function getDayPeriod(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

// Pick a random message for the given (or current) time period.
export function pickHomeDescription(date = new Date()) {
  const messages = HOME_DESCRIPTIONS[getDayPeriod(date)];
  return messages[Math.floor(Math.random() * messages.length)];
}
