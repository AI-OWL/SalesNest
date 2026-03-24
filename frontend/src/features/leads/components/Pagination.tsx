'use client'

import { DataTablePagination } from '@/components/ui/data-table-pagination'

interface PaginationProps {
  currentPage: number
  totalPages: number
  totalItems: number
  itemsPerPage: number
  onPageChange: (page: number) => void
}

export function Pagination(props: PaginationProps) {
  return <DataTablePagination {...props} />
}