// API types - mirror server/app/schemas.py.
// Money amounts are Decimal on the server and arrive as strings (e.g. "25.50").
// Timestamps are naive UTC strings without a timezone suffix; parse them with parseServerDate.

export interface Member {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  created_at: string;
}

export interface MemberCreate {
  name: string;
  email?: string | null;
  phone?: string | null;
}

export interface EntryResponse {
  id: number;
  member_id: number;
  member_name: string;
  timestamp: string;
  notes: string | null;
  message: string;
}

export interface PaymentResponse {
  id: number;
  member_id: number;
  member_name: string;
  amount: string;
  timestamp: string;
  notes: string | null;
  message: string;
}

export interface VoidResponse {
  id: number;
  voided_at: string;
  message: string;
}

export interface TodayEntry {
  id: number;
  member_id: number;
  member_name: string;
  timestamp: string;
  notes: string | null;
}

export interface TodayPayment extends TodayEntry {
  amount: string;
}

export interface TodayResponse {
  date: string;
  entries: TodayEntry[];
  payments: TodayPayment[];
  total_amount: string;
}

export interface AuthStatus {
  authenticated: boolean;
}
