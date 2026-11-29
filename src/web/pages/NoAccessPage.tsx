import { Link } from 'react-router';
import { PageHeading } from '../shell/PageHeading';
import { NO_ACCESS, ROUTES } from '../shell/routes';

export function NoAccessPage() {
  return (
    <>
      <PageHeading title={NO_ACCESS.title} heading={NO_ACCESS.heading} />
      <p>Your account does not have the role this page is for.</p>
      <p>
        <Link to={ROUTES.home.path}>Go to the home page</Link>
      </p>
    </>
  );
}
