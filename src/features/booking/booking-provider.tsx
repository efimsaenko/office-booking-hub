"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { MeetingTypeId } from "@/domain/catalog";
import type { BookingDto } from "@/lib/types";
import { BookingDetailsSheet } from "./booking-details";
import { BookingDialog } from "./booking-dialog";

export interface BookingPrefill {
  roomId?: string | null;
  dateKey?: string;
  startMin?: number;
  endMin?: number;
  title?: string;
  typeId?: MeetingTypeId;
  participantIds?: string[];
  agenda?: string;
  equipment?: string[];
  /** Ожидаемое число людей, если участники ещё не выбраны (из быстрой брони). */
  attendees?: number;
  source?: "web" | "map" | "command";
}

/** Совет по длительности из опроса после встреч: тип встречи → сколько минут ставить. */
export type DurationTips = Partial<Record<MeetingTypeId, { suggestedMin: number; tip: string }>>;

interface BookingUi {
  openBooking: (prefill?: BookingPrefill) => void;
  openDetails: (booking: BookingDto) => void;
}

const BookingUiContext = createContext<BookingUi | null>(null);

/** Единая точка входа: бронь открывается одинаково с главной, карты, таймлайна и Ctrl+K. */
export function BookingProvider({ children, durationTips = {} }: { children: ReactNode; durationTips?: DurationTips }) {
  const [dialog, setDialog] = useState<{ open: boolean; prefill: BookingPrefill; key: number }>({
    open: false,
    prefill: {},
    key: 0,
  });
  const [details, setDetails] = useState<BookingDto | null>(null);

  const openBooking = useCallback(
    (prefill: BookingPrefill = {}) => setDialog((d) => ({ open: true, prefill, key: d.key + 1 })),
    [],
  );
  const openDetails = useCallback((booking: BookingDto) => setDetails(booking), []);
  const value = useMemo(() => ({ openBooking, openDetails }), [openBooking, openDetails]);

  return (
    <BookingUiContext.Provider value={value}>
      {children}
      <BookingDialog
        key={dialog.key}
        open={dialog.open}
        prefill={dialog.prefill}
        durationTips={durationTips}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
      />
      <BookingDetailsSheet booking={details} onClose={() => setDetails(null)} />
    </BookingUiContext.Provider>
  );
}

export function useBookingUi(): BookingUi {
  const ctx = useContext(BookingUiContext);
  if (!ctx) throw new Error("useBookingUi должен вызываться внутри BookingProvider");
  return ctx;
}
