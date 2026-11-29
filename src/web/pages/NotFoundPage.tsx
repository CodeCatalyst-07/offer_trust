import { Link } from 'react-router';
import { PageHeading } from '../shell/PageHeading';
import { NOT_FOUND, ROUTES } from '../shell/routes';

export function NotFoundPage() {
  return (
    <>
      <PageHeading title={NOT_FOUND.title} heading={NOT_FOUND.heading} />
      <p>Check the address, or go back to the start.</p>
      <p>
        <Link to={ROUTES.home.path}>Go to the home page</Link>
      </p>
    </>
  );
}
