import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../core/store';
import { BottomNav, SectionNav } from './Nav';
import { setTab } from './tabs';

beforeEach(() => {
  app.tab = 'today';
  window.scrollTo = () => {};
});

describe('navigation', () => {
  it('moves between the body sections with the icon pill and keeps Home lit on the bottom bar', async () => {
    render(<><SectionNav /><BottomNav /></>);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Sleep' }));
    expect(app.tab).toBe('sleep');
    expect(screen.getByRole('button', { name: 'Sleep' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  });

  it('hides the section pill on pages that are not body sections', async () => {
    render(<><SectionNav /><BottomNav /></>);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(app.tab).toBe('more');
    expect(screen.queryByRole('navigation', { name: 'Sections' })).toBeNull();
    expect(screen.getByRole('button', { name: 'More' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Home' })).not.toHaveAttribute('aria-current');
  });

  it('follows tab changes made elsewhere', async () => {
    render(<BottomNav />);
    await act(async () => {
      setTab('ai');
    });
    expect(screen.getByRole('button', { name: 'AI' })).toHaveAttribute('aria-current', 'page');
  });
});
