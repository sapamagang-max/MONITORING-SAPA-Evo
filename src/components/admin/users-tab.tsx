"use client";

import { useState } from "react";
import { KeyRound, Loader2, Lock, Shield, UserCheck, UserPlus, UserX } from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoPopup } from "@/components/ui/info-popup";
import { HELP_CONTENT } from "@/lib/help-content";
import type { FriendlyError } from "@/lib/error-messages";
import type { UserPic, UserRole } from "@/types/database";

interface UsersTabProps {
  initialUsers: UserPic[];
  currentUserId: string;
  onUsersChanged: (nextUsers: UserPic[]) => void;
}

export function UsersTab({
  initialUsers,
  currentUserId,
  onUsersChanged,
}: UsersTabProps) {
  const [users, setUsers] = useState<UserPic[]>(initialUsers);
  const [nama, setNama] = useState("");
  const [pin, setPin] = useState("");
  const [role, setRole] = useState<UserRole>("pic");
  const [creating, setCreating] = useState(false);

  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [newPin, setNewPin] = useState("");
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  const [error, setError] = useState<FriendlyError | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  function syncUsers(next: UserPic[]) {
    setUsers(next);
    onUsersChanged(next);
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setCreating(true);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nama, pin, role }),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setError(
          data.error ?? {
            title: "Gagal Menambah Akun",
            reason: "Periksa kembali nama dan PIN yang dimasukkan.",
            action: "Pastikan nama belum dipakai akun lain dan PIN 4–6 digit angka.",
          }
        );
        return;
      }

      const next = [...users, data.user as UserPic].sort((a, b) =>
        a.nama.localeCompare(b.nama)
      );
      syncUsers(next);
      setNama("");
      setPin("");
      setRole("pic");
      setSuccessMsg(`Akun ${data.user.nama} berhasil ditambahkan.`);
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Gagal menghubungi server saat menambah akun.",
        action: "Periksa internet Anda lalu coba lagi.",
      });
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdateUser(
    id: string,
    payload: { role?: UserRole; is_active?: boolean; newPin?: string },
    successText: string
  ) {
    setError(null);
    setSuccessMsg(null);
    setSavingUserId(id);

    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...payload }),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setError(
          data.error ?? {
            title: "Gagal Memperbarui Akun",
            reason: "Terjadi kesalahan saat menyimpan perubahan akun.",
            action: "Coba ulangi beberapa saat lagi.",
          }
        );
        return;
      }

      const next = users.map((u) => (u.id === id ? (data.user as UserPic) : u));
      syncUsers(next);
      setResetTargetId(null);
      setNewPin("");
      setSuccessMsg(successText);
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Browser gagal menghubungi server.",
        action: "Periksa internet Anda lalu coba lagi.",
      });
    } finally {
      setSavingUserId(null);
    }
  }

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-zinc-600">
          {users.length} Akun Terdaftar
        </span>
        <InfoPopup content={HELP_CONTENT.adminUsers} buttonLabel="Info" />
      </div>

      {error ? (
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      ) : null}

      {successMsg ? <AlertBanner variant="success" title={successMsg} /> : null}

      {/* Form Tambah Akun PIC */}
      <Card>
        <CardContent className="p-3">
          <form onSubmit={handleCreateUser} className="grid gap-2 sm:grid-cols-4">
            <input
              id="new-pic-nama"
              type="text"
              required
              placeholder="Nama Petugas (ABRAR)"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold uppercase text-zinc-900 placeholder:normal-case focus:outline-none"
            />

            <input
              id="new-pic-pin"
              type="text"
              inputMode="numeric"
              required
              placeholder="PIN (4–6 angka)"
              value={pin}
              onChange={(e) =>
                setPin(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2.5 font-mono text-xs font-bold text-zinc-900 focus:outline-none"
            />

            <select
              id="new-pic-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold text-zinc-900 focus:outline-none"
            >
              <option value="pic">PIC / Magang</option>
              <option value="super_admin">Super Admin</option>
            </select>

            <Button
              type="submit"
              size="sm"
              disabled={creating || nama.trim().length < 2 || pin.length < 4}
              className="h-8 w-full"
            >
              {creating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" />
              )}
              Tambah Akun
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Daftar Akun */}
      <Card>
        <CardHeader className="py-2.5">
          <CardTitle className="text-xs uppercase">
            Daftar Akun ({users.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="overflow-x-auto rounded-xl border-2 border-zinc-900">
            <table className="min-w-full divide-y divide-zinc-200 text-left text-sm">
              <thead className="bg-zinc-900 text-xs font-black uppercase text-white">
                <tr>
                  <th className="px-4 py-3">Nama PIC</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 bg-white">
                {users.map((u) => {
                  const isSelf = u.id === currentUserId;
                  const isExecutive = u.role === "executive";
                  const isBusy = savingUserId === u.id;

                  return (
                    <tr key={u.id} className={isExecutive ? "bg-amber-50/40" : undefined}>
                      <td className="px-4 py-3 font-extrabold text-zinc-900">
                        {u.nama}{" "}
                        {isSelf ? (
                          <Badge variant="warning" className="ml-1">
                            Anda
                          </Badge>
                        ) : null}
                      </td>

                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            isExecutive
                              ? "danger"
                              : u.role === "super_admin"
                                ? "info"
                                : "neutral"
                          }
                        >
                          {isExecutive
                            ? "Petinggi (Executive)"
                            : u.role === "super_admin"
                              ? "Super Admin"
                              : "PIC"}
                        </Badge>
                      </td>

                      <td className="px-4 py-3">
                        <Badge variant={u.is_active ? "success" : "danger"}>
                          {u.is_active ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </td>

                      <td className="px-4 py-3">
                        {isExecutive ? (
                          <div className="flex items-center justify-end">
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-900">
                              <Lock className="h-3.5 w-3.5" />
                              Dilindungi • Khusus Petinggi
                            </span>
                          </div>
                        ) : (
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {resetTargetId === u.id ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="PIN baru (4–6)"
                                value={newPin}
                                onChange={(e) =>
                                  setNewPin(
                                    e.target.value.replace(/\D/g, "").slice(0, 6)
                                  )
                                }
                                className="h-8 w-32 rounded-lg border border-slate-300 px-2 font-mono text-xs"
                              />
                              <Button
                                size="sm"
                                disabled={isBusy || newPin.length < 4}
                                onClick={() =>
                                  void handleUpdateUser(
                                    u.id,
                                    { newPin },
                                    `PIN akun ${u.nama} berhasil direset.`
                                  )
                                }
                              >
                                Simpan
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setResetTargetId(null);
                                  setNewPin("");
                                }}
                              >
                                Batal
                              </Button>
                            </div>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => {
                                setResetTargetId(u.id);
                                setNewPin("");
                              }}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              Reset PIN
                            </Button>
                          )}

                          {!isSelf ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isBusy}
                                onClick={() => {
                                  const nextRole: UserRole =
                                    u.role === "super_admin"
                                      ? "pic"
                                      : "super_admin";
                                  void handleUpdateUser(
                                    u.id,
                                    { role: nextRole },
                                    `Role ${u.nama} diubah menjadi ${
                                      nextRole === "super_admin"
                                        ? "Super Admin"
                                        : "PIC"
                                    }.`
                                  );
                                }}
                              >
                                <Shield className="h-3.5 w-3.5" />
                                {u.role === "super_admin"
                                  ? "Jadikan PIC"
                                  : "Jadikan Admin"}
                              </Button>

                              <Button
                                size="sm"
                                variant={u.is_active ? "outline" : "primary"}
                                disabled={isBusy}
                                onClick={() =>
                                  void handleUpdateUser(
                                    u.id,
                                    { is_active: !u.is_active },
                                    `Akun ${u.nama} ${
                                      u.is_active
                                        ? "dinonaktifkan"
                                        : "diaktifkan kembali"
                                    }.`
                                  )
                                }
                              >
                                {u.is_active ? (
                                  <>
                                    <UserX className="h-3.5 w-3.5 text-red-600" />
                                    Nonaktifkan
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="h-3.5 w-3.5" />
                                    Aktifkan
                                  </>
                                )}
                              </Button>
                            </>
                          ) : null}
                        </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
