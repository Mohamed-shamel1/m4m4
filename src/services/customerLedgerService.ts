import { db, type M4m4Database } from '../db/database';
import type { Order } from '../db/types';
import { roundMoney } from './timerBillingService';

export interface CustomerSuggestion {
  customerName: string;
  customerPhone: string;
  visitsCount: number;
}

export interface CustomerSummary {
  key: string;
  customerName: string;
  customerPhone: string;
  visitsCount: number;
  totalSpent: number;
  favoriteBarber: string | null;
  unpaidCreditTotal: number;
  creditOrderIds: number[];
  lastVisitAt: number;
}

function normalizeCustomerKey(name: string, phone: string): string {
  const cleanPhone = phone.replace(/\s+/g, '');
  if (cleanPhone.length > 0) {
    return `phone:${cleanPhone}`;
  }
  const cleanName = name.trim().toLowerCase();
  return `name:${cleanName || 'عميل نقدي'}`;
}

/**
 * Derives customer profiles, favorite barber, total spent, and unpaid credit balances from orders.
 */
export function buildCustomerSummaries(orders: Order[]): CustomerSummary[] {
  const map = new Map<
    string,
    {
      key: string;
      customerName: string;
      customerPhone: string;
      visitsCount: number;
      totalSpent: number;
      barberCounts: Map<string, number>;
      unpaidCreditTotal: number;
      creditOrderIds: number[];
      lastVisitAt: number;
    }
  >();

  for (const order of orders) {
    const rawName = order.customerName?.trim() || 'عميل غير مسجل';
    const rawPhone = order.customerPhone?.trim() || '';
    const isAnonymousWalkIn =
      (rawName === 'زبون نقدي طيار' || rawName === 'عميل غير مسجل') &&
      rawPhone.length === 0 &&
      order.paymentMethod !== 'credit';
    if (isAnonymousWalkIn) {
      continue;
    }

    const key = normalizeCustomerKey(rawName, rawPhone);

    let rec = map.get(key);
    if (!rec) {
      rec = {
        key,
        customerName: rawName,
        customerPhone: rawPhone,
        visitsCount: 0,
        totalSpent: 0,
        barberCounts: new Map(),
        unpaidCreditTotal: 0,
        creditOrderIds: [],
        lastVisitAt: order.closedAt,
      };
      map.set(key, rec);
    }

    if (order.closedAt >= rec.lastVisitAt) {
      rec.lastVisitAt = order.closedAt;
      if (rawName && rawName !== 'زبون نقدي طيار') {
        rec.customerName = rawName;
      }
      if (rawPhone) {
        rec.customerPhone = rawPhone;
      }
    }

    rec.visitsCount += 1;
    rec.totalSpent += order.finalPaid;

    if (order.paymentMethod === 'credit' && order.id !== undefined) {
      rec.unpaidCreditTotal += order.finalPaid;
      rec.creditOrderIds.push(order.id);
    }

    for (const item of order.itemsSnapshot?.items ?? []) {
      if (item.category === 'barber' && item.barberName) {
        rec.barberCounts.set(
          item.barberName,
          (rec.barberCounts.get(item.barberName) ?? 0) + item.qty,
        );
      }
    }
  }

  const summaries: CustomerSummary[] = [];
  for (const rec of map.values()) {
    let favoriteBarber: string | null = null;
    let bestCount = 0;
    for (const [bName, cnt] of rec.barberCounts.entries()) {
      if (cnt > bestCount) {
        bestCount = cnt;
        favoriteBarber = bName;
      }
    }

    summaries.push({
      key: rec.key,
      customerName: rec.customerName,
      customerPhone: rec.customerPhone,
      visitsCount: rec.visitsCount,
      totalSpent: roundMoney(rec.totalSpent),
      favoriteBarber,
      unpaidCreditTotal: roundMoney(rec.unpaidCreditTotal),
      creditOrderIds: rec.creditOrderIds,
      lastVisitAt: rec.lastVisitAt,
    });
  }

  return summaries.sort((a, b) => {
    if (b.unpaidCreditTotal !== a.unpaidCreditTotal) {
      return b.unpaidCreditTotal - a.unpaidCreditTotal;
    }
    return b.lastVisitAt - a.lastVisitAt;
  });
}

/**
 * Queries all orders and returns summarized customer cards.
 */
export async function getCustomerSummaries(
  database: M4m4Database = db,
): Promise<CustomerSummary[]> {
  const orders = await database.orders.toArray();
  return buildCustomerSummaries(orders);
}

/**
 * Returns unique named/phone past customers sorted by visit frequency descending.
 */
export async function getCustomerSuggestions(
  database: M4m4Database = db,
): Promise<CustomerSuggestion[]> {
  const summaries = await getCustomerSummaries(database);
  return summaries
    .filter((s) => {
      if (!s.customerName || s.customerName === 'زبون نقدي طيار') return false;
      // Exclude generic auto-generated PS labels unless they have a phone number
      if (s.customerName.startsWith('زبون ') && !s.customerPhone) return false;
      return true;
    })
    .sort((a, b) => {
      if (b.visitsCount !== a.visitsCount) {
        return b.visitsCount - a.visitsCount;
      }
      return b.lastVisitAt - a.lastVisitAt;
    })
    .map((s) => ({
      customerName: s.customerName,
      customerPhone: s.customerPhone,
      visitsCount: s.visitsCount,
    }));
}

/**
 * Matches customers by name or phone (including last-4-digits search),
 * returning the top frequent named customers when query is empty.
 */
export function filterCustomerSuggestions(
  suggestions: CustomerSuggestion[],
  query: string,
  limit = 5,
): CustomerSuggestion[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return suggestions.slice(0, limit);
  }

  const queryDigits = trimmed.replace(/\D/g, '');
  return suggestions
    .filter((s) => {
      const nameMatch = s.customerName.toLowerCase().includes(trimmed);
      if (nameMatch) return true;
      if (queryDigits.length === 0) return false;
      const phoneDigits = s.customerPhone.replace(/\D/g, '');
      return (
        phoneDigits.endsWith(queryDigits) || phoneDigits.includes(queryDigits)
      );
    })
    .slice(0, limit);
}

/**
 * Settles unpaid credit order(s) to 'cash' or 'wallet' with today's timestamp
 * so today's drawer / wallet totals accurately reflect the collected debt.
 */
export async function settleCustomerCredit(
  orderIds: number[],
  paymentMethod: 'cash' | 'wallet',
  database: M4m4Database = db,
): Promise<{ settledCount: number; settledAmount: number }> {
  if (orderIds.length === 0) {
    return { settledCount: 0, settledAmount: 0 };
  }

  return database.transaction('rw', database.orders, async () => {
    const now = Date.now();
    let settledCount = 0;
    let settledAmount = 0;

    for (const id of orderIds) {
      const order = await database.orders.get(id);
      if (order && order.paymentMethod === 'credit') {
        await database.orders.update(id, {
          paymentMethod,
          closedAt: now,
        });
        settledCount += 1;
        settledAmount += order.finalPaid;
      }
    }

    return {
      settledCount,
      settledAmount: roundMoney(settledAmount),
    };
  });
}
