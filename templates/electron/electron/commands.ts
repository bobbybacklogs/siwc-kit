import type { Command } from './bridge';

export function parseCommand(value: unknown): Command {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid command.');
  const v = value as Record<string, unknown>;
  const text = (field: string, max: number) => {
    const item = v[field];
    if (typeof item !== 'string' || !item.trim() || item.length > max) throw new Error(`Invalid ${field}.`);
    return item;
  };
  switch (v.action) {
    case 'state': case 'signIn': case 'addAccount': case 'enableSharing':
    case 'disconnect': case 'cancelSignIn': case 'cancel': case 'usage': case 'models':
      return { action: v.action };
    case 'select': case 'reconnect': return { action: v.action, profileId: text('profileId', 100) };
    case 'ask': return { action: 'ask', model: text('model', 200), input: text('input', 32_000) };
    default: throw new Error('Unknown command.');
  }
}

export function isTrustedSender(
  sender: { isMainWindow: boolean; isMainFrame: boolean; url: string }, expectedURL: string,
): boolean {
  return sender.isMainWindow && sender.isMainFrame && sender.url === expectedURL;
}
