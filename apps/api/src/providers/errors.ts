/** Thrown when a real provider implementation is selected but not built yet. Fails fast at boot. */
export class ProviderNotImplementedError extends Error {
  constructor(provider: string, plannedMilestone: string) {
    super(
      `Provider "${provider}" is not implemented yet (planned in ${plannedMilestone}). ` +
        `Use the mock provider until then.`,
    );
    this.name = 'ProviderNotImplementedError';
  }
}

/** A provider call failed (network, quota, bad response). `retryable` guides callers/jobs. */
export class ProviderError extends Error {
  constructor(
    public readonly provider: string,
    message: string,
    public readonly retryable: boolean,
    options?: { cause?: unknown },
  ) {
    super(`[${provider}] ${message}`, options);
    this.name = 'ProviderError';
  }
}
