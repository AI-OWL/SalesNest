import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "sn-sk motion-reduce:animate-none",
        className,
      )}
      aria-hidden
      {...props}
    />
  )
}

export { Skeleton }
