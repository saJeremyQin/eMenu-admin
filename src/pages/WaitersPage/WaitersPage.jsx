import React, { useEffect, useState } from 'react';
import styles from './WaitersPage.module.scss';
import { generateClient } from 'aws-amplify/api';
import { useAuthenticator } from '@aws-amplify/ui-react';
import { readError } from '../../lib/graphqlError';

const client = generateClient();

const fetchWaiters = async () => {
	const query = /* GraphQL */ `
		query ListWaiters {
			listWaiters {
				id
				email
				status
				createdAt
				inviteSentAt
				inviteExpiresAt
			}
		}
	`;
	const resp = await client.graphql({ query });
	return resp?.data?.listWaiters || [];
};

const inviteWaiter = (email, confirmReinvite = false) => client.graphql({
	query: /* GraphQL */ `
		mutation InviteWaiter($email: String!, $confirmReinvite: Boolean) {
			inviteWaiter(email: $email, confirmReinvite: $confirmReinvite) {
				id
				email
				status
			}
		}
	`,
	variables: { email, confirmReinvite },
});

const resendWaiterInvite = (id) => client.graphql({
	query: /* GraphQL */ `
		mutation ResendWaiterInvite($id: ID!) {
			resendWaiterInvite(id: $id) {
				id
				status
			}
		}
	`,
	variables: { id },
});

const deleteWaiter = (id) => client.graphql({
	query: /* GraphQL */ `
		mutation DeleteWaiter($id: ID!) {
			deleteWaiter(id: $id)
		}
	`,
	variables: { id },
});

const formatDate = (iso) => (iso ? new Date(iso).toLocaleString() : '-');

function statusOf(w) {
	if (w.status === 'ACTIVE') return { label: 'Active', className: styles.statusActive };
	if (w.inviteExpiresAt && new Date(w.inviteExpiresAt) < new Date()) {
		return { label: 'Invite expired', className: styles.statusExpired };
	}
	return { label: 'Invited', className: styles.statusInvited };
}

