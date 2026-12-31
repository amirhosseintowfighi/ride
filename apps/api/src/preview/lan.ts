import type { NetworkInterfaceInfo } from 'node:os';

const VIRTUAL = /vethernet|wsl|hyper-v|virtualbox|vmware|docker|^br-|^veth|loopback/i;

/** Addresses of this computer that a phone in the same network can reach, the likeliest first. */
export function lanAddresses(all: NodeJS.Dict<NetworkInterfaceInfo[]>): string[] {
  const home = (a: string) => (a.startsWith('192.168.') ? 0 : 1);
  return Object.entries(all)
    .filter(([name]) => !VIRTUAL.test(name))
    .flatMap(([, found]) => found ?? [])
    .filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
    .map((i) => i.address)
    .sort((a, b) => home(a) - home(b));
}
