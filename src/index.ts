import { createChatGPT } from '../vendor/local/dist/index.js';
import type { ChatGPTClient, ChatGPTConfig } from '../vendor/local/dist/index.js';

export { CHATGPT_USAGE_URL, ChatGPTError } from '../vendor/local/dist/index.js';
export type {
  ChatGPTClient, ChatGPTConfig, ChatGPTModel, CredentialEncryption, LoginProfile,
  ResponseInputMessage, SessionError, SessionIdentity, SessionState, SignInOptions,
  StreamResponseOptions,
} from '../vendor/local/dist/index.js';

export type LocalChatGPTConfig = Omit<ChatGPTConfig, 'sendHostId' | 'redirectPort'> & {
  redirectPort?: number;
};

/** Create once in a trusted local process. Never instantiate in a browser. */
export function createLocalChatGPT(config: LocalChatGPTConfig): ChatGPTClient {
  return createChatGPT({ ...config, redirectPort: config.redirectPort ?? 0, sendHostId: true });
}
