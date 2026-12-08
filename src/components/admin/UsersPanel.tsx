"use client";

import { KeyRound, UserPlus } from "lucide-react";
import { useState, useTransition } from "react";
import { changeUserRole, createUser, setUserActive } from "@/actions/users";
import { cn } from "@/lib/cn";
import { ROLE_DESCRIPTIONS, ROLE_NAMES, type RoleName } from "@/lib/permissions";
import type { ActionResult, UserDTO } from "@/types";
import { UpdatePasswordForm } from "@/components/auth/UpdatePasswordForm";
import { PasswordField, TextField } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

interface Props {
  users: UserDTO[];
  currentUserId: string;
}

const EMPTY_FORM = { name: "", username: "", password: "", role: "OPERADOR" as RoleName };

export function UsersPanel({ users, currentUserId }: Props) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [form, setForm] = useState(EMPTY_FORM);
  const [resetting, setResetting] = useState<UserDTO | null>(null);

  const run = (task: () => Promise<ActionResult>, successMessage: string, onSuccess?: () => void) =>
    startTransition(async () => {
      const result = await task();
      if (!result.ok) return toast.error(result.error);
      onSuccess?.();
      toast.success(successMessage);
    });

  const onCreate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    run(() => createUser(form), "Usuario creado.", () => setForm(EMPTY_FORM));
  };

  const setField = (field: keyof typeof EMPTY_FORM) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-extrabold">Usuarios</h2>

      <section aria-labelledby="new-user-title" className="card">
        <h3 id="new-user-title" className="mb-4 flex items-center gap-2 text-lg font-extrabold">
          <UserPlus aria-hidden="true" className="h-5 w-5" />
          Crear usuario
        </h3>
        <form onSubmit={onCreate} className="grid gap-4 sm:grid-cols-2">
          <TextField label="Nombre" autoComplete="off" required value={form.name} onChange={setField("name")} />
          <TextField
            label="Usuario"
            autoComplete="off"
            autoCapitalize="none"
            required
            hint="Puede ser un correo o un nombre simple, sin espacios."
            value={form.username}
            onChange={setField("username")}
          />
          <PasswordField
            label="Contraseña inicial"
            autoComplete="new-password"
            required
            hint="Mínimo 8 caracteres, con letras y números."
            value={form.password}
            onChange={setField("password")}
          />
          <div>
            <label htmlFor="new-user-role" className="label">Rol</label>
            <select
              id="new-user-role"
              className="input"
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as RoleName }))}
            >
              {ROLE_NAMES.map((role) => (
                <option key={role} value={role}>{role} — {ROLE_DESCRIPTIONS[role]}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <button type="submit" disabled={pending} className="btn-primary w-full sm:w-auto">
              {pending && <Spinner />}
              Crear usuario
            </button>
          </div>
        </form>
      </section>

      <section aria-labelledby="user-list-title" className="space-y-3">
        <h3 id="user-list-title" className="text-lg font-extrabold">Usuarios existentes ({users.length})</h3>
        <ul className="space-y-3">
          {users.map((user) => {
            const isSelf = user.id === currentUserId;
            return (
              <li
                key={user.id}
                className={cn(
                  "card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
                  !user.isActive && "opacity-70",
                )}
              >
                <div className="min-w-0">
                  <p className="truncate font-bold">
                    {user.name ?? user.username}
                    {isSelf && <span className="ml-2 text-xs font-semibold text-fg/70">(tú)</span>}
                  </p>
                  <p className="truncate text-sm text-fg/80">{user.username}</p>
                  {!user.isActive && <p className="text-xs font-bold text-danger">Desactivado</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!isSelf && (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={pending}
                      onClick={() => setResetting(user)}
                    >
                      <KeyRound aria-hidden="true" className="h-4 w-4" />
                      Restablecer contraseña
                    </button>
                  )}
                  <select
                    aria-label={`Rol de ${user.username}`}
                    className="input w-auto"
                    value={user.role}
                    disabled={isSelf || pending}
                    onChange={(e) =>
                      run(
                        () => changeUserRole({ userId: user.id, role: e.target.value as RoleName }),
                        "Rol actualizado.",
                      )
                    }
                  >
                    {ROLE_NAMES.map((role) => (
                      <option key={role} value={role}>{role}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={isSelf || pending}
                    className={user.isActive ? "btn-danger" : "btn-secondary"}
                    onClick={() =>
                      run(
                        () => setUserActive({ userId: user.id, isActive: !user.isActive }),
                        user.isActive ? "Usuario desactivado." : "Usuario activado.",
                      )
                    }
                  >
                    {user.isActive ? "Desactivar" : "Activar"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      <Sheet
        open={resetting !== null}
        onClose={() => setResetting(null)}
        title="Restablecer contraseña"
        description={resetting ? `La cuenta ${resetting.username} deberá volver a iniciar sesión con la nueva contraseña.` : undefined}
      >
        {resetting && <UpdatePasswordForm key={resetting.id} userId={resetting.id} />}
      </Sheet>
    </div>
  );
}
