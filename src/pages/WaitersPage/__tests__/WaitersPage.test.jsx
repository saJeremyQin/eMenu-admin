import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import WaitersPage from '../WaitersPage';

// Hoist the mock client to avoid temporal dead zone
const mockClient = vi.hoisted(() => ({ graphql: vi.fn() }));
const mockUseAuthenticator = vi.hoisted(() => vi.fn(() => ({ authStatus: 'authenticated' })));

// Mock Amplify API client
vi.mock('aws-amplify/api', () => ({
  generateClient: () => mockClient,
}));

// Mock Amplify UI authenticator
vi.mock('@aws-amplify/ui-react', () => ({
  useAuthenticator: mockUseAuthenticator,
}));

// Amplify rejects GraphQL errors with this shape, not an Error.
const gqlError = (message) => ({ data: null, errors: [{ message }] });

const inFuture = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
const inPast = new Date(Date.now() - 3600 * 1000).toISOString();

const active = { id: 'w1', email: 'active@test.com', status: 'ACTIVE', createdAt: '2026-11-01T10:00:00Z', inviteSentAt: null, inviteExpiresAt: null };
const pending = { id: 'w2', email: 'pending@test.com', status: 'PENDING', createdAt: '2026-11-02T11:00:00Z', inviteSentAt: '2026-12-13T11:00:00Z', inviteExpiresAt: inFuture };
const expired = { id: 'w3', email: 'expired@test.com', status: 'PENDING', createdAt: '2026-11-03T12:00:00Z', inviteSentAt: '2026-12-01T12:00:00Z', inviteExpiresAt: inPast };

const queryName = (call) => call[0].query.match(/(query|mutation) (\w+)/)[2];

