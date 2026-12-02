import { AudiencePage } from './pages/AudiencePage';
import { PresenterPage } from './pages/PresenterPage';

/**
 * Two pages only, so a router library is not needed:
 *   /s/<sessionId>  -> audience caption view (what the QR code points to)
 *   anything else   -> presenter dashboard
 */
export function App() {
  const match = window.location.pathname.match(/^\/s\/([^/]+)\/?$/);
  if (match) {
    let sessionId = '';
    try { sessionId = decodeURIComponent(match[1]); } catch { /* An invalid URL becomes an invalid-session screen. */ }
    return <AudiencePage sessionId={sessionId} />;
  }
  return <PresenterPage />;
}
