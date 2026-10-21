import type { ChatGPTModel, LoginProfile, SessionError, SessionState } from '@cass/siwc-kit';

export interface State {
  appName: string;
  session: SessionState;
  profiles: LoginProfile[];
  models: ChatGPTModel[];
}
export type Command =
  | { action: 'state' | 'signIn' | 'addAccount' | 'enableSharing' | 'disconnect' | 'cancelSignIn' | 'cancel' | 'usage' | 'models' }
  | { action: 'select' | 'reconnect'; profileId: string }
  | { action: 'ask'; model: string; input: string };
export type Reply = { ok: true; state?: State; text?: string } | { ok: false; error: SessionError };
export interface Bridge { run(command: Command): Promise<Reply> }
