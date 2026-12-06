// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import LoginPage from './LoginPage';

const { api } = vi.hoisted(() => ({ api: { login: vi.fn() } }));
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api,
}));

beforeEach(() => vi.resetAllMocks());

async function submit(password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Κωδικός'), `${password}{Enter}`);
}

describe('LoginPage', () => {
  it('logs in', async () => {
    api.login.mockResolvedValue({ authenticated: true });
    const onLoggedIn = vi.fn();
    render(<LoginPage onLoggedIn={onLoggedIn} />);

    await submit('secret');

    expect(api.login).toHaveBeenCalledWith('secret');
    expect(onLoggedIn).toHaveBeenCalled();
  });

  it.each([
    [401, 'Λάθος κωδικός'],
    [429, 'Πολλές αποτυχημένες προσπάθειες'],
    [503, 'δεν έχει ρυθμιστεί'],
    [0, 'Δεν υπάρχει σύνδεση'],
  ])('shows a message for status %i', async (status, message) => {
    api.login.mockRejectedValue(new ApiError('x', status));
    const onLoggedIn = vi.fn();
    render(<LoginPage onLoggedIn={onLoggedIn} />);

    await submit('wrong');

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('Κωδικός')).toHaveValue('');
    expect(onLoggedIn).not.toHaveBeenCalled();
  });
});
