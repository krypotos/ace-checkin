// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import type { Member } from '../api/types';
import HomePage from './HomePage';

const { api } = vi.hoisted(() => ({
  api: {
    searchMembers: vi.fn(),
    createMember: vi.fn(),
    checkIn: vi.fn(),
    recordPayment: vi.fn(),
  },
}));
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api,
}));

const giorgos: Member = {
  id: 42,
  name: 'Γιώργος Παπαδόπουλος',
  email: null,
  phone: '6900000000',
  created_at: '2026-01-01T10:00:00',
};
const maria: Member = { ...giorgos, id: 7, name: 'Μαρία Γεωργίου', phone: null };

const entryFor = (member: Member) => ({
  id: 1,
  member_id: member.id,
  member_name: member.name,
  timestamp: '2026-12-06T10:00:00', // 12:00 Athens
  notes: null,
  message: '',
});
const paymentFor = (member: Member, amount: string) => ({ ...entryFor(member), id: 2, amount });

const searchInput = () => screen.getByRole('searchbox');

beforeEach(() => {
  vi.resetAllMocks();
  api.searchMembers.mockImplementation(async (q: string) =>
    [giorgos, maria].filter((m) => m.name.toLowerCase().includes(q.toLowerCase()) || String(m.id) === q),
  );
});

describe('front desk flow', () => {
  it('searches, opens a member with Enter and checks in with Enter', async () => {
    const user = userEvent.setup();
    api.checkIn.mockResolvedValue(entryFor(giorgos));
    render(<HomePage onLogout={() => {}} />);

    await user.type(searchInput(), 'γιώργ');
    expect(await screen.findByRole('option', { name: /Γιώργος Παπαδόπουλος/ })).toBeInTheDocument();
    await user.keyboard('{Enter}');

    const checkIn = await screen.findByRole('button', { name: 'Καταχώρηση παρουσίας' });
    expect(checkIn).toHaveFocus();
    await user.keyboard('{Enter}');

    expect(api.checkIn).toHaveBeenCalledWith(42);
    expect(api.recordPayment).not.toHaveBeenCalled();
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Παρουσία: Γιώργος Παπαδόπουλος στις 12:00',
    );
    expect(searchInput()).toHaveFocus();
    expect(searchInput()).toHaveValue('');
  });

  it('moves the highlight with arrow keys', async () => {
    const user = userEvent.setup();
    render(<HomePage onLogout={() => {}} />);

    await user.type(searchInput(), 'ο'); // matches both
    await screen.findAllByRole('option');
    await user.keyboard('{ArrowDown}{Enter}');

    expect(await screen.findByRole('heading', { name: maria.name })).toBeInTheDocument();
  });

  it('opens a member immediately when an ID is scanned', async () => {
    const user = userEvent.setup({ delay: null });
    render(<HomePage onLogout={() => {}} />);

    // A barcode scanner types the digits and Enter faster than the search debounce
    await user.type(searchInput(), '42{Enter}');

    expect(await screen.findByRole('heading', { name: giorgos.name })).toBeInTheDocument();
    expect(api.searchMembers).toHaveBeenCalledWith('42');
  });

  it('checks in and records a payment in one step', async () => {
    const user = userEvent.setup();
    api.checkIn.mockResolvedValue(entryFor(giorgos));
    api.recordPayment.mockResolvedValue(paymentFor(giorgos, '10.50'));
    render(<HomePage onLogout={() => {}} />);

    await user.type(searchInput(), '42{Enter}');
    await user.type(await screen.findByLabelText(/Ποσό πληρωμής/), '10,5{Enter}');

    expect(api.checkIn).toHaveBeenCalledWith(42);
    expect(api.recordPayment).toHaveBeenCalledWith(42, '10.50');
    expect(await screen.findByRole('status')).toHaveTextContent(/Παρουσία \+ πληρωμή 10,50\s€/);
  });

  it('records a payment without a check-in', async () => {
    const user = userEvent.setup();
    api.recordPayment.mockResolvedValue(paymentFor(giorgos, '20.00'));
    render(<HomePage onLogout={() => {}} />);

    await user.type(searchInput(), '42{Enter}');
    await user.type(await screen.findByLabelText(/Ποσό πληρωμής/), '20');
    await user.click(screen.getByRole('button', { name: 'Μόνο πληρωμή' }));

    expect(api.checkIn).not.toHaveBeenCalled();
    expect(api.recordPayment).toHaveBeenCalledWith(42, '20.00');
  });

  it('blocks invalid amounts', async () => {
    const user = userEvent.setup();
    render(<HomePage onLogout={() => {}} />);

    await user.type(searchInput(), '42{Enter}');
    await user.type(await screen.findByLabelText(/Ποσό πληρωμής/), '10,123{Enter}');

    expect(screen.getByRole('button', { name: /Παρουσία \+ πληρωμή/ })).toBeDisabled();
    expect(api.checkIn).not.toHaveBeenCalled();
  });

  it('retries only the payment when it fails after a successful check-in', async () => {
    const user = userEvent.setup();
    api.checkIn.mockResolvedValue(entryFor(giorgos));
    api.recordPayment
      .mockRejectedValueOnce(new ApiError('Network error', 0))
      .mockResolvedValueOnce(paymentFor(giorgos, '15.00'));
    render(<HomePage onLogout={() => {}} />);

    await user.type(searchInput(), '42{Enter}');
    await user.type(await screen.findByLabelText(/Ποσό πληρωμής/), '15{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent('Η παρουσία καταχωρήθηκε');
    await user.click(screen.getByRole('button', { name: /^Πληρωμή 15,00/ }));

    await screen.findByRole('status');
    expect(api.checkIn).toHaveBeenCalledTimes(1);
    expect(api.recordPayment).toHaveBeenCalledTimes(2);
  });

  it('goes back to search with Escape', async () => {
    const user = userEvent.setup();
    render(<HomePage onLogout={() => {}} />);

    await user.type(searchInput(), '42{Enter}');
    await screen.findByRole('heading', { name: giorgos.name });
    await user.keyboard('{Escape}');

    expect(searchInput()).toHaveFocus();
    expect(api.checkIn).not.toHaveBeenCalled();
  });
});

