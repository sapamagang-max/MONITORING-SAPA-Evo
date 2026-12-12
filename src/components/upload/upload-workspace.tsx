"use client";

import { useState } from "react";
import { CalendarDays, Contact, FileSpreadsheet } from "lucide-react";
import { ContactsUploader } from "@/components/upload/contacts-uploader";
import { TicketsUploader } from "@/components/upload/tickets-uploader";
import { UploadScheduleWorkspace } from "@/components/upload/upload-schedule-workspace";
import type { TodayUploadSchedule, UserRole } from "@/types/database";

type UploadTab = "tickets" | "contacts" | "schedule";

interface UploadWorkspaceProps {
  userRole: UserRole;
  currentUserName: string;
  cabangPicMap: Record<string, string>;
  masterTokoCount: number;
  todaySchedule?: TodayUploadSchedule | null;
  initialTab?: UploadTab;
}

export function UploadWorkspace({
  userRole,
  currentUserName,
  cabangPicMap,
  masterTokoCount,
  todaySchedule = null,
  initialTab = "tickets",
}: UploadWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<UploadTab>(initialTab);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 rounded-2xl border-2 border-zinc-900 bg-white p-1.5 shadow-[3px_3px_0px_#18181B]">
        <button
          type="button"
          onClick={() => setActiveTab("tickets")}
          className={`flex flex-1 min-w-[200px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold transition-all cursor-pointer ${
            activeTab === "tickets"
              ? "border-2 border-zinc-900 bg-[#00529B] text-white shadow-[2px_2px_0px_#18181B]"
              : "border-2 border-transparent text-zinc-700 hover:bg-[#FFF8D6]"
          }`}
        >
          <FileSpreadsheet className="h-4 w-4" />
          Upload Pesanan Per Jam (Otomatis DS &amp; REG)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("schedule")}
          className={`flex flex-1 min-w-[200px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold transition-all cursor-pointer ${
            activeTab === "schedule"
              ? "border-2 border-zinc-900 bg-[#00529B] text-white shadow-[2px_2px_0px_#18181B]"
              : "border-2 border-transparent text-zinc-700 hover:bg-[#FFF8D6]"
          }`}
        >
          <CalendarDays className="h-4 w-4" />
          Jadwal Piket &amp; Audit Upload PIC
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("contacts")}
          className={`flex flex-1 min-w-[200px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold transition-all cursor-pointer ${
            activeTab === "contacts"
              ? "border-2 border-zinc-900 bg-[#00529B] text-white shadow-[2px_2px_0px_#18181B]"
              : "border-2 border-transparent text-zinc-700 hover:bg-[#FFF8D6]"
          }`}
        >
          <Contact className="h-4 w-4" />
          Update Kontak AC &amp; AM Bulanan
        </button>
      </div>

      {activeTab === "tickets" ? (
        <TicketsUploader
          cabangPicMap={cabangPicMap}
          masterTokoCount={masterTokoCount}
          todaySchedule={todaySchedule}
          currentUserName={currentUserName}
        />
      ) : activeTab === "schedule" ? (
        <UploadScheduleWorkspace
          userRole={userRole}
          currentUserName={currentUserName}
        />
      ) : (
        <ContactsUploader
          userRole={userRole}
          initialCount={masterTokoCount}
        />
      )}
    </div>
  );
}
