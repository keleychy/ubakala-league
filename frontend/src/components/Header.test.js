import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import Header from './Header';

jest.mock('firebase/auth', () => ({
  onAuthStateChanged: jest.fn()
}));

jest.mock('../api/firebaseClient', () => ({
  getFirebaseAuth: jest.fn(() => ({}))
}));

jest.mock('../api/firebaseAuth', () => ({
  signOutAdmin: jest.fn()
}));

test('signed-in users have a dashboard shortcut in desktop and mobile navigation', async () => {
  onAuthStateChanged.mockImplementation((auth, callback) => {
    callback({ email: 'admin@example.com' });
    return jest.fn();
  });

  const { container } = render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );

  const dashboardLinks = await screen.findAllByRole('link', { name: 'Dashboard' });
  expect(dashboardLinks).toHaveLength(2);
  dashboardLinks.forEach(link => expect(link).toHaveAttribute('href', '/admin-dashboard'));
  expect(container.querySelector('.header-container')).toHaveClass('header-container--signed-in');
  expect(container.querySelector('.nav-desktop .nav-primary-links')).toContainElement(
    screen.getAllByRole('link', { name: 'Standings' })[0]
  );
  expect(container.querySelector('.header-top-row .nav-account-links')).toContainElement(
    screen.getAllByRole('button', { name: 'Logout' })[0]
  );
  expect(container.querySelector('.header-top-row')).toContainElement(
    container.querySelector('.nav-account-links')
  );
  expect(container.querySelector('.header-container--signed-in > .nav-desktop')).toBeInTheDocument();
});

test('marks the current page in both desktop and mobile navigation', () => {
  onAuthStateChanged.mockImplementation((auth, callback) => {
    callback(null);
    return jest.fn();
  });

  render(
    <MemoryRouter initialEntries={['/standings']}>
      <Header />
    </MemoryRouter>
  );

  const activeLinks = screen.getAllByRole('link', { name: 'Standings' });
  expect(activeLinks).toHaveLength(2);
  activeLinks.forEach(link => expect(link).toHaveAttribute('aria-current', 'page'));
});

test('places the public Admin Login shortcut in the header top row', () => {
  onAuthStateChanged.mockImplementation((auth, callback) => {
    callback(null);
    return jest.fn();
  });

  const { container } = render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );

  const adminLinks = screen.getAllByRole('link', { name: 'Admin Login' });
  expect(adminLinks).toHaveLength(2);
  expect(container.querySelector('.header-top-row')).toContainElement(adminLinks[0]);
  expect(container.querySelector('.nav-desktop')).not.toContainElement(adminLinks[0]);
  expect(container.querySelector('.nav-desktop .nav-primary-links')).toContainElement(
    screen.getAllByRole('link', { name: 'Standings' })[0]
  );
});

test('provides a Support link in desktop and mobile main navigation', () => {
  onAuthStateChanged.mockImplementation((auth, callback) => {
    callback(null);
    return jest.fn();
  });

  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );

  const supportLinks = screen.getAllByRole('link', { name: 'Support' });
  expect(supportLinks).toHaveLength(2);
  supportLinks.forEach(link => expect(link).toHaveAttribute('href', '/support'));
});

test('provides an Our Sponsors link in desktop and mobile navigation', () => {
  onAuthStateChanged.mockImplementation((auth, callback) => {
    callback(null);
    return jest.fn();
  });

  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );

  const sponsorLinks = screen.getAllByRole('link', { name: 'Sponsors' });
  expect(sponsorLinks).toHaveLength(2);
  sponsorLinks.forEach(link => expect(link).toHaveAttribute('href', '/sponsors'));
});

test('provides a Fixtures link in desktop and mobile navigation', () => {
  onAuthStateChanged.mockImplementation((auth, callback) => {
    callback(null);
    return jest.fn();
  });

  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );

  const fixturesLinks = screen.getAllByRole('link', { name: 'Fixtures' });
  expect(fixturesLinks).toHaveLength(2);
  fixturesLinks.forEach(link => expect(link).toHaveAttribute('href', '/fixtures'));
});

test('shows the Santa hat overlay only during the festive Lagos date window', () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-27T12:00:00+01:00'));
  onAuthStateChanged.mockImplementation((auth, callback) => {
    callback(null);
    return jest.fn();
  });

  const { container, unmount } = render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );

  expect(container.querySelector('.header-brand-mark'))
    .toHaveClass('header-brand-mark--festive');
  expect(container.querySelector('.header-santa-hat'))
    .toHaveAttribute('src', '/images/seasonal/Photorealistic%20Santa%20Hat%20PNG.png');

  unmount();
  jest.setSystemTime(new Date('2027-01-16T12:00:00+01:00'));
  const expired = render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );
  expect(expired.container.querySelector('.header-brand-mark'))
    .not.toHaveClass('header-brand-mark--festive');
  expect(expired.container.querySelector('.header-santa-hat')).not.toBeInTheDocument();

  expired.unmount();
  jest.useRealTimers();
});

test('shows the Predictions announcement in both menus and removes it after a week', () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-12T13:18:19.960+01:00'));
  onAuthStateChanged.mockImplementation((auth, callback) => {
    callback(null);
    return jest.fn();
  });

  const { container, unmount } = render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );
  expect(container.querySelectorAll('.new-feature-badge')).toHaveLength(2);

  act(() => {
    jest.advanceTimersByTime(7 * 24 * 60 * 60 * 1000);
  });
  expect(container.querySelectorAll('.new-feature-badge')).toHaveLength(0);

  unmount();
  jest.useRealTimers();
});
