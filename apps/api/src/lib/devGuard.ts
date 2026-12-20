/**
 * Boot-time guard for anything that must never run in production (dev OTP endpoint, mock SMS).
 * Called from constructors/plugin registration so violations stop the process at startup,
 * never at request time.
 */
export class DevOnlyInProductionError extends Error {
  constructor(component: string) {
    super(`${component} is development-only and refuses to start with NODE_ENV=production`);
    this.name = 'DevOnlyInProductionError';
  }
}

export function assertNotProduction(component: string, nodeEnv: string | undefined): void {
  if (nodeEnv === 'production') throw new DevOnlyInProductionError(component);
}
