"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton({ label = "Распечатать" }: { label?: string }) {
  return (
    <Button variant="outline" className="print:hidden" onClick={() => window.print()}>
      <Printer /> {label}
    </Button>
  );
}
