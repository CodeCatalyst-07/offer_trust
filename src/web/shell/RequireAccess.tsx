import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { NoAccessPage } from '../pages/NoAccessPage';
import { PageHeading } from './PageHeading';
import { decideAccess, LOADING, ROUTES, type Access } from './routes';

/**
 * Shapes what a visitor sees. Signed-out visitors are sent to sign in and return afterwards.
 * Visitors with the wrong role see a plain explanation. This is not a security control: the
 * server checks the token and role on every API request.
 */
export function RequireAccess({ access, children }: { access: Access; children: ReactNode }) {
  const { status, role } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <PageHeading title={LOADING.title} heading={LOADING.heading} />;
  }

  const decision = decideAccess(access, role);
  if (decision === 'sign-in') {
    return <Navigate to={ROUTES.signIn.path} replace state={{ from: location.pathname }} />;
  }
  if (decision === 'denied') return <NoAccessPage />;
  return <>{children}</>;
}
