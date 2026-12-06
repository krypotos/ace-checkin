// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import type { Member, TodayResponse } from '../api/types';
import HomePage from './HomePage';

const { api } = vi.hoisted(() => ({
  api: {
    searchMembers: vi.fn(),
    createMember: vi.fn(),
    checkIn: vi.fn(),
    recordPayment: vi.fn(),
    today: vi.fn(),
    voidEntry: vi.fn(),
    voidPayment: vi.fn(),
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

const emptyToday: TodayResponse = { date: '2026-12-06', entries: [], payments: [], total_amount: '0.00' };
const busyToday: TodayResponse = {
  date: '2026-12-06',
  entries: [
    { id: 11, member_id: 42, member_name: giorgos.name, timestamp: '2026-12-06T09:30:00', notes: null },
  ],
  payments: [
    {
      id: 21,
      member_id: 42,
      member_name: giorgos.name,
      timestamp: '2026-12-06T09:31:00',
      notes: null,
      amount: '12.00',
    },
  ],
  total_amount: '12.00',
};
const todayPanel = () => screen.getByRole('complementary', { name: 'Σήμερα' });

beforeEach(() => {
  vi.resetAllMocks();
  api.today.mockResolvedValue(emptyToday);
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

describe('today panel', () => {
  it('lists today\'s entries and payments with the total', async () => {
    api.today.mockResolvedValue(busyToday);
    render(<HomePage onLogout={() => {}} />);

    const panel = todayPanel();
    expect(await within(panel).findByText('1 παρουσία')).toBeInTheDocument();
    expect(within(panel).getAllByText(giorgos.name)).toHaveLength(2);
    expect(within(panel).getByText('11:30')).toBeInTheDocument(); // 09:30 UTC in Athens
    expect(within(panel).getAllByText(/12,00\s€/)).toHaveLength(2); // payment row and total
  });

  it('refreshes after a check-in', async () => {
    const user = userEvent.setup();
    api.checkIn.mockResolvedValue(entryFor(giorgos));
    render(<HomePage onLogout={() => {}} />);
    await waitFor(() => expect(api.today).toHaveBeenCalledTimes(1));

    api.today.mockResolvedValue(busyToday);
    await user.type(searchInput(), '42{Enter}');
    await user.click(await screen.findByRole('button', { name: 'Καταχώρηση παρουσίας' }));

    await waitFor(() => expect(api.today).toHaveBeenCalledTimes(2));
    expect(await within(todayPanel()).findByText('1 παρουσία')).toBeInTheDocument();
  });

  it('undoes an entry after a confirming second click', async () => {
    const user = userEvent.setup();
    api.today.mockResolvedValue(busyToday);
    api.voidEntry.mockResolvedValue({ id: 11, voided_at: '2026-12-06T10:00:00', message: '' });
    render(<HomePage onLogout={() => {}} />);

    const panel = todayPanel();
    const entryUndo = await within(panel).findByRole('button', {
      name: `Αναίρεση παρουσίας: ${giorgos.name}`,
    });
    await user.click(entryUndo);
    expect(api.voidEntry).not.toHaveBeenCalled();

    api.today.mockResolvedValue(emptyToday);
    await user.click(within(panel).getByRole('button', { name: 'Σίγουρα;' }));

    expect(api.voidEntry).toHaveBeenCalledWith(11);
    expect(api.voidPayment).not.toHaveBeenCalled();
    expect(await within(panel).findByText('Καμία παρουσία ακόμα')).toBeInTheDocument();
  });

  it('undoes a payment', async () => {
    const user = userEvent.setup();
    api.today.mockResolvedValue(busyToday);
    api.voidPayment.mockResolvedValue({ id: 21, voided_at: '2026-12-06T10:00:00', message: '' });
    render(<HomePage onLogout={() => {}} />);

    const panel = todayPanel();
    const paymentUndo = await within(panel).findByRole('button', {
      name: /^Αναίρεση πληρωμής: Γιώργος Παπαδόπουλος 12,00\s€$/,
    });
    await user.click(paymentUndo);
    await user.click(within(panel).getByRole('button', { name: 'Σίγουρα;' }));

    expect(api.voidPayment).toHaveBeenCalledWith(21);
  });

  it('treats an already-undone record as success', async () => {
    const user = userEvent.setup();
    api.today.mockResolvedValue(busyToday);
    api.voidEntry.mockRejectedValue(new ApiError('already voided', 409));
    render(<HomePage onLogout={() => {}} />);

    const panel = todayPanel();
    const entryUndo = await within(panel).findByRole('button', { name: /^Αναίρεση παρουσίας/ });
    await user.click(entryUndo);
    await user.click(within(panel).getByRole('button', { name: 'Σίγουρα;' }));

    await waitFor(() => expect(api.today).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('marks members already checked in today', async () => {
    const user = userEvent.setup();
    api.today.mockResolvedValue(busyToday);
    render(<HomePage onLogout={() => {}} />);
    await within(todayPanel()).findByText('1 παρουσία');

    await user.type(searchInput(), 'γ');
    expect(
      await screen.findByRole('option', { name: /Γιώργος Παπαδόπουλος.*σήμερα 11:30/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Μαρία/ })).not.toHaveTextContent('σήμερα');

    await user.keyboard('{Enter}');
    expect(
      await screen.findByText('Έχει ήδη καταχωρηθεί παρουσία σήμερα στις 11:30.'),
    ).toBeInTheDocument();
    // Staff can still check them in again (e.g. a second session)
    expect(screen.getByRole('button', { name: 'Καταχώρηση παρουσίας' })).toBeEnabled();
  });
});
