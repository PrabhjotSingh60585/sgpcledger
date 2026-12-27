import { cn } from "@/lib/utils"

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse motion-reduce:animate-none rounded-lg bg-gradient-to-r from-muted via-muted/70 to-[#d4a843]/10", className)}
      {...props}
    />
  )
}

export { Skeleton }
