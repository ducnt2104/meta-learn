import { getWasmSync } from '@/lib/wasmRuntime';
import type {
  CanonicalJoinMode,
  ChatMessageItem,
  ChatShareCard,
  RoomRole,
} from '@/types';

export type OptimisticDeliveryStatus = 'sending' | 'sent' | 'failed';

export interface OptimisticChatMessage extends ChatMessageItem {
  _deliveryStatus?: OptimisticDeliveryStatus;
  _errorCode?: string;
  _errorMessage?: string;
  _retryAfterSec?: number;
}

export function matchesExactDisbandName(input: string, targetName: string): boolean {
  return getWasmSync().matches_exact_disband_name_wasm(input, targetName);
}

export function normalizeJoinMode(mode?: string | null): CanonicalJoinMode {
  return getWasmSync().normalize_join_mode_wasm(mode || '') as CanonicalJoinMode;
}

export function joinModeLabel(mode?: string | null): string {
  return getWasmSync().join_mode_label_wasm(mode || '');
}

export function normalizeShareCardUrl(
  kind: string,
  id: string,
  rawUrl?: string | null
): string {
  return getWasmSync().normalize_share_card_url_wasm(kind, id, rawUrl || '');
}

export function parseChatShareDeepLink(searchParams: URLSearchParams): ChatShareCard | null {
  return JSON.parse(
    getWasmSync().parse_chat_share_deeplink_json(searchParams.toString())
  ) as ChatShareCard | null;
}

export function computeSlowModeRemainingSec(
  untilMs: number | null | undefined,
  nowMs = Date.now()
): number {
  if (typeof untilMs !== 'number' || !Number.isFinite(untilMs)) return 0;
  return getWasmSync().compute_slow_mode_remaining_wasm(untilMs, nowMs);
}

export function formatChatErrorMessage(
  code?: string | null,
  fallback?: string | null,
  retryAfterSec?: number
): string {
  return getWasmSync().format_chat_error_wasm(
    code || '',
    fallback || '',
    typeof retryAfterSec === 'number' && Number.isFinite(retryAfterSec) ? retryAfterSec : 0
  );
}

export function getMessageClientId(
  msg: Pick<ChatMessageItem, 'clientMsgId' | 'client_msg_id'>
): string {
  return (msg.clientMsgId || msg.client_msg_id || '').trim();
}

export function appendOptimisticMessage(
  list: OptimisticChatMessage[],
  optimistic: OptimisticChatMessage
): OptimisticChatMessage[] {
  return JSON.parse(
    getWasmSync().reconcile_chat_messages_json(
      'append',
      JSON.stringify(list),
      JSON.stringify(optimistic)
    )
  ) as OptimisticChatMessage[];
}

export function reconcileAckedMessage(
  list: OptimisticChatMessage[],
  clientMsgId: string,
  ack: {
    id?: string;
    createdAtMs?: number;
    message?: ChatMessageItem;
  }
): OptimisticChatMessage[] {
  return JSON.parse(
    getWasmSync().reconcile_chat_messages_json(
      'ack',
      JSON.stringify(list),
      JSON.stringify({ clientMsgId, ack })
    )
  ) as OptimisticChatMessage[];
}

export function reconcileIncomingMessage(
  list: OptimisticChatMessage[],
  incoming: ChatMessageItem
): OptimisticChatMessage[] {
  return JSON.parse(
    getWasmSync().reconcile_chat_messages_json(
      'incoming',
      JSON.stringify(list),
      JSON.stringify(incoming)
    )
  ) as OptimisticChatMessage[];
}

export function markMessageFailed(
  list: OptimisticChatMessage[],
  clientMsgId: string,
  failure: { code?: string; message?: string; retryAfterSec?: number }
): OptimisticChatMessage[] {
  return JSON.parse(
    getWasmSync().reconcile_chat_messages_json(
      'fail',
      JSON.stringify(list),
      JSON.stringify({ clientMsgId, failure })
    )
  ) as OptimisticChatMessage[];
}

export function prepareRetryMessage(
  list: OptimisticChatMessage[],
  clientMsgId: string
): OptimisticChatMessage[] {
  return JSON.parse(
    getWasmSync().reconcile_chat_messages_json('retry', JSON.stringify(list), clientMsgId)
  ) as OptimisticChatMessage[];
}

export function canModerateTarget(
  actorRole: RoomRole | 'ADMIN' | string | null | undefined,
  targetRole: RoomRole | string,
  isSelf: boolean
): boolean {
  return getWasmSync().can_moderate_target_wasm(actorRole || '', targetRole || '', isSelf);
}

export interface ResolvedSticker {
  id: string;
  packId: string;
  packName: string;
  glyph: string;
  label: string;
  bg: string;
  accent: string;
}

export function buildPhase2PackStickers(packId: string): ResolvedSticker[] {
  const out: ResolvedSticker[] = [];
  for (let idx = 1; idx <= 6; idx += 1) {
    const resolved = resolveStickerDisplay(`${packId}:${idx}`);
    if (resolved) out.push(resolved);
  }
  return out;
}

export function resolveStickerDisplay(stickerId?: string | null): ResolvedSticker | null {
  return JSON.parse(
    getWasmSync().resolve_sticker_display_json(stickerId || '')
  ) as ResolvedSticker | null;
}
