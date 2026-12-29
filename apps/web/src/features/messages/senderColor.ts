const SENDER_COLORS = [
  '#e57373',
  '#ba68c8',
  '#64b5f6',
  '#4db6ac',
  '#81c784',
  '#ffb74d',
  '#f06292',
  '#9575cd',
];

export function senderColor(senderId: string): string {
  let hash = 0;
  for (let index = 0; index < senderId.length; index += 1) {
    hash = (hash * 31 + senderId.charCodeAt(index)) % 2147483647;
  }

  return SENDER_COLORS[hash % SENDER_COLORS.length] as string;
}
