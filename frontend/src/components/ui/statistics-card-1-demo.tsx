'use client'

import { StatisticsCard1 } from '@/components/ui/statistics-card-1'

export default function StatisticsCard1Demo() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatisticsCard1 title="Enrolled reps" value="212" lastMonthValue="196" delta={8.1} />
      <StatisticsCard1 title="Average progress" value="67" suffix="%" lastMonthValue="64%" delta={4.2} />
      <StatisticsCard1 title="Sessions this week" value="52" lastMonthValue="47" delta={2.4} />
      <StatisticsCard1 title="Graduated" value="16" lastMonthValue="14" delta={1.7} />
    </div>
  )
}
