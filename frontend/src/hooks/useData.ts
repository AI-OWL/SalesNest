'use client';

import {
  useInfiniteQuery,
  useQuery,
  type QueryKey,
  type InfiniteData,
} from '@tanstack/react-query';
import { useEffect } from 'react';

type PaginationStrategy = 'cursor' | 'offset';

type PaginationConfig = {
  pageSize: number;
  strategy: PaginationStrategy;
};

type FetchPageResult<T> = {
  data: T[];
  nextCursor?: string | null;
  hasNext?: boolean;
};

export interface UseDataOptions<T> {
  queryKey: QueryKey;
  fetchFn: () => Promise<T>;
  staleTime?: number;
  cacheTime?: number;
  onSuccess?: (data: T) => void;
  onError?: (err: Error) => void;
  retryCount?: number;
  retryDelay?: number;
  backgroundRefresh?: boolean;
  pagination?: PaginationConfig;
  fetchPageFn?: (args: { pageParam?: string | number | null; pageSize: number }) => Promise<FetchPageResult<T>>;
}

export function useData<T>(options: UseDataOptions<T>) {
  const {
    queryKey,
    fetchFn,
    staleTime = 30_000,
    cacheTime = 300_000,
    onSuccess,
    onError,
    retryCount = 2,
    retryDelay = 1_000,
    backgroundRefresh = true,
    pagination,
    fetchPageFn,
  } = options;

  const isPaginated = Boolean(pagination && fetchPageFn);

  const infinite = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      (fetchPageFn as NonNullable<typeof fetchPageFn>)({
        pageParam: pageParam as string | number | null | undefined,
        pageSize: pagination?.pageSize || 20,
      }),
    initialPageParam: null as string | number | null,
    getNextPageParam: (lastPage, pages) => {
      if ((pagination?.strategy || 'cursor') === 'cursor') {
        return lastPage.nextCursor ?? undefined;
      }
      if (lastPage.hasNext) {
        return pages.length + 1;
      }
      return undefined;
    },
    staleTime,
    gcTime: cacheTime,
    retry: retryCount,
    retryDelay,
    refetchOnWindowFocus: backgroundRefresh,
    enabled: isPaginated,
    meta: { onError },
  });

  const query = useQuery({
    queryKey,
    queryFn: fetchFn,
    staleTime,
    gcTime: cacheTime,
    retry: retryCount,
    retryDelay,
    refetchOnWindowFocus: backgroundRefresh,
    enabled: !isPaginated,
  });

  useEffect(() => {
    if (query.data && onSuccess) onSuccess(query.data);
  }, [query.data, onSuccess]);

  useEffect(() => {
    if (query.error && onError) onError(query.error as Error);
  }, [query.error, onError]);

  const flattened = (
    infinite.data as InfiniteData<FetchPageResult<T>> | undefined
  )?.pages.flatMap((p) => p.data) as T[] | undefined;

  if (isPaginated) {
    return {
      data: flattened,
      isLoading: infinite.isLoading,
      isError: infinite.isError,
      error: infinite.error as Error | null,
      isStale: infinite.isStale,
      refetch: infinite.refetch,
      fetchNextPage: infinite.fetchNextPage,
      hasNextPage: infinite.hasNextPage,
      isFetchingNextPage: infinite.isFetchingNextPage,
    };
  }

  return {
    data: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error as Error | null,
    isStale: query.isStale,
    refetch: query.refetch,
    fetchNextPage: undefined,
    hasNextPage: undefined,
    isFetchingNextPage: false,
  };
}
