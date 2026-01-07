'use client'

import { Button } from '@/components/ui/button'
import { Upload, Plus, Plug2, UserPlus } from 'lucide-react'

interface EmptyLeadsStateProps {
  onImportCSV: () => void
  onAddLead: () => void
  onConnectCRM: () => void
}

export default function EmptyLeadsState({
  onImportCSV,
  onAddLead,
  onConnectCRM,
}: EmptyLeadsStateProps) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center gap-4">
      <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center">
        <UserPlus className="w-6 h-6 text-muted-foreground" />
      </div>

      <div>
        <h3 className="text-lg font-semibold">No leads yet</h3>
        <p className="text-sm text-muted-foreground">
          Import your leads via CSV to start researching and calling prospects.
        </p>
      </div>

      <div className="flex gap-3">
        <Button variant="outline" onClick={onImportCSV}>
          <Upload className="w-4 h-4 mr-2" />
          Import CSV
        </Button>

        <Button variant="outline" onClick={onAddLead}>
          <Plus className="w-4 h-4 mr-2" />
          Add
        </Button>
      </div>

      <Button onClick={onConnectCRM}>
        <Plug2 className="w-4 h-4 mr-2" />
        Connect CRM
      </Button>
    </div>
  )
}
