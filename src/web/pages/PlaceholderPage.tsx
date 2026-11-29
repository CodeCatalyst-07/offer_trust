import { Badge } from '../components/Badge';
import { PageHeading } from '../shell/PageHeading';
import type { RouteInfo } from '../shell/routes';

/** A route that exists in the shell but has no feature yet. Says so plainly. */
export function PlaceholderPage({ route, summary }: { route: RouteInfo; summary: string }) {
  return (
    <>
      <PageHeading title={route.title} heading={route.heading} />
      <p>
        <Badge variant="neutral">Planned</Badge>
      </p>
      <p>{summary}</p>
    </>
  );
}
