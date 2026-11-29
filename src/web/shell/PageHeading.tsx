import { useEffect } from 'react';

export interface PageHeadingProps {
  /** The page's unique document.title. */
  title: string;
  /** The visible h1 text. */
  heading: string;
}

/**
 * Every page renders exactly one of these. It sets the document title and renders the h1, which
 * is focusable (tabIndex -1) so the shell can move focus to it after a route change. Screen
 * reader users then hear where they landed, and keyboard users start from the top of the page.
 */
export function PageHeading({ title, heading }: PageHeadingProps) {
  useEffect(() => {
    document.title = title;
  }, [title]);

  return <h1 tabIndex={-1}>{heading}</h1>;
}
