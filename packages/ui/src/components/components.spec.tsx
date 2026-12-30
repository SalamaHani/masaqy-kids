import { render, screen } from '@testing-library/react';
import { Button } from './button';
import { Field, Input } from './field';
import { Progress } from './progress';
import { Capsule } from './capsule';
import { cn } from '../lib/cn';

describe('Button', () => {
  it('defaults to type="button" so it never submits a form by accident', () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'button');
  });

  it('lets a later class override a variant class', () => {
    render(<Button className="h-20">Big</Button>);
    const cls = screen.getByRole('button').className;
    expect(cls).toContain('h-20');
    expect(cls).not.toContain('h-control');
  });
});

describe('Field', () => {
  it('links label, hint and error to the control', () => {
    render(
      <Field label="البريد الإلكتروني" hint="سنرسل رابط التفعيل" error="البريد غير صحيح" required>
        {(p) => <Input type="email" {...p} />}
      </Field>,
    );
    const input = screen.getByLabelText(/البريد الإلكتروني/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toBeRequired();
    expect(input).toHaveAccessibleDescription('سنرسل رابط التفعيل البريد غير صحيح');
    expect(screen.getByRole('alert')).toHaveTextContent('البريد غير صحيح');
  });

  it('is not marked invalid without an error', () => {
    render(<Field label="Name">{(p) => <Input {...p} />}</Field>);
    expect(screen.getByLabelText('Name')).not.toHaveAttribute('aria-invalid');
  });
});

describe('Progress', () => {
  it('exposes its value and clamps it to 0–100', () => {
    const { rerender } = render(<Progress value={142.4} label="Course progress" />);
    expect(screen.getByRole('progressbar', { name: 'Course progress' })).toHaveAttribute(
      'aria-valuenow',
      '100',
    );
    rerender(<Progress value={-5} label="Course progress" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });
});

describe('Capsule', () => {
  it('is hidden from assistive technology', () => {
    const { container } = render(<Capsule />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('cn', () => {
  it('merges custom token classes', () => {
    expect(cn('rounded-control', 'rounded-card')).toBe('rounded-card');
    expect(cn('h-control', 'h-14')).toBe('h-14');
  });
});
