import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

function blockedUrlError(): Error {
  return new Error('download failed: blocked url');
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);

  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return true;
  }

  const [first, second] = parts;

  if (first === undefined || second === undefined) {
    return true;
  }

  return (
    first === 0 ||
    first === 10 ||
    first === 127 ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) ||
    first >= 224
  );
}

function isPrivateIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();

  if (lower === '::1' || lower === '::') {
    return true;
  }

  if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
    return true;
  }

  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/u.exec(lower);

  return mapped?.[1] ? isPrivateIpv4(mapped[1]) : false;
}

function isPrivateAddress(address: string): boolean {
  const version = isIP(address);

  if (version === 4) {
    return isPrivateIpv4(address);
  }

  if (version === 6) {
    return isPrivateIpv6(address);
  }

  return true;
}

/** Allow public http(s) hosts. Block loopback, RFC1918, link-local, and Docker service names. */
export async function assertPublicHttpUrl(raw: string): Promise<URL> {
  let url: URL;

  try {
    url = new URL(raw);
  } catch {
    throw blockedUrlError();
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw blockedUrlError();
  }

  const host = url.hostname.replaceAll('[', '').replaceAll(']', '').toLowerCase();

  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw blockedUrlError();
  }

  if (isIP(host) === 0 && !host.includes('.')) {
    throw blockedUrlError();
  }

  let addresses = [host];

  if (isIP(host) === 0) {
    const records = await lookup(host, { all: true });

    addresses = records.map((entry) => entry.address);
  }

  if (addresses.length === 0 || addresses.some((address) => isPrivateAddress(address))) {
    throw blockedUrlError();
  }

  return url;
}
