import { useState, useCallback, useEffect, useRef } from 'react';
import { InvoiceService } from '../services/invoiceService';
import { Invoice, InvoiceStatusFilter } from '../types/invoices';

const PAGE_SIZE = 30;

export function useInvoices() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [statusFilter, setStatusFilterState] = useState<InvoiceStatusFilter>('all');
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [totalCount, setTotalCount] = useState<number | null>(null);

  const pageRef = useRef(0);
  const inFlightRef = useRef(false);
  const requestSeqRef = useRef(0);
  const statusRef = useRef<InvoiceStatusFilter>('all');

  const fetchInvoices = useCallback(
    async (mode: 'initial' | 'refresh' | 'more', targetStatus: InvoiceStatusFilter = statusRef.current) => {
      if (mode === 'more' && inFlightRef.current) return;

      const seq = ++requestSeqRef.current;
      inFlightRef.current = true;
      setError(null);

      if (mode === 'initial') {
        setInitialLoading(true);
      } else if (mode === 'refresh') {
        setRefreshing(true);
      } else {
        setLoadingMore(true);
      }

      const nextPage = mode === 'more' ? pageRef.current : 0;

      try {
        const result = await InvoiceService.getInvoicesPage(nextPage, PAGE_SIZE, {
          status: targetStatus,
        });

        if (seq !== requestSeqRef.current) return;

        const rows = result.invoices;
        setTotalCount(result.totalCount);
        setHasMore(rows.length >= PAGE_SIZE);

        if (mode === 'more') {
          setInvoices((prev) => {
            const seen = new Set(prev.map((item) => item.id));
            const uniqueNext = rows.filter((item) => !seen.has(item.id));
            return [...prev, ...uniqueNext];
          });
          pageRef.current = nextPage + 1;
        } else {
          setInvoices(rows);
          pageRef.current = 1;
        }
      } catch (err: any) {
        if (seq !== requestSeqRef.current) return;
        setError(err?.message || 'Failed to load invoices. Please try again.');
      } finally {
        if (seq === requestSeqRef.current) {
          inFlightRef.current = false;
          setInitialLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    void fetchInvoices('initial', 'all');
  }, [fetchInvoices]);

  const setStatusFilter = useCallback(
    (nextStatus: InvoiceStatusFilter) => {
      if (nextStatus === statusRef.current) return;
      statusRef.current = nextStatus;
      setStatusFilterState(nextStatus);
      pageRef.current = 0;
      setHasMore(true);
      void fetchInvoices('initial', nextStatus);
    },
    [fetchInvoices],
  );

  const refresh = useCallback(() => {
    void fetchInvoices(invoices.length > 0 ? 'refresh' : 'initial', statusRef.current);
  }, [fetchInvoices, invoices.length]);

  const loadMore = useCallback(() => {
    if (!hasMore || initialLoading || loadingMore) return;
    void fetchInvoices('more', statusRef.current);
  }, [fetchInvoices, hasMore, initialLoading, loadingMore]);

  return {
    invoices,
    statusFilter,
    setStatusFilter,
    loading: initialLoading || refreshing || loadingMore,
    initialLoading,
    refreshing,
    loadingMore,
    error,
    hasMore,
    totalCount,
    refresh,
    loadMore,
  };
}
