import { PlaceholderPage } from './PlaceholderPage';
import { ROUTES } from '../shell/routes';

export function CheckPage() {
  return (
    <PlaceholderPage
      route={ROUTES.check}
      summary="Upload an offer letter and see whether it looks genuine, a duplicate, or in need of review. Not built yet."
    />
  );
}
