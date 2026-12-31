import type { NetworkInterfaceInfo } from 'node:os';
import { expect, it } from 'vitest';
import { lanAddresses } from './lan';

const v4 = (address: string, internal = false) =>
  ({ address, family: 'IPv4', internal }) as NetworkInterfaceInfo;

it('gives the addresses a phone in the same Wi-Fi can reach, not those of virtual machines', () => {
  expect(
    lanAddresses({
      'Loopback Pseudo-Interface 1': [v4('127.0.0.1', true)],
      'vEthernet (WSL (Hyper-V firewall))': [v4('172.28.0.1')],
      'VirtualBox Host-Only Network': [v4('192.168.56.1')],
      docker0: [v4('172.17.0.1')],
      'Local Area Connection': [v4('169.254.10.2')],
      'Wi-Fi': [
        { address: 'fe80::1', family: 'IPv6', internal: false } as NetworkInterfaceInfo,
        v4('192.168.1.5'),
      ],
      Ethernet: [v4('10.0.0.7')],
    }),
  ).toEqual(['192.168.1.5', '10.0.0.7']);
});
it('puts the usual address of a home network first, a VPN last', () => {
  expect(lanAddresses({ tun0: [v4('10.8.0.2')], 'Wi-Fi': [v4('192.168.1.5')] })).toEqual([
    '192.168.1.5',
    '10.8.0.2',
  ]);
});