describe('WaitersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.graphql = vi.fn();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders loading state initially', () => {
    mockClient.graphql.mockImplementation(() => new Promise(() => {})); // never resolves
    render(<WaitersPage />);
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('renders empty state when no waiters', async () => {
    mockClient.graphql.mockResolvedValue({ data: { listWaiters: [] } });
    render(<WaitersPage />);
    expect(await screen.findByText('No waiters found.')).toBeInTheDocument();
  });

  it('renders table headers', async () => {
    mockClient.graphql.mockResolvedValue({ data: { listWaiters: [] } });
    render(<WaitersPage />);
    await screen.findByText('No waiters found.');
    for (const header of ['Email', 'Invited', 'Status', 'Actions']) {
      expect(screen.getByRole('columnheader', { name: header })).toBeInTheDocument();
    }
  });

  it('shows Active, Invited and Invite expired statuses', async () => {
    mockClient.graphql.mockResolvedValue({ data: { listWaiters: [active, pending, expired] } });
    render(<WaitersPage />);
    // Status labels are spans; "Invited" is also a column header.
    expect(await screen.findByText('Active', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('Invited', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('Invite expired', { selector: 'span' })).toBeInTheDocument();
  });

  it('offers Resend and Cancel for invites, Remove for active waiters', async () => {
    mockClient.graphql.mockResolvedValue({ data: { listWaiters: [active, pending] } });
    render(<WaitersPage />);
    await screen.findByText('active@test.com');

    expect(screen.getByRole('button', { name: 'Remove active@test.com' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resend invite to active@test.com' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resend invite to pending@test.com' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel invite for pending@test.com' })).toBeInTheDocument();
  });

  it('shows "-" when there is no invite date', async () => {
    mockClient.graphql.mockResolvedValue({ data: { listWaiters: [{ ...pending, inviteSentAt: null, createdAt: null }] } });
    render(<WaitersPage />);
    await screen.findByText('pending@test.com');
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(2); // header + 1 waiter
    expect(rows[1]).toHaveTextContent('-');
  });

  it('invites a waiter and reloads the list', async () => {
    const user = userEvent.setup();
    mockClient.graphql
      .mockResolvedValueOnce({ data: { listWaiters: [] } })
      .mockResolvedValueOnce({ data: { inviteWaiter: { id: 'w9', email: 'new@test.com', status: 'PENDING' } } })
      .mockResolvedValueOnce({ data: { listWaiters: [{ ...pending, id: 'w9', email: 'new@test.com' }] } });

    render(<WaitersPage />);
    await screen.findByText('No waiters found.');

    const input = screen.getByPlaceholderText('Input email of new waiter');
    await user.type(input, 'new@test.com');
    await user.click(screen.getByRole('button', { name: 'Invite' }));

    expect(await screen.findByText('Invite sent to new@test.com')).toBeInTheDocument();
    expect(await screen.findByText('new@test.com')).toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(mockClient.graphql.mock.calls[1][0].variables).toEqual({ email: 'new@test.com', confirmReinvite: false });
  });

  it("shows the backend's message without its code", async () => {
    const user = userEvent.setup();
    mockClient.graphql
      .mockResolvedValueOnce({ data: { listWaiters: [] } })
      .mockRejectedValueOnce(gqlError("EMAIL_UNAVAILABLE: This email can't be invited right now."));

    render(<WaitersPage />);
    await screen.findByText('No waiters found.');
    await user.type(screen.getByPlaceholderText('Input email of new waiter'), 'taken@test.com');
    await user.click(screen.getByRole('button', { name: 'Invite' }));

    expect(await screen.findByRole('alert')).toHaveTextContent("This email can't be invited right now.");
  });

  it('shows network errors', async () => {
    const user = userEvent.setup();
    mockClient.graphql
      .mockResolvedValueOnce({ data: { listWaiters: [] } })
      .mockRejectedValueOnce(new Error('Network error'));

    render(<WaitersPage />);
    await screen.findByText('No waiters found.');
    await user.type(screen.getByPlaceholderText('Input email of new waiter'), 'fail@test.com');
    await user.click(screen.getByRole('button', { name: 'Invite' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Network error');
  });

  it('asks before inviting a removed waiter again, then confirms', async () => {
    const user = userEvent.setup();
    mockClient.graphql
      .mockResolvedValueOnce({ data: { listWaiters: [] } })
      .mockRejectedValueOnce(gqlError('WAITER_PREVIOUSLY_REMOVED: 2026-03-03T01:00:00.000Z'))
      .mockResolvedValueOnce({ data: { inviteWaiter: { id: 'w9', email: 'back@test.com', status: 'PENDING' } } })
      .mockResolvedValueOnce({ data: { listWaiters: [] } });

    render(<WaitersPage />);
    await screen.findByText('No waiters found.');
    await user.type(screen.getByPlaceholderText('Input email of new waiter'), 'back@test.com');
    await user.click(screen.getByRole('button', { name: 'Invite' }));

    expect(await screen.findByText('Invite sent to back@test.com')).toBeInTheDocument();
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('back@test.com was removed from your restaurant on'));
    expect(mockClient.graphql.mock.calls[2][0].variables).toEqual({ email: 'back@test.com', confirmReinvite: true });
  });

  it('does not invite a removed waiter when the owner says no', async () => {
    const user = userEvent.setup();
    window.confirm.mockReturnValue(false);
    mockClient.graphql
      .mockResolvedValueOnce({ data: { listWaiters: [] } })
      .mockRejectedValueOnce(gqlError('WAITER_PREVIOUSLY_REMOVED: 2026-03-03T01:00:00.000Z'));

    render(<WaitersPage />);
    await screen.findByText('No waiters found.');
    await user.type(screen.getByPlaceholderText('Input email of new waiter'), 'back@test.com');
    await user.click(screen.getByRole('button', { name: 'Invite' }));

    expect(await screen.findByText('Invite not sent.')).toBeInTheDocument();
    expect(mockClient.graphql).toHaveBeenCalledTimes(2);
  });

  it('resends an invite', async () => {
    const user = userEvent.setup();
    mockClient.graphql
      .mockResolvedValueOnce({ data: { listWaiters: [pending] } })
      .mockResolvedValueOnce({ data: { resendWaiterInvite: { id: 'w2', status: 'PENDING' } } })
      .mockResolvedValueOnce({ data: { listWaiters: [pending] } });

    render(<WaitersPage />);
    await user.click(await screen.findByRole('button', { name: 'Resend invite to pending@test.com' }));

    expect(await screen.findByText('A new invite link was sent to pending@test.com')).toBeInTheDocument();
    expect(queryName(mockClient.graphql.mock.calls[1])).toBe('ResendWaiterInvite');
    expect(mockClient.graphql.mock.calls[1][0].variables).toEqual({ id: 'w2' });
  });

  it('shows the cooldown message when a resend is too soon', async () => {
    const user = userEvent.setup();
    mockClient.graphql
      .mockResolvedValueOnce({ data: { listWaiters: [pending] } })
      .mockRejectedValueOnce(gqlError('INVITE_RESEND_TOO_SOON: You can resend this invite in 12 minutes.'));

    render(<WaitersPage />);
    await user.click(await screen.findByRole('button', { name: 'Resend invite to pending@test.com' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('You can resend this invite in 12 minutes.');
  });

  it('removes an active waiter after confirmation', async () => {
    const user = userEvent.setup();
    mockClient.graphql
      .mockResolvedValueOnce({ data: { listWaiters: [active] } })
      .mockResolvedValueOnce({ data: { deleteWaiter: true } })
      .mockResolvedValueOnce({ data: { listWaiters: [] } });

    render(<WaitersPage />);
    await user.click(await screen.findByRole('button', { name: 'Remove active@test.com' }));

    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('They will be signed out'));
    expect(await screen.findByText('active@test.com was removed')).toBeInTheDocument();
    expect(queryName(mockClient.graphql.mock.calls[1])).toBe('DeleteWaiter');
  });

  it('does nothing when the owner cancels the removal', async () => {
    const user = userEvent.setup();
    window.confirm.mockReturnValue(false);
    mockClient.graphql.mockResolvedValueOnce({ data: { listWaiters: [pending] } });

    render(<WaitersPage />);
    await user.click(await screen.findByRole('button', { name: 'Cancel invite for pending@test.com' }));

    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('The link in their email will stop working'));
    expect(mockClient.graphql).toHaveBeenCalledTimes(1);
  });

  it('disables invite button when email is empty', async () => {
    mockClient.graphql.mockResolvedValue({ data: { listWaiters: [] } });
    render(<WaitersPage />);
    await screen.findByText('No waiters found.');
    expect(screen.getByRole('button', { name: 'Invite' })).toBeDisabled();
  });

  it('disables invite button and input during invite submission', async () => {
    const user = userEvent.setup();
    mockClient.graphql
      .mockResolvedValueOnce({ data: { listWaiters: [] } })
      .mockImplementation(() => new Promise(() => {})); // keeps the invite running

    render(<WaitersPage />);
    await screen.findByText('No waiters found.');

    const input = screen.getByPlaceholderText('Input email of new waiter');
    await user.type(input, 'test@test.com');
    await user.click(screen.getByRole('button', { name: 'Invite' }));

    const button = await screen.findByRole('button', { name: 'Inviting...' });
    expect(button).toBeDisabled();
    expect(input).toBeDisabled();
  });

  it('does not fetch waiters when not authenticated', () => {
    mockUseAuthenticator.mockReturnValueOnce({ authStatus: 'unauthenticated' });
    render(<WaitersPage />);
    expect(mockClient.graphql).not.toHaveBeenCalled();
  });
});
