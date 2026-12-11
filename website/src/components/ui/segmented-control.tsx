import * as React from "react";
import { Tabs as TabsPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

interface SegmentedControlOption {
  label: string;
  value: string;
  disabled?: boolean;
}

type SegmentedControlSize = "xs" | "sm";

interface SegmentedControlProps {
  value: string;
  onValueChange: (value: string) => void;
  options: SegmentedControlOption[];
  size?: SegmentedControlSize;
  className?: string;
}

// The switch's track. `SegmentedControl` puts it in a tabs root of its own;
// put it inside `Tabs` instead when its options show tab panels.
function SegmentedControlList({
  size = "sm",
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & {
  size?: SegmentedControlSize;
}) {
  return (
    <TabsPrimitive.List
      data-slot="segmented-control"
      className={cn(
        "tw:inline-flex tw:items-center tw:gap-1 tw:rounded-lg tw:bg-muted",
        size === "xs" ? "tw:h-7 tw:p-1" : "tw:h-9 tw:p-1",
        className,
      )}
      {...props}
    />
  );
}

// One option of the switch, the same size as its list.
function SegmentedControlTrigger({
  size = "sm",
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger> & {
  size?: SegmentedControlSize;
}) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "tw:inline-flex tw:h-full tw:items-center tw:justify-center tw:rounded-md tw:px-2 tw:font-medium tw:whitespace-nowrap tw:transition-all",
        "tw:text-muted-foreground tw:data-[state=active]:bg-background tw:data-[state=active]:text-foreground tw:data-[state=active]:shadow-sm",
        "tw:disabled:pointer-events-none tw:disabled:opacity-50",
        size === "xs" ? "tw:text-xs" : "tw:text-sm",
        className,
      )}
      {...props}
    />
  );
}

function SegmentedControl({
  value,
  onValueChange,
  options,
  size = "sm",
  className,
}: SegmentedControlProps) {
  return (
    <TabsPrimitive.Root value={value} onValueChange={onValueChange}>
      <SegmentedControlList size={size} className={className}>
        {options.map((option) => (
          <SegmentedControlTrigger
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            size={size}
          >
            {option.label}
          </SegmentedControlTrigger>
        ))}
      </SegmentedControlList>
    </TabsPrimitive.Root>
  );
}

export { SegmentedControl, SegmentedControlList, SegmentedControlTrigger };
export type {
  SegmentedControlOption,
  SegmentedControlProps,
  SegmentedControlSize,
};
