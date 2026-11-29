import './LiveStatus.css';

export interface LiveStatusProps {
  /** The text to announce. Changing it makes assistive technology read it out politely. */
  message: string;
  /** Show the text on screen too. By default it is read aloud but visually hidden. */
  visible?: boolean;
}

/**
 * A persistent status region. It is always in the DOM, even when empty, because screen readers
 * only announce changes to regions that already existed when the change happened.
 */
export function LiveStatus({ message, visible = false }: LiveStatusProps) {
  return (
    <div
      role="status"
      aria-atomic="true"
      className={visible ? 'ot-live-status' : 'visually-hidden'}
    >
      {message}
    </div>
  );
}
