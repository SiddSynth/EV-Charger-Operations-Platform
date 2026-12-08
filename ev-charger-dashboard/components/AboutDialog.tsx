"use client";

import { useEffect, useRef } from "react";
import { Database, Layers, MapPin, ShieldCheck, X } from "lucide-react";
import { GridwatchLogo } from "./GridwatchMarks";

export function AboutDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="about-dialog-title"
      onCancel={onClose}
      className="w-full max-w-xl shadow-xl"
    >
      <div className="border-b border-[#D4DFE5] bg-[#152C35] px-6 py-4 text-white">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <GridwatchLogo size={34} />
            <div>
              <h1
                id="about-dialog-title"
                className="font-display text-xl font-bold tracking-tight"
              >
                Gridwatch
              </h1>
              <p className="text-xs text-[#B8C7D0]">
                EV Charging Network Operations · &ldquo;Keep the network moving.&rdquo;
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close about panel"
            className="rounded p-1.5 text-[#B8C7D0] hover:bg-[#22414E] hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="gw-scroll max-h-[75dvh] space-y-5 overflow-y-auto p-6 text-sm text-[#152C35]">
        <p className="leading-relaxed text-[#4A626C]">
          Gridwatch is an operations workspace for inspecting registered EV
          charging infrastructure, triaging faults on a live geographic map, and
          tracking maintenance tickets from report to resolution.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-md border border-[#D4DFE5] bg-[#F2F5F7] p-3.5">
            <div className="flex items-center gap-2 font-semibold text-[#152C35]">
              <Layers className="h-4 w-4 text-[#007F73]" aria-hidden="true" />
              <span>Application Stack</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4A626C]">
              Next.js App Router + React + Tailwind CSS frontend paired with a
              NestJS REST API and PostgreSQL via TypeORM.
            </p>
          </div>

          <div className="rounded-md border border-[#D4DFE5] bg-[#F2F5F7] p-3.5">
            <div className="flex items-center gap-2 font-semibold text-[#152C35]">
              <MapPin className="h-4 w-4 text-[#007F73]" aria-hidden="true" />
              <span>Geospatial Mapping</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4A626C]">
              Leaflet with Supercluster spatial clustering over OpenStreetMap
              tiles using validated PostgreSQL charger coordinates.
            </p>
          </div>

          <div className="rounded-md border border-[#D4DFE5] bg-[#F2F5F7] p-3.5">
            <div className="flex items-center gap-2 font-semibold text-[#152C35]">
              <Database className="h-4 w-4 text-[#AE7800]" aria-hidden="true" />
              <span>Polling & Data Integrity</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4A626C]">
              Non-overlapping 5-second HTTP polling pauses on hidden tabs and
              marks cached state as stale on disconnect. Dataset records
              registered infrastructure and recorded statuses rather than live
              hardware telemetry.
            </p>
          </div>

          <div className="rounded-md border border-[#D4DFE5] bg-[#F2F5F7] p-3.5">
            <div className="flex items-center gap-2 font-semibold text-[#152C35]">
              <ShieldCheck
                className="h-4 w-4 text-[#007F73]"
                aria-hidden="true"
              />
              <span>Demo Isolation & Auth</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4A626C]">
              Unauthenticated visitors explore real database reads while write
              actions stay isolated in the browser session. Signed-in operators
              persist changes via Bearer JWT and server-enforced roles.
            </p>
          </div>
        </div>

        <div className="rounded-md border border-[#D4DFE5] bg-white p-3.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#4A626C]">
            Operational Workflow
          </p>
          <ol className="mt-2 list-inside list-decimal space-y-1 text-xs text-[#152C35]">
            <li>Inspect charger markers or search by station, city, or operator.</li>
            <li>Select a charger to review rated kW, connector, and open tickets.</li>
            <li>Open a maintenance ticket (places unit into Maintenance) or update status.</li>
            <li>Resolve the ticket in the queue, then confirm unit Online separately.</li>
          </ol>
        </div>

        <div className="flex items-center justify-between border-t border-[#E6ECEF] pt-4 text-xs text-[#4A626C]">
          <span className="font-medium text-[#152C35]">
            Designed and built by SiddSynth.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-[#152C35] px-4 py-1.5 font-semibold text-white hover:bg-[#22414E]"
          >
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
}
