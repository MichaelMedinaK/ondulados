import type { DefaultSession } from "next-auth";
import type { Permission, RoleName } from "@/lib/permissions";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: RoleName;
      permissions: Permission[];
    } & DefaultSession["user"];
  }

  interface User {
    role: RoleName;
    permissions: Permission[];
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id: string;
    role: RoleName;
    permissions: Permission[];
  }
}
