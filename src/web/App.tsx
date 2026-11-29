import { Route, Routes } from 'react-router';
import { CheckPage } from './pages/CheckPage';
import { CompanyPage } from './pages/CompanyPage';
import { ConsentPage } from './pages/ConsentPage';
import { HomePage } from './pages/HomePage';
import { ModerationPage } from './pages/ModerationPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RegistryPage } from './pages/RegistryPage';
import { SignInPage } from './pages/SignInPage';
import { AppShell } from './shell/AppShell';
import { RequireAccess } from './shell/RequireAccess';
import { ROUTES } from './shell/routes';

/** Route table. Each page is wrapped in the access rule from shell/routes.ts. */
export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path={ROUTES.home.path} element={<HomePage />} />
        <Route path={ROUTES.signIn.path} element={<SignInPage />} />
        <Route
          path={ROUTES.check.path}
          element={
            <RequireAccess access={ROUTES.check.access}>
              <CheckPage />
            </RequireAccess>
          }
        />
        <Route
          path={ROUTES.company.path}
          element={
            <RequireAccess access={ROUTES.company.access}>
              <CompanyPage />
            </RequireAccess>
          }
        />
        <Route
          path={ROUTES.consent.path}
          element={
            <RequireAccess access={ROUTES.consent.access}>
              <ConsentPage />
            </RequireAccess>
          }
        />
        <Route
          path={ROUTES.moderation.path}
          element={
            <RequireAccess access={ROUTES.moderation.access}>
              <ModerationPage />
            </RequireAccess>
          }
        />
        <Route path={ROUTES.registry.path} element={<RegistryPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
