import {
  getLagosDateKey,
  getMatchDateKey,
  getMatchStatusCode,
  isFinalMatch
} from './competition';

export function getHomepageFestiveState(now = new Date()) {
  const dateKey = getLagosDateKey(now);

  if (dateKey >= '2026-12-27' && dateKey <= '2026-12-31') {
    return 'christmas';
  }

  if (dateKey >= '2027-01-01' && dateKey <= '2027-01-15') {
    return 'new-year';
  }

  return null;
}

export function getHomepageSeasonalMessage(now = new Date()) {
  const festiveState = getHomepageFestiveState(now);

  if (festiveState === 'christmas') {
    return {
      type: 'christmas',
      label: 'Christmas greetings',
      heading: 'Merry Christmas, Ubakala',
      message: 'Wishing every player, supporter and family a peaceful and joyful Christmas.'
    };
  }

  if (festiveState === 'new-year') {
    return {
      type: 'new-year',
      label: 'New Year message',
      heading: 'Welcome to a New Year',
      message: 'Happy New Year to the Ubakala Unity Cup community. Here is to unity, football and shared progress.'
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
