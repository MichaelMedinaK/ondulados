import type { NextAuthConfig } from "next-auth";
import { ROLE_ROUTES } from "@/lib/permissions";

// Rutas solo para visitantes: un usuario con sesión es redirigido a "/".
const GUEST_PATHS = ["/login", "/register", "/forgot-password"];
// Accesibles con o sin sesión.
const OPEN_PATHS = ["/reset-password"];

const matches = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

// Config compatible con Edge (sin Prisma ni bcrypt): la usa el middleware y auth.ts.
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  providers: [],
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const { pathname } = nextUrl;
      const user = auth?.user;

      if (OPEN_PATHS.some((p) => matches(pathname, p))) return true;

      if (GUEST_PATHS.some((p) => matches(pathname, p))) {
        return user ? Response.redirect(new URL("/", nextUrl)) : true;
      }

      if (!user) return false; // redirige a pages.signIn

      const restricted = Object.entries(ROLE_ROUTES).find(([prefix]) =>
        matches(pathname, prefix),
      );
      if (restricted && !restricted[1].includes(user.role)) {
        return Response.redirect(new URL("/", nextUrl));
      }
      return true;
    },
    jwt({ token, user }) {
      if (user) {
        token.id = user.id!;
        token.role = user.role;
        token.permissions = user.permissions;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.id;
      session.user.role = token.role;
      session.user.permissions = token.permissions;
      return session;
    },
  },
} satisfies NextAuthConfig;