const WaitersPage = () => {
	const [waiters, setWaiters] = useState([]);
	const [loading, setLoading] = useState(false);
	const [inviteEmail, setInviteEmail] = useState('');
	const [inviteLoading, setInviteLoading] = useState(false);
	const [busyId, setBusyId] = useState(null); // the row whose action is running
	const [message, setMessage] = useState(null); // { text, isError }
	const { authStatus } = useAuthenticator(context => [context.authStatus]);
	const isAuthenticated = authStatus === 'authenticated';

	const loadWaiters = async () => {
		setLoading(true);
		try {
			setWaiters(await fetchWaiters());
		} catch (e) {
			setMessage({ text: `Couldn't load waiters: ${readError(e).message}`, isError: true });
		}
		setLoading(false);
	};

	useEffect(() => {
		if (isAuthenticated) {
			loadWaiters();
		}
	}, [isAuthenticated]);

	const handleInvite = async (e) => {
		e.preventDefault();
		const email = inviteEmail.trim();
		if (!email) return;
		setInviteLoading(true);
		setMessage(null);
		try {
			try {
				await inviteWaiter(email);
			} catch (err) {
				const { code, message: removedAt } = readError(err);
				if (code !== 'WAITER_PREVIOUSLY_REMOVED') throw err;
				// Removed (or their invite cancelled) before: the owner decides.
				const ok = window.confirm(
					`${email} was removed from your restaurant on ${formatDate(removedAt)}. Invite them again?`
				);
				if (!ok) {
					setMessage({ text: 'Invite not sent.', isError: false });
					return;
				}
				await inviteWaiter(email, true);
			}
			setMessage({ text: `Invite sent to ${email}`, isError: false });
			setInviteEmail('');
			await loadWaiters();
		} catch (err) {
			const { code, message: text } = readError(err);
			// The invite was saved even though the email failed: show it in the list.
			if (code === 'INVITE_EMAIL_FAILED') await loadWaiters();
			setMessage({ text, isError: true });
		} finally {
			setInviteLoading(false);
		}
	};

	const handleResend = async (w) => {
		setBusyId(w.id);
		setMessage(null);
		try {
			await resendWaiterInvite(w.id);
			setMessage({ text: `A new invite link was sent to ${w.email}`, isError: false });
			await loadWaiters();
		} catch (err) {
			const { code, message: text } = readError(err);
			if (code === 'INVITE_EMAIL_FAILED') await loadWaiters();
			setMessage({ text, isError: true });
		} finally {
			setBusyId(null);
		}
	};

	const handleDelete = async (w) => {
		const question = w.status === 'ACTIVE'
			? `Remove ${w.email}? They will be signed out and can't sign in to eMenu again unless you invite them again.`
			: `Cancel the invite for ${w.email}? The link in their email will stop working.`;
		if (!window.confirm(question)) return;
		setBusyId(w.id);
		setMessage(null);
		try {
			await deleteWaiter(w.id);
			setMessage({
				text: w.status === 'ACTIVE' ? `${w.email} was removed` : `The invite for ${w.email} was cancelled`,
				isError: false,
			});
			await loadWaiters();
		} catch (err) {
			setMessage({ text: readError(err).message, isError: true });
		} finally {
			setBusyId(null);
		}
	};

	return (
		<div className={styles.waitersPage}>
			<h2>Waiters</h2>
			<table className={styles.waitersTable}>
				<thead>
					<tr>
						<th>Email</th>
						<th>Invited</th>
						<th>Status</th>
						<th>Actions</th>
					</tr>
				</thead>
				<tbody>
					{loading ? (
						<tr><td colSpan={4}>Loading...</td></tr>
					) : waiters.length === 0 ? (
						<tr><td colSpan={4}>No waiters found.</td></tr>
					) : (
						waiters.map(w => {
							const status = statusOf(w);
							const busy = busyId === w.id;
							return (
								<tr key={w.id}>
									<td>{w.email}</td>
									<td>{formatDate(w.inviteSentAt || w.createdAt)}</td>
									<td><span className={status.className}>{status.label}</span></td>
									<td>
										<div className={styles.actions}>
											{w.status !== 'ACTIVE' && (
												<button
													type="button"
													className={styles.resendButton}
													onClick={() => handleResend(w)}
													disabled={busy || busyId !== null}
													aria-label={`Resend invite to ${w.email}`}
												>
													Resend invite
												</button>
											)}
											<button
												type="button"
												className={styles.deleteButton}
												onClick={() => handleDelete(w)}
												disabled={busy || busyId !== null}
												aria-label={`${w.status === 'ACTIVE' ? 'Remove' : 'Cancel invite for'} ${w.email}`}
											>
												{w.status === 'ACTIVE' ? 'Remove' : 'Cancel invite'}
											</button>
										</div>
									</td>
								</tr>
							);
						})
					)}
				</tbody>
			</table>
			<div className={styles.inviteSection}>
				<form onSubmit={handleInvite} className={styles.inviteForm}>
					<input
						type="email"
						placeholder="Input email of new waiter"
						value={inviteEmail}
						onChange={e => setInviteEmail(e.target.value)}
						disabled={inviteLoading}
						required
						className={styles.inviteInput}
					/>
					<button type="submit" disabled={inviteLoading || !inviteEmail} className={styles.inviteButton}>
						{inviteLoading ? 'Inviting...' : 'Invite'}
					</button>
				</form>
				<p className={styles.hint}>Invite links work for 3 days. You can resend an invite every 15 minutes, up to 3 times.</p>
				{message && (
					<div className={message.isError ? styles.errorMsg : styles.inviteMsg} role={message.isError ? 'alert' : 'status'}>
						{message.text}
					</div>
				)}
			</div>
		</div>
	);
};

export default WaitersPage;
