import type { NextAuthConfig } from "next-auth";

// Rutas solo para visitantes: un usuario con sesión es redirigido al panel.
const GUEST_PATHS = ["/login", "/forgot-password"];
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
      const userId = auth?.user.id;

      if (pathname === "/" || OPEN_PATHS.some((p) => matches(pathname, p))) return true;

      if (GUEST_PATHS.some((p) => matches(pathname, p))) {
        return userId ? Response.redirect(new URL("/gestion", nextUrl)) : true;
      }

      return !!userId; // El servidor valida el rol actual antes de leer datos o ejecutar acciones.
    },
    jwt({ token, user }) {
      if (user) {
        token.id = user.id!;
        token.passwordVersion = user.passwordVersion;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.id;
      // Las sesiones emitidas antes de la migración empiezan en la versión inicial.
      session.user.passwordVersion = token.passwordVersion ?? 0;
      return session;
    },
  },
} satisfies NextAuthConfig;
