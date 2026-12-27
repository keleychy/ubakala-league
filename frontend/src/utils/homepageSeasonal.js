import {
  getLagosDateKey,
  getMatchDateKey,
  getMatchStatusCode,
  isFinalMatch
} from './competition';

export function getHomepageSeasonalMessage(now = new Date()) {
  const dateKey = getLagosDateKey(now);

  if (dateKey >= '2026-12-20' && dateKey <= '2026-12-31') {
    return {
      label: 'Christmas greetings',
      message: 'Merry Christmas to the Ubakala Unity Cup community. Thank you for making this competition a home for local football.'
    };
  }

  if (dateKey >= '2027-01-01' && dateKey <= '2027-01-15') {
    return {
      label: 'New Year message',
      message: 'Happy New Year, Ubakala Unity Cup community. Here is to a year of football, unity and shared memories.'
    };
  }

  return null;
}

export function getScheduledFinalMatches(matches, today = getLagosDateKey()) {
  return (matches || [])
    .filter(match => {
      const dateKey = getMatchDateKey(match);
      return isFinalMatch(match) &&
        getMatchStatusCode(match) === 'SCHEDULED' &&
        dateKey &&
        dateKey >= today;
    })
    .sort((first, second) => {
      const dateOrder = getMatchDateKey(first).localeCompare(getMatchDateKey(second));
      if (dateOrder !== 0) return dateOrder;
      return String(first.kickoff_time || '').localeCompare(
        String(second.kickoff_time || '')
      );
    });
}
