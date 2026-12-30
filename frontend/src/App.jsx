import React, { useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, useLocation, useSearchParams } from 'react-router-dom';
import Home from './pages/Home';
import Results from './pages/Results';
import Fixtures from './pages/Fixtures';
import MatchDetail from './pages/MatchDetail';
import Bracket from './pages/Bracket';
import Standings from './pages/Standings';
import News from './pages/News';
import NewsDetail from './pages/NewsDetail';
import History from './pages/History';
import RulesRegulations from './pages/RulesRegulations';
import Support from './pages/Support';
import Sponsors from './pages/Sponsors';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import TeamProfile from './pages/TeamProfile';
import TeamProfilesAdmin from './pages/TeamProfilesAdmin';
import TeamDisqualificationsAdmin from './pages/TeamDisqualificationsAdmin';
import NewsUploader from './pages/NewsUploader';
import ResultsEditor from './pages/ResultsEditor';
import RequireAuth from './components/RequireAuth';
import UploadTeams from './pages/UploadTeams';
import ManualTeamForm from './pages/ManualTeamForm';
import Header from './components/Header';
import Footer from './components/Footer';
import ErrorBoundary from './components/ErrorBoundary';
import ScrollToTop from './components/ScrollToTop';
import BackToTop from './components/BackToTop';
import GroupManager from './pages/GroupManager';
import Predictions from './pages/Predictions';
import AdminPredictions from './pages/AdminPredictions';
import NotFound from './pages/NotFound';
import {
  AnalyticsConsentNotice,
  AnalyticsConsentProvider,
  updateGoogleAnalyticsConsent,
  useAnalyticsConsent,
} from './components/AnalyticsConsent';

import { Analytics } from '@vercel/analytics/react';
import ReactGA from 'react-ga4';

const GA_MEASUREMENT_ID = 'G-7BQMQZEQHM';

function ListingOrMatchDetail({ listing }) {
  const [searchParams] = useSearchParams();
  const matchId = searchParams.get('matchId');
  if (matchId) return <MatchDetail matchId={matchId} />;
  return listing === 'fixtures' ? <Fixtures /> : <Results />;
}

function PageTransition({ children }) {
  const location = useLocation();
  return (
    <div className="app-page-transition" key={location.pathname}>
      {children}
    </div>
  );
}

function AnalyticsTracker() {
  const location = useLocation();
  const { consent } = useAnalyticsConsent();
  const initialized = useRef(false);
  const lastPageView = useRef('');

  useEffect(() => {
    if (consent !== 'accepted') {
      updateGoogleAnalyticsConsent(consent);
      lastPageView.current = '';
      return;
    }

    updateGoogleAnalyticsConsent(consent);
    if (!initialized.current) {
      ReactGA.initialize(GA_MEASUREMENT_ID, {
        gtagOptions: { send_page_view: false },
      });
      initialized.current = true;
    }

    const page = location.pathname + location.search;
    if (lastPageView.current === page) return;
    ReactGA.send({
      hitType: 'pageview',
      page,
    });
    lastPageView.current = page;
  }, [consent, location.pathname, location.search]);

  if (consent !== 'accepted') return null;

  return (
    <Analytics
      disableAutoTrack
      route={location.pathname}
      path={location.pathname + location.search}
    />
  );
}

export default function App() {
  return (
    <AnalyticsConsentProvider>
      <BrowserRouter>
        <ScrollToTop />
        <BackToTop />
        <AnalyticsTracker />

        <ErrorBoundary>
          <div style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
          }}>
            <Header />
            <main style={{
              flex: 1,
              padding: '0'
            }}>
              <PageTransition>
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/results" element={<ListingOrMatchDetail listing="results" />} />
                  <Route path="/fixtures" element={<ListingOrMatchDetail listing="fixtures" />} />
                  <Route path="/matches/:matchId" element={<MatchDetail />} />
                  <Route path="/bracket" element={<Bracket />} />
                  <Route path="/standings" element={<Standings />} />
                  <Route path="/news" element={<News />} />
                  <Route path="/news/:id" element={<NewsDetail />} />
                  <Route path="/history" element={<History />} />
                  <Route path="/history/:year" element={<History />} />
                  <Route path="/teams/:id" element={<TeamProfile />} />
                  <Route path="/rules-regulations" element={<RulesRegulations />} />
                  <Route path="/support" element={<Support />} />
                  <Route path="/sponsors" element={<Sponsors />} />
                  <Route path="/predictions" element={<Predictions />} />
                  <Route path="/admin" element={<AdminLogin />} />
                  <Route path="/admin-dashboard" element={
                    <RequireAuth allowedRoles={['admin', 'ResultsEditor', 'newsuser']}>
                      <AdminDashboard />
                    </RequireAuth>
                  } />
                  <Route path="/news-uploader" element={
                    <RequireAuth allowedRoles={['newsuser']}>
                      <NewsUploader />
                    </RequireAuth>
                  } />
                  <Route path="/results-editor" element={
                    <RequireAuth allowedRoles={['ResultsEditor']}>
                      <ResultsEditor />
                    </RequireAuth>
                  } />
                  <Route path="/upload-teams" element={
                    <RequireAuth allowedRoles={['admin']}>
                      <UploadTeams />
                    </RequireAuth>
                  } />
                  <Route path="/add-team-manual" element={
                    <RequireAuth allowedRoles={['admin']}>
                      <ManualTeamForm />
                    </RequireAuth>
                  } />
                  <Route path="/group-manager" element={
                    <RequireAuth allowedRoles={['admin']}>
                      <GroupManager />
                    </RequireAuth>
                  } />
                  <Route path="/team-profiles" element={
                    <RequireAuth allowedRoles={['admin']}>
                      <TeamProfilesAdmin />
                    </RequireAuth>
                  } />
                  <Route path="/team-disqualifications" element={
                    <RequireAuth allowedRoles={['admin']}>
                      <TeamDisqualificationsAdmin />
                    </RequireAuth>
                  } />
                  <Route path="/admin-predictions" element={
                    <RequireAuth allowedRoles={['admin']}>
                      <AdminPredictions />
                    </RequireAuth>
                  } />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </PageTransition>
            </main>
            <Footer />
          </div>
        </ErrorBoundary>
        <AnalyticsConsentNotice />
      </BrowserRouter>
    </AnalyticsConsentProvider>
  );
}