"use client";

import { Plus } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useBookingUi, type BookingPrefill } from "./booking-provider";

export function OpenBookingButton({
  prefill,
  children,
  ...props
}: { prefill?: BookingPrefill; children?: ReactNode } & Omit<ComponentProps<typeof Button>, "onClick">) {
  const { openBooking } = useBookingUi();
  return (
    <Button {...props} onClick={() => openBooking(prefill)}>
      {children ?? (
        <>
          <Plus /> Забронировать
        </>
      )}
    </Button>
  );
}
