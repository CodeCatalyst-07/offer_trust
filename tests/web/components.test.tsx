import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from './axe';
import { describe, expect, it, vi } from 'vitest';
import { Badge, type BadgeVariant } from '../../src/web/components/Badge';
import { Button } from '../../src/web/components/Button';
import { LiveStatus } from '../../src/web/components/LiveStatus';
import { TextField } from '../../src/web/components/TextField';

describe('Button', () => {
  it('renders a native button that defaults to type=button', () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'button');
  });

  it.each(['primary', 'secondary', 'danger'] as const)(
    'applies the %s variant class',
    (variant) => {
      render(<Button variant={variant}>Go</Button>);
      expect(screen.getByRole('button')).toHaveClass(`ot-button--${variant}`);
    },
  );

  it('defaults to the primary variant and allows type=submit', () => {
    render(<Button type="submit">Send</Button>);
    const button = screen.getByRole('button');
    expect(button).toHaveClass('ot-button--primary');
    expect(button).toHaveAttribute('type', 'submit');
  });

  it('calls onClick and ignores clicks when disabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Go</Button>);
    await user.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button onClick={onClick} disabled>
        Go
      </Button>,
    );
    await user.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('has no axe violations in any variant', async () => {
    const { container } = render(
      <div>
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="danger">Danger</Button>
        <Button disabled>Disabled</Button>
      </div>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('TextField', () => {
  it('associates a visible label with the input', () => {
    render(<TextField label="Email address" name="email" autoComplete="email" />);
    const input = screen.getByLabelText('Email address');
    expect(input).toHaveAttribute('autocomplete', 'email');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
  });

  it('links hint and error with aria-describedby and marks the field invalid', () => {
    render(
      <TextField label="Email" id="email" hint="We never share it" error="Enter your email" />,
    );
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input.getAttribute('aria-describedby')).toBe('email-hint email-error');
    expect(document.getElementById('email-hint')).toHaveTextContent('We never share it');
    expect(document.getElementById('email-error')).toHaveTextContent('Error: Enter your email');
  });

  it('describes the input by the hint alone when there is no error', () => {
    render(<TextField label="Email" id="email" hint="Used to sign in" />);
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-describedby', 'email-hint');
  });

  it('keeps what the user typed, controlled by the caller', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TextField label="Email" value="ada@example.com" onChange={onChange} error="Bad" />);
    expect(screen.getByLabelText('Email')).toHaveValue('ada@example.com');
    await user.type(screen.getByLabelText('Email'), 'x');
    expect(onChange).toHaveBeenCalled();
  });

  it('generates a unique id when none is given', () => {
    render(
      <div>
        <TextField label="One" />
        <TextField label="Two" />
      </div>,
    );
    expect(screen.getByLabelText('One').id).not.toBe(screen.getByLabelText('Two').id);
  });

  it('has no axe violations idle or in error', async () => {
    const { container } = render(
      <form>
        <TextField label="Email" hint="Hint" autoComplete="email" />
        <TextField
          label="Password"
          type="password"
          error="Enter your password"
          autoComplete="current-password"
        />
      </form>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('Badge', () => {
  const variants: [BadgeVariant, string][] = [
    ['verified', 'Verified'],
    ['caution', 'Needs review'],
    ['critical', 'Blocked'],
    ['neutral', 'Candidate'],
  ];

  it.each(variants)('shows the %s variant as an icon plus visible text', (variant, text) => {
    const { container } = render(<Badge variant={variant}>{text}</Badge>);
    expect(screen.getByText(text)).toBeVisible();
    expect(container.querySelector('.ot-badge')).toHaveClass(`ot-badge--${variant}`);
    const icon = container.querySelector('svg');
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute('aria-hidden', 'true');
  });

  it('uses a different icon shape per variant, so colour is never the only cue', () => {
    const shapes = variants.map(([variant, text]) => {
      const { container, unmount } = render(<Badge variant={variant}>{text}</Badge>);
      const shape = container.querySelector('svg')?.innerHTML ?? '';
      unmount();
      return shape;
    });
    expect(new Set(shapes).size).toBe(variants.length);
  });

  it('has no axe violations', async () => {
    const { container } = render(
      <p>
        {variants.map(([variant, text]) => (
          <Badge key={variant} variant={variant}>
            {text}
          </Badge>
        ))}
      </p>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('LiveStatus', () => {
  it('is present in the DOM as a status region even when empty', () => {
    render(<LiveStatus message="" />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('updates its text in place, keeping the same element', () => {
    const { rerender } = render(<LiveStatus message="" />);
    const region = screen.getByRole('status');
    rerender(<LiveStatus message="Signed in" />);
    expect(screen.getByRole('status')).toBe(region);
    expect(region).toHaveTextContent('Signed in');
  });

  it('is visually hidden by default and shown on request', () => {
    const { rerender } = render(<LiveStatus message="Hi" />);
    expect(screen.getByRole('status')).toHaveClass('visually-hidden');
    rerender(<LiveStatus message="Hi" visible />);
    expect(screen.getByRole('status')).toHaveClass('ot-live-status');
  });

  it('has no axe violations', async () => {
    const { container } = render(<LiveStatus message="Saved" visible />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