describe('adding a member', () => {
  it('offers to add an unknown name and opens the new member', async () => {
    const user = userEvent.setup();
    const created: Member = { ...giorgos, id: 99, name: 'Ελένη Βασιλείου', phone: null };
    api.createMember.mockResolvedValue(created);
    render(<HomePage onLogout={() => {}} />);

    await user.type(searchInput(), 'Ελένη Βασιλείου');
    await user.click(await screen.findByRole('button', { name: '+ Νέο μέλος «Ελένη Βασιλείου»' }));

    expect(screen.getByLabelText('Ονοματεπώνυμο')).toHaveValue('Ελένη Βασιλείου');
    await user.type(screen.getByLabelText(/Τηλέφωνο/), '6911111111');
    await user.click(screen.getByRole('button', { name: 'Προσθήκη μέλους' }));

    expect(api.createMember).toHaveBeenCalledWith({
      name: 'Ελένη Βασιλείου',
      phone: '6911111111',
      email: null,
    });
    expect(await screen.findByRole('heading', { name: 'Ελένη Βασιλείου' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Προστέθηκε νέο μέλος');
  });

  it('warns about similar names and lets staff pick the existing member', async () => {
    const user = userEvent.setup();
    render(<HomePage onLogout={() => {}} />);

    await user.click(screen.getByRole('button', { name: '+ Νέο μέλος' }));
    await user.type(screen.getByLabelText('Ονοματεπώνυμο'), 'Μαρία');

    expect(await screen.findByText(/Υπάρχουν ήδη μέλη/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Επιλογή' }));

    expect(await screen.findByRole('heading', { name: maria.name })).toBeInTheDocument();
    expect(api.createMember).not.toHaveBeenCalled();
  });

  it('shows a server error and keeps the form', async () => {
    const user = userEvent.setup();
    api.createMember.mockRejectedValue(new ApiError('bad', 422));
    render(<HomePage onLogout={() => {}} />);

    await user.click(screen.getByRole('button', { name: '+ Νέο μέλος' }));
    await user.type(screen.getByLabelText('Ονοματεπώνυμο'), 'Κώστας');
    await user.click(screen.getByRole('button', { name: 'Προσθήκη μέλους' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Μη έγκυρα στοιχεία'));
    expect(screen.getByLabelText('Ονοματεπώνυμο')).toHaveValue('Κώστας');
  });
});
