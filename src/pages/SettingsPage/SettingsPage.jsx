import React, { useEffect, useState } from 'react';
import styles from './SettingsPage.module.scss';
import { generateClient } from 'aws-amplify/api';
import { useAuthenticator } from '@aws-amplify/ui-react';
import { readError } from '../../lib/graphqlError';
import { PAPER_WIDTHS, validatePrinterForm } from '../../lib/printer';

const client = generateClient();

const PRINTER_FIELDS = 'printer { host port paperWidth }';

const fetchPrinter = async () => {
	const query = /* GraphQL */ `
		query GetRestaurantPrinter {
			getRestaurant {
				id
				${PRINTER_FIELDS}
			}
		}
	`;
	const resp = await client.graphql({ query });
	return resp?.data?.getRestaurant?.printer || null;
};

const savePrinter = async (input) => {
	const resp = await client.graphql({
		query: /* GraphQL */ `
			mutation UpdatePrinterSettings($input: PrinterSettingsInput!) {
				updatePrinterSettings(input: $input) {
					id
					${PRINTER_FIELDS}
				}
			}
		`,
		variables: { input },
	});
	return resp?.data?.updatePrinterSettings?.printer || null;
};

const toForm = (printer) => ({
	host: printer?.host || '',
	port: String(printer?.port ?? 9100),
	paperWidth: printer?.paperWidth ?? 80,
});

const SettingsPage = () => {
	const [form, setForm] = useState(toForm(null));
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);
	const [message, setMessage] = useState(null); // { text, isError }
	const { authStatus } = useAuthenticator(context => [context.authStatus]);
	const isAuthenticated = authStatus === 'authenticated';

	useEffect(() => {
		if (!isAuthenticated) return;
		const load = async () => {
			setLoading(true);
			try {
				setForm(toForm(await fetchPrinter()));
			} catch (e) {
				setMessage({ text: `Couldn't load printer settings: ${readError(e).message}`, isError: true });
			}
			setLoading(false);
		};
		load();
	}, [isAuthenticated]);

	const handleChange = (e) => {
		const { name, value } = e.target;
		setForm((f) => ({ ...f, [name]: name === 'paperWidth' ? Number(value) : value }));
	};

	const handleSubmit = async (e) => {
		e.preventDefault();
		const problem = validatePrinterForm(form);
		if (problem) {
			setMessage({ text: problem, isError: true });
			return;
		}
		setSaving(true);
		setMessage(null);
		try {
			const saved = await savePrinter({
				host: form.host.trim() || null, // empty = no printer
				port: Number(form.port),
				paperWidth: form.paperWidth,
			});
			setForm(toForm(saved));
			setMessage({
				text: saved?.host ? 'Printer settings saved.' : 'Saved. No printer is set, so tickets will not print.',
				isError: false,
			});
		} catch (err) {
			setMessage({ text: readError(err).message, isError: true });
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className={styles.settingsPage}>
			<h1>Settings</h1>

			<section className={styles.card} aria-labelledby="printer-heading">
				<h2 id="printer-heading">Kitchen printer</h2>
				<p className={styles.hint}>
					Your waiters' apps print kitchen tickets straight to this printer over the restaurant's Wi-Fi.
				</p>

				{loading ? (
					<p>Loading...</p>
				) : (
					<form onSubmit={handleSubmit} className={styles.form} noValidate>
						<div className={styles.field}>
							<label htmlFor="printerHost">Printer IP address</label>
							<input
								id="printerHost"
								name="host"
								type="text"
								inputMode="decimal"
								autoComplete="off"
								placeholder="192.168.1.50"
								value={form.host}
								onChange={handleChange}
							/>
							<span className={styles.fieldHint}>Leave empty if you don't have a printer yet.</span>
						</div>

						<div className={styles.field}>
							<label htmlFor="printerPort">Port</label>
							<input
								id="printerPort"
								name="port"
								type="text"
								inputMode="numeric"
								autoComplete="off"
								className={styles.portInput}
								value={form.port}
								onChange={handleChange}
							/>
							<span className={styles.fieldHint}>Usually 9100.</span>
						</div>

						<fieldset className={styles.field}>
							<legend>Paper width</legend>
							<div className={styles.radios}>
								{PAPER_WIDTHS.map((w) => (
									<label key={w} className={styles.radio}>
										<input
											type="radio"
											name="paperWidth"
											value={w}
											checked={form.paperWidth === w}
											onChange={handleChange}
										/>
										{w} mm
									</label>
								))}
							</div>
						</fieldset>

						<div className={styles.tips}>
							<p><strong>Give the printer a fixed IP address.</strong> Reserve it on your router (often called DHCP reservation), so the address doesn't change after a restart.</p>
							<p><strong>To find the IP,</strong> print a self-test page: on most printers, hold the FEED button while switching the printer on.</p>
							<p>You can print a test ticket from the Settings screen of the waiter app.</p>
						</div>

						<button type="submit" disabled={saving} className={styles.saveButton}>
							{saving ? 'Saving...' : 'Save'}
						</button>
					</form>
				)}

				{message && (
					<div className={message.isError ? styles.errorMsg : styles.successMsg} role={message.isError ? 'alert' : 'status'}>
						{message.text}
					</div>
				)}
			</section>
		</div>
	);
};

export default SettingsPage;
