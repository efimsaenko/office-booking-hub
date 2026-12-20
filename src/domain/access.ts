import type { AppRole } from "./catalog";

type Profile = { id: string; appRole: AppRole };
export const roleNames = { employee: "Сотрудник", manager: "Руководитель", admin: "Офис-менеджер" };
export function permissions(user: Profile) {
  return {
    roomReport: user.appRole === "manager" || user.appRole === "admin",
    attendance: user.appRole === "admin",
    canAssign: (headId: string | null) =>
      (user.appRole === "manager" || user.appRole === "admin") && headId === user.id,
  };
}
