'use client'

import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table'
import { Eye, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DataTablePagination } from '@/components/ui/data-table-pagination'
import { DataTableToolbar } from '@/components/ui/data-table-toolbar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

type Status = 'completed' | 'pending' | 'processing' | 'cancelled'

interface Item {
  id: string
  name: string
  date: string
  status: Status
  amount: string
}

const statusConfig: Record<Status, { label: string; className: string }> = {
  completed: {
    label: 'Completed',
    className:
      'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400',
  },
  pending: {
    label: 'Pending',
    className:
      'bg-amber-500/15 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400',
  },
  processing: {
    label: 'Processing',
    className: 'bg-blue-500/15 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-rose-500/15 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400',
  },
}

export function TableStatusBadge({ status }: { status: Status }) {
  const config = statusConfig[status]
  return (
    <Badge className={cn('border-0', config.className)} variant="outline">
      {config.label}
    </Badge>
  )
}

const columns: ColumnDef<Item>[] = [
  {
    id: 'select',
    header: ({ table }) => (
      <Checkbox
        aria-label="Select all"
        checked={
          table.getIsSomePageRowsSelected() && !table.getIsAllPageRowsSelected()
            ? 'indeterminate'
            : table.getIsAllPageRowsSelected()
        }
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        aria-label="Select row"
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
      />
    ),
    enableSorting: false,
    enableHiding: false,
  },
  {
    accessorKey: 'name',
    header: 'Name',
    cell: ({ row }) => <span className="font-medium">{row.getValue('name')}</span>,
  },
  {
    accessorKey: 'date',
    header: 'Date',
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <TableStatusBadge status={row.getValue('status')} />,
  },
  {
    accessorKey: 'amount',
    header: () => <div className="text-right">Amount</div>,
    cell: ({ row }) => (
      <div className="text-right font-medium">{row.getValue('amount')}</div>
    ),
  },
  {
    id: 'actions',
    cell: () => (
      <div className="text-right">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="h-8 w-8" size="icon" variant="ghost">
              <MoreHorizontal className="h-4 w-4" />
              <span className="sr-only">Open menu</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem>
              <Eye className="mr-2 h-4 w-4" />
              View details
            </DropdownMenuItem>
            <DropdownMenuItem>
              <Pencil className="mr-2 h-4 w-4" />
              Edit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive">
              <Trash2 className="mr-2 h-4 w-4" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    ),
  },
]

const data: Item[] = [
  { id: '1', name: 'Project Alpha', date: 'Jan 15, 2024', status: 'completed', amount: '$2,500' },
  { id: '2', name: 'Website Redesign', date: 'Feb 3, 2024', status: 'processing', amount: '$4,200' },
  { id: '3', name: 'Mobile App MVP', date: 'Feb 18, 2024', status: 'pending', amount: '$8,750' },
  { id: '4', name: 'Brand Identity', date: 'Mar 5, 2024', status: 'completed', amount: '$1,800' },
  { id: '5', name: 'Marketing Campaign', date: 'Mar 22, 2024', status: 'cancelled', amount: '$3,400' },
  { id: '6', name: 'Analytics Dashboard', date: 'Apr 8, 2024', status: 'processing', amount: '$5,600' },
  { id: '7', name: 'E-commerce Platform', date: 'Apr 25, 2024', status: 'pending', amount: '$12,000' },
  { id: '8', name: 'API Integration', date: 'May 10, 2024', status: 'completed', amount: '$3,200' },
]

export const TABLE_05_SHELL_CLASS = 'overflow-hidden rounded-lg border border-[color:var(--line2)]'

export default function Table05() {
  const [globalFilter, setGlobalFilter] = useState('')
  const [pageSize, setPageSize] = useState(5)
  const [pageIndex, setPageIndex] = useState(0)

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn: 'includesString',
    state: {
      globalFilter,
      pagination: { pageIndex, pageSize },
    },
    onPaginationChange: (updater) => {
      const next = typeof updater === 'function' ? updater({ pageIndex, pageSize }) : updater
      setPageIndex(next.pageIndex)
      setPageSize(next.pageSize)
    },
  })

  const filteredCount = table.getFilteredRowModel().rows.length

  return (
    <div className="w-full space-y-4">
      <DataTableToolbar
        pageSize={pageSize}
        onPageSizeChange={(size) => {
          setPageSize(size)
          setPageIndex(0)
        }}
        search={globalFilter}
        onSearchChange={(value) => {
          setGlobalFilter(value)
          setPageIndex(0)
        }}
      />

      <div className={TABLE_05_SHELL_CLASS}>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow data-state={row.getIsSelected() && 'selected'} key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell className="h-24 text-center" colSpan={columns.length}>
                  No results.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <DataTablePagination
        currentPage={table.getState().pagination.pageIndex + 1}
        itemsPerPage={pageSize}
        onPageChange={(page) => table.setPageIndex(page - 1)}
        showWhenEmpty
        totalItems={filteredCount}
        totalPages={table.getPageCount()}
      />
    </div>
  )
}

export function Table05Demo() {
  return (
    <div className="flex w-full items-start justify-center p-8">
      <div className="w-full max-w-3xl">
        <Table05 />
      </div>
    </div>
  )
}
