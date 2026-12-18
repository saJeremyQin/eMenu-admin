// Printer settings rules, the same as the backend's (eMenu-backend utils/printer.js).
// Checked in the browser first so mistakes show before saving; the backend still checks everything.

const OCTET = '(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const IPV4 = new RegExp(`^${OCTET}(\\.${OCTET}){3}$`);

export const PAPER_WIDTHS = [80, 58];

/** Returns an error message, or null when the form can be saved. An empty host means no printer. */
export function validatePrinterForm({ host, port }) {
  const trimmed = host.trim();
  if (trimmed && !IPV4.test(trimmed)) {
    return "Enter the printer's IPv4 address, like 192.168.1.50.";
  }
  const portNumber = Number(port);
  if (!/^\d+$/.test(port.trim()) || portNumber < 1 || portNumber > 65535) {
    return 'The port must be a whole number from 1 to 65535 (usually 9100).';
  }
  return null;
}
