"use client";

import { useState } from "react";
import { Contact, FileSpreadsheet } from "lucide-react";
import { ContactsUploader } from "@/components/upload/contacts-uploader";
import { TicketsUploader } from "@/components/upload/tickets-uploader";
import type { UserRole } from "@/types/database";

interface UploadWorkspaceProps {
  userRole: UserRole;
  cabangPicMap: Record<string, string>;
  masterTokoCount: number;
}

export function UploadWorkspace({
  userRole,
  cabangPicMap,
  masterTokoCount,
}: UploadWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<"tickets" | "contacts">("tickets");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 rounded-2xl border-2 border-zinc-900 bg-white p-1.5 shadow-[3px_3px_0px_#18181B]">
        <button
          type="button"
          onClick={() => setActiveTab("tickets")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold transition-all cursor-pointer ${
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
          onClick={() => setActiveTab("contacts")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold transition-all cursor-pointer ${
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
