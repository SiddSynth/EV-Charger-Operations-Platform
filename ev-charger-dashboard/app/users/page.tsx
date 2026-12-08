"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Lock, Plus, ShieldAlert, UserCheck, UserX, X } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { TopBar } from "@/components/TopBar";
import { useGridwatch } from "@/context/GridwatchContext";
import { apiRequest } from "@/lib/api";
import type { PlatformUser, UserRole } from "@/lib/types";

export default function UsersPage() {
  const { authSession } = useGridwatch();
  const isAdmin = authSession?.user?.role === "Admin";

  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Add user native <dialog>
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("Employee");
  const [newPassword, setNewPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [createdTempPassword, setCreatedTempPassword] = useState<{
    email: string;
    password: string;
  } | null>(null);

  const [pendingToggleUser, setPendingToggleUser] =
    useState<PlatformUser | null>(null);
  const [toggleBusy, setToggleBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (modalOpen && !dialog.open) dialog.showModal();
    else if (!modalOpen && dialog.open) dialog.close();
  }, [modalOpen]);

  const fetchUsers = useCallback(async () => {
    if (!authSession || !isAdmin) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const data = await apiRequest<PlatformUser[]>("/users", {
        token: authSession.token,
      });
      setUsers(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load platform users.",
      );
    } finally {
      setLoading(false);
    }
  }, [authSession, isAdmin]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void fetchUsers();
      }
    });
    return () => {
      active = false;
    };
  }, [fetchUsers]);

  async function handleAddUser(e: React.FormEvent) {
    e.preventDefault();
    if (!authSession?.token) return;
    setFormError("");
    setSubmitting(true);

    try {
      const res = await apiRequest<
        PlatformUser & { temporaryPassword?: string }
      >("/users", {
        method: "POST",
        token: authSession.token,
        body: {
          name: newName.trim(),
          email: newEmail.trim(),
          role: newRole,
          ...(newPassword.trim() ? { password: newPassword.trim() } : {}),
        },
      });

      setModalOpen(false);
      setNewName("");
      setNewEmail("");
      setNewRole("Employee");
      setNewPassword("");

      if (res.temporaryPassword) {
        setCreatedTempPassword({
          email: res.email,
          password: res.temporaryPassword,
        });
      }

      setFeedback({
        type: "success",
        text: `User ${res.email} (${res.role}) created.`,
      });
      await fetchUsers();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to create user.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmToggle() {
    if (!pendingToggleUser || !authSession?.token) return;
    setToggleBusy(true);
    try {
      const updated = await apiRequest<PlatformUser>(
        `/users/${pendingToggleUser.id}/status`,
        {
          method: "PUT",
          token: authSession.token,
        },
      );
      setFeedback({
        type: "success",
        text: `${updated.email} is now ${updated.status}.`,
      });
      setPendingToggleUser(null);
      await fetchUsers();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Failed to update user account status.",
      });
      setPendingToggleUser(null);
    } finally {
      setToggleBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#F2F5F7]">
      <TopBar />

      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6">
        {!authSession || !isAdmin ? (
          <div className="mx-auto mt-10 max-w-lg rounded-md border border-[#D4DFE5] bg-white p-8 text-center">
            <Lock
              className="mx-auto h-8 w-8 text-[#AE7800]"
              aria-hidden="true"
            />
            <h1 className="mt-3 font-display text-2xl font-bold text-[#152C35]">
              Administrator Authorization Required
            </h1>
            <p className="mt-2 text-sm text-[#4A626C]">
              User management is enforced by server-side role permissions and is
              restricted to active Administrator accounts.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Link
                href="/"
                className="rounded-md border border-[#B8C7D0] bg-white px-4 py-2 text-xs font-semibold text-[#152C35] hover:bg-[#F2F5F7]"
              >
                Return to Network Map
              </Link>
              <Link
                href="/login"
                className="rounded-md bg-[#FFD43B] px-4 py-2 text-xs font-bold text-[#152C35] hover:bg-[#F2C41F]"
              >
                Operator Sign In
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col justify-between gap-4 border-b border-[#D4DFE5] pb-4 md:flex-row md:items-end">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[#152C35] sm:text-3xl">
                  Users & Access Control
                </h1>
                <p className="mt-1 text-sm text-[#4A626C]">
                  Manage operator accounts, roles, and active status. Server
                  endpoints require a valid Admin token.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setFormError("");
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#FFD43B] px-4 py-2 text-sm font-bold text-[#152C35] hover:bg-[#F2C41F]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Operator
              </button>
            </div>

            {createdTempPassword && (
              <div
                role="status"
                className="mt-4 rounded-md border border-[#EBD18D] bg-[#FDF5DF] px-4 py-3 text-xs text-[#7D5500]"
              >
                <p className="font-bold">
                  One-time temporary password generated for{" "}
                  {createdTempPassword.email}:
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-[#152C35]">
                  {createdTempPassword.password}
                </p>
                <p className="mt-1">
                  Copy this now; password hashes are never readable after
                  creation.
                </p>
              </div>
            )}

            {feedback && (
              <div
                role="status"
                className={`mt-4 flex items-center justify-between rounded-md border px-4 py-2.5 text-xs font-medium ${
                  feedback.type === "success"
                    ? "border-[#A7DCD6] bg-[#E5F4F2] text-[#005F56]"
                    : "border-[#F0BABA] bg-[#FBEBEB] text-[#9E2B2B]"
                }`}
              >
                <span>{feedback.text}</span>
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  className="underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-md border border-[#F0BABA] bg-[#FBEBEB] px-4 py-3 text-xs text-[#9E2B2B]"
              >
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {loading ? (
              <div className="mt-6 rounded-md border border-[#D4DFE5] bg-white p-10 text-center text-sm text-[#4A626C]">
                Loading operator accounts...
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="users-table-caption"
                className="mt-6 overflow-x-auto rounded-md border border-[#D4DFE5] bg-white"
              >
                <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                  <caption id="users-table-caption" className="visually-hidden">
                    Platform operators and administrators
                  </caption>
                  <thead className="bg-[#152C35] text-white">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Operator
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Email
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Role
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Account Status
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECEF] text-[#152C35]">
                    {users.map((u) => {
                      const isSelf = u.id === authSession.user.id;
                      const isActive = u.status === "Active";
                      return (
                        <tr key={u.id} className="hover:bg-[#F2F5F7]">
                          <td className="px-4 py-3 font-semibold">
                            {u.name || "Unnamed"}{" "}
                            {isSelf && (
                              <span className="ml-1 rounded bg-[#E9EFF3] px-1.5 py-0.5 text-[10px] font-bold text-[#4A626C]">
                                YOU
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-[#4A626C]">{u.email}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                                u.role === "Admin"
                                  ? "bg-[#152C35] text-[#FFD43B]"
                                  : "bg-[#E9EFF3] text-[#152C35]"
                              }`}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold ${
                                isActive
                                  ? "bg-[#E5F4F2] text-[#005F56]"
                                  : "bg-[#FBEBEB] text-[#9E2B2B]"
                              }`}
                            >
                              {isActive ? (
                                <UserCheck
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                              ) : (
                                <UserX
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                              )}
                              {u.status}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => setPendingToggleUser(u)}
                              title={
                                isSelf
                                  ? "Cannot deactivate your own active session"
                                  : undefined
                              }
                              className={`rounded border px-2.5 py-1 text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                                isActive
                                  ? "border-[#F0BABA] bg-[#FBEBEB] text-[#9E2B2B] hover:bg-[#F5D6D6]"
                                  : "border-[#A7DCD6] bg-[#E5F4F2] text-[#005F56] hover:bg-[#CDEBE7]"
                              }`}
                            >
                              {isActive ? "Deactivate" : "Activate"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>

      {/* Add User Native Dialog */}
      <dialog
        ref={dialogRef}
        aria-labelledby="add-user-title"
        onCancel={() => !submitting && setModalOpen(false)}
        className="w-full max-w-md shadow-xl"
      >
        <div className="p-6">
          <div className="flex items-start justify-between">
            <div>
              <h1
                id="add-user-title"
                className="font-display text-xl font-bold text-[#152C35]"
              >
                Add Platform Operator
              </h1>
              <p className="mt-1 text-xs text-[#4A626C]">
                Passwords are stored with salted scrypt hashing.
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setModalOpen(false)}
              aria-label="Close add user dialog"
              className="rounded p-1 text-[#4A626C] hover:bg-[#F2F5F7]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleAddUser} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="user-name"
                className="block text-xs font-semibold text-[#152C35]"
              >
                Full Name
              </label>
              <input
                id="user-name"
                type="text"
                required
                minLength={2}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#B8C7D0] px-3 py-2 text-xs text-[#152C35]"
              />
            </div>

            <div>
              <label
                htmlFor="user-email"
                className="block text-xs font-semibold text-[#152C35]"
              >
                Email
              </label>
              <input
                id="user-email"
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#B8C7D0] px-3 py-2 text-xs text-[#152C35]"
              />
            </div>

            <div>
              <label
                htmlFor="user-role"
                className="block text-xs font-semibold text-[#152C35]"
              >
                Role
              </label>
              <select
                id="user-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="mt-1 w-full rounded-md border border-[#B8C7D0] px-3 py-2 text-xs font-semibold text-[#152C35]"
              >
                <option value="Employee">Employee (Operations)</option>
                <option value="Admin">Admin (Operations + Users)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="user-password"
                className="block text-xs font-semibold text-[#152C35]"
              >
                Initial Password (optional — leave blank to auto-generate)
              </label>
              <input
                id="user-password"
                type="password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="mt-1 w-full rounded-md border border-[#B8C7D0] px-3 py-2 text-xs text-[#152C35]"
              />
            </div>

            {formError && (
              <div className="rounded-md border border-[#F0BABA] bg-[#FBEBEB] px-3 py-2 text-xs text-[#9E2B2B]">
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-[#E6ECEF] pt-4">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModalOpen(false)}
                className="rounded-md border border-[#D4DFE5] bg-white px-4 py-2 text-xs font-semibold text-[#152C35]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[#FFD43B] px-4 py-2 text-xs font-bold text-[#152C35] hover:bg-[#F2C41F] disabled:opacity-60"
              >
                {submitting ? "Creating..." : "Create Operator"}
              </button>
            </div>
          </form>
        </div>
      </dialog>

      <ConfirmDialog
        open={pendingToggleUser !== null}
        title={
          pendingToggleUser
            ? `${pendingToggleUser.status === "Active" ? "Deactivate" : "Activate"} ${pendingToggleUser.email}?`
            : ""
        }
        description={
          pendingToggleUser?.status === "Active"
            ? "Deactivated accounts immediately fail token validation on protected endpoints."
            : "Activating restores operator sign-in access."
        }
        confirmLabel={
          pendingToggleUser?.status === "Active" ? "Deactivate" : "Activate"
        }
        tone={pendingToggleUser?.status === "Active" ? "danger" : "teal"}
        busy={toggleBusy}
        onConfirm={handleConfirmToggle}
        onCancel={() => setPendingToggleUser(null)}
      />
    </div>
  );
}
