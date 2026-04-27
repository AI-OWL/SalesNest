import { cn } from "@/lib/utils"
import UniqueLoading from "@/components/ui/morph-loading"

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex items-center justify-center rounded-md", className)}
      {...props}
    >
      <UniqueLoading size="sm" />
    </div>
  )
}

export { Skeleton }

