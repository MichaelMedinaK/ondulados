import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      passwordVersion: number;
    } & DefaultSession["user"];
  }

  interface User {
    passwordVersion: number;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id: string;
    passwordVersion?: number;
  }
}
