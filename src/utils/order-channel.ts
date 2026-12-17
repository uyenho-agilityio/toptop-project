import type { OrderChannel } from '@/constants';

// The known Order Channel values of a TikTok Shop file, compared ignoring case and spaces.
const CHANNEL_OF_TEXT: Record<string, OrderChannel> = {
  'product cards': 'product_cards',
  live: 'live',
};

// The channel of an order from its file's Order Channel text. A blank or unknown value
// gives null, which the UI shows as "Không rõ".
export const orderChannelOf = (text: string | null): OrderChannel | null =>
  CHANNEL_OF_TEXT[(text ?? '').trim().toLowerCase()] ?? null;
