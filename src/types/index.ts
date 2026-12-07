export type Language = 'id' | 'en';

export type TradingStyle = 'Swing Trade' | 'Intraday' | 'Scalping';

export type AccountCurrency = 'USD' | 'CENT' | 'IDR';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  username: string;
  tradingStyle: TradingStyle;
  isAgreedTamak: boolean;
  isAgreedFillaRichest: boolean;
  avatarUrl?: string;
  bio?: string;
  initialBalance?: number;
  accountCurrency?: AccountCurrency;
  createdAt?: string;
}

export interface TradeLog {
  id: string;
  pair: string;
  type: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice: number;
  lotSize: number;
  pnl: number;
  rrRatio: number;
  strategy: string;
  notes: string;
  screenshotUrl?: string;
  date: string; // ISO string
}

export interface GroupMemberDetail {
  id: string;
  username: string;
  fullName: string;
  avatarUrl?: string;
  role: 'admin' | 'member';
  joinedAt?: string;
}

export interface TradingGroup {
  id: string;
  name: string;
  code: string;
  description: string;
  membersCount: number;
  totalPnl: number;
  winRate: number;
  isJoined?: boolean;
  createdBy?: string; // User ID of the creator/admin
  members?: GroupMemberDetail[];
}

export interface GroupMember {
  id: string;
  groupId: string;
  userId: string;
  joinedAt: string;
}

export interface LeaderboardEntry {
  id?: string;
  rank: number;
  username: string;
  fullName?: string;
  avatarUrl?: string;
  tradingStyle: TradingStyle;
  bio?: string;
  returnPercentage?: number;
  winRate: number;
  totalTrades: number;
  totalPnl: number;
  accountCurrency?: AccountCurrency;
  isFriend?: boolean;
  isMe?: boolean;
  groupIds?: string[]; // groups this user belongs to
}

export interface Friendship {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: 'pending' | 'accepted';
}

export function isCreatorUser(username?: string): boolean {
  if (!username) return false;
  const cleanName = username.toLowerCase().replace(/[^a-z0-9]/g, '');
  return cleanName === 'khuzaimafilla';
}

export function formatCurrencyAmount(
  amount: number,
  currency: AccountCurrency = 'USD'
): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const sign = safeAmount < 0 ? '-' : '';
  const absAmount = Math.abs(safeAmount);
  if (currency === 'IDR') {
    return `${sign}Rp ${Math.round(absAmount).toLocaleString('id-ID')}`;
  }
  if (currency === 'CENT') {
    // Amount is already in USc (cent), just format with USc label
    return `${sign}${absAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USc`;
  }
  return `${sign}$${absAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
