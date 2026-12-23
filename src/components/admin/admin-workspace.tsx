"use client";

import { useMemo, useState } from "react";
import {
  BarChart3,
  GitBranch,
  ListChecks,
  Server,
  Store,
  Users,
} from "lucide-react";
import {
  BranchesTab,
  type BranchStoreStat,
} from "@/components/admin/branches-tab";
import { CleanupTab } from "@/components/admin/cleanup-tab";
import { DropdownsTab } from "@/components/admin/dropdowns-tab";
import { ServerHealthTab } from "@/components/admin/server-health-tab";
import { StoresTab } from "@/components/admin/stores-tab";
import { UsersTab } from "@/components/admin/users-tab";
import type {
  DropdownOption,
  MasterCabangPic,
  UserPic,
  WorkflowNode,
} from "@/types/database";

type AdminTabKey =
  | "users"
  | "branches"
  | "stores"
  | "dropdowns"
  | "cleanup"
  | "server";

interface AdminWorkspaceProps {
  currentUserId: string;
  initialTab?: AdminTabKey;
  initialUsers: UserPic[];
  initialBranches: MasterCabangPic[];
  initialStoreStats: BranchStoreStat[];
  initialDropdowns: DropdownOption[];
  initialWorkflowNodes: WorkflowNode[];
}

export function AdminWorkspace({
  currentUserId,
  initialTab = "users",
  initialUsers,
  initialBranches,
  initialStoreStats,
  initialDropdowns,
  initialWorkflowNodes,
}: AdminWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<AdminTabKey>(initialTab);
  const [users, setUsers] = useState<UserPic[]>(initialUsers);

  const activePicNames = useMemo(
    () => users.filter((u) => u.is_active).map((u) => u.nama),
    [users]
  );

  const branchNames = useMemo(
    () => initialBranches.map((b) => b.cabang),
    [initialBranches]
  );

  const tabs: Array<{
    key: AdminTabKey;
    label: string;
    icon: typeof Users;
  }> = [
    { key: "users", label: "PIC & Reset PIN", icon: Users },
    { key: "branches", label: "Pembagian Cabang", icon: GitBranch },
    { key: "stores", label: "Master Toko", icon: Store },
    { key: "dropdowns", label: "Opsi Dropdown", icon: ListChecks },
    { key: "cleanup", label: "Analytics & Laporan", icon: BarChart3 },
    { key: "server", label: "Monitor Server", icon: Server },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 rounded-2xl border-2 border-zinc-900 bg-white p-1.5 shadow-[3px_3px_0px_#18181B]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`flex flex-1 min-w-[140px] items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-extrabold transition-all cursor-pointer sm:text-sm ${
                isActive
                  ? "border-2 border-zinc-900 bg-[#00529B] text-white shadow-[2px_2px_0px_#18181B]"
                  : "border-2 border-transparent text-zinc-700 hover:bg-[#FFF8D6]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "users" ? (
        <UsersTab
          initialUsers={users}
          currentUserId={currentUserId}
          onUsersChanged={setUsers}
        />
      ) : null}

      {activeTab === "branches" ? (
        <BranchesTab
          initialBranches={initialBranches}
          initialStoreStats={initialStoreStats}
          picNames={activePicNames}
        />
      ) : null}

      {activeTab === "stores" ? <StoresTab branchNames={branchNames} /> : null}

      {activeTab === "dropdowns" ? (
        <DropdownsTab
          initialOptions={initialDropdowns}
          initialWorkflowNodes={initialWorkflowNodes}
        />
      ) : null}

      {activeTab === "cleanup" ? <CleanupTab /> : null}

      {activeTab === "server" ? <ServerHealthTab /> : null}
    </div>
  );
}
