import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type SubmitEvent as ReactSubmitEvent,
} from 'react';
import { useLocation, useNavigate } from 'react-router';
import { MIN_PASSWORD_LENGTH, signInSchema, signUpSchema } from '../../shared/index.js';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/Button';
import { TextField } from '../components/TextField';
import { describeAuthError, type FieldName } from '../lib/auth-errors';
import { useAnnounce } from '../shell/announcer';
import { PageHeading } from '../shell/PageHeading';
import { ROUTES } from '../shell/routes';

type Mode = 'sign-in' | 'sign-up';

interface Problem {
  /** The input this problem links to in the summary. */
  field: FieldName;
  message: string;
  /** Show the message next to the input as well. False for problems about the whole form. */
  inline: boolean;
}

const COPY: Record<Mode, { submit: string; toggle: string; announce: string; done: string }> = {
  'sign-in': {
    submit: 'Sign in',
    toggle: 'Create an account instead',
    announce: 'Sign in to your existing account.',
    done: 'Signed in.',
  },
  'sign-up': {
    submit: 'Create account',
    toggle: 'Sign in to an existing account instead',
    announce: `Create an account. Choose a password of at least ${String(MIN_PASSWORD_LENGTH)} characters.`,
    done: 'Account created. You are signed in.',
  },
};

export function SignInPage() {
  const { signIn, signUp, configError } = useAuth();
  const announce = useAnnounce();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState<Mode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [problems, setProblems] = useState<Problem[]>([]);
  const [busy, setBusy] = useState(false);

  const summaryRef = useRef<HTMLDivElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const fieldRefs = { email: emailRef, password: passwordRef };

  // Each failed submit bumps `attempt`. The effect then moves focus to the summary once it has
  // rendered, so assistive technology reads the problems straight away.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (attempt > 0) summaryRef.current?.focus();
  }, [attempt]);

  function showProblems(next: Problem[]) {
    setProblems(next);
    setAttempt((count) => count + 1);
  }

  function toggleMode() {
    const next: Mode = mode === 'sign-in' ? 'sign-up' : 'sign-in';
    setMode(next);
    setProblems([]);
    announce(COPY[next].announce);
  }

  async function handleSubmit(event: ReactSubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = (mode === 'sign-up' ? signUpSchema : signInSchema).safeParse({
      email,
      password,
    });
    if (!parsed.success) {
      const seen = new Set<FieldName>();
      const found: Problem[] = [];
      for (const issue of parsed.error.issues) {
        const field: FieldName = issue.path[0] === 'password' ? 'password' : 'email';
        if (seen.has(field)) continue;
        seen.add(field);
        found.push({ field, message: issue.message, inline: true });
      }
      showProblems(found);
      return;
    }

    setProblems([]);
    setBusy(true);
    try {
      if (configError) throw new Error(configError);
      await (mode === 'sign-up' ? signUp : signIn)(parsed.data.email, parsed.data.password);
      announce(COPY[mode].done);
      const from = (location.state as { from?: unknown } | null)?.from;
      void navigate(typeof from === 'string' && from.startsWith('/') ? from : ROUTES.home.path, {
        replace: true,
      });
    } catch (error) {
      const problem = configError
        ? { field: undefined, message: configError }
        : describeAuthError(error);
      showProblems([
        {
          field: problem.field ?? 'email',
          message: problem.message,
          inline: problem.field !== undefined,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function focusField(event: MouseEvent<HTMLAnchorElement>, field: FieldName) {
    event.preventDefault();
    fieldRefs[field].current?.focus();
  }

  const inlineError = (field: FieldName): string | undefined =>
    problems.find((p) => p.field === field && p.inline)?.message;

  return (
    <>
      <PageHeading title={ROUTES.signIn.title} heading={ROUTES.signIn.heading} />

      {problems.length > 0 ? (
        <div
          ref={summaryRef}
          tabIndex={-1}
          className="error-summary"
          aria-labelledby="error-summary-title"
        >
          <h2 id="error-summary-title">There is a problem</h2>
          <ul>
            {problems.map((problem) => (
              <li key={`${problem.field}-${problem.message}`}>
                <a
                  href={`#${problem.field}`}
                  onClick={(event) => {
                    focusField(event, problem.field);
                  }}
                >
                  {problem.message}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p>
        {mode === 'sign-in'
          ? 'Sign in with your email address and password.'
          : 'Create an account with your email address and a password.'}
      </p>

      <form
        noValidate
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
      >
        <TextField
          ref={emailRef}
          id="email"
          name="email"
          label="Email address"
          type="email"
          autoComplete="email"
          spellCheck={false}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
          }}
          error={inlineError('email')}
        />
        <TextField
          ref={passwordRef}
          id="password"
          name="password"
          label="Password"
          hint={
            mode === 'sign-up' ? `At least ${String(MIN_PASSWORD_LENGTH)} characters.` : undefined
          }
          type="password"
          autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
          error={inlineError('password')}
        />
        <div className="button-row">
          <Button type="submit" disabled={busy}>
            {COPY[mode].submit}
          </Button>
          <Button variant="secondary" onClick={toggleMode} disabled={busy}>
            {COPY[mode === 'sign-in' ? 'sign-in' : 'sign-up'].toggle}
          </Button>
        </div>
      </form>
    </>
  );
}
