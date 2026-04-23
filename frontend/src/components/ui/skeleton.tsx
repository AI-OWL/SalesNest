import { cn } from "@/lib/utils"

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("sn-sk rounded-md", className)}
      {...props}
    />
  )
}

export { Skeleton }

