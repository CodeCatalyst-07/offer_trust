import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { LiveStatus } from '../components/LiveStatus';

type Announce = (message: string) => void;

const AnnounceContext = createContext<Announce | null>(null);

/**
 * Owns the one persistent live region of the page and lets any component announce a message,
 * for example "Signed in". Assistive technology ignores a repeat of identical text, so a
 * repeated message gets a trailing non-breaking space to register as a change.
 */
export function AnnouncerProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('');
  const announce = useCallback<Announce>((next) => {
    setMessage((current) => (current === next ? `${next}\u00a0` : next));
  }, []);

  return (
    <AnnounceContext value={announce}>
      {children}
      <LiveStatus message={message} />
    </AnnounceContext>
  );
}

export function useAnnounce(): Announce {
  const announce = useContext(AnnounceContext);
  if (!announce) throw new Error('useAnnounce must be used inside <AnnouncerProvider>.');
  return announce;
}
