import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { authConfig } from "./auth.config";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validations";

// Se distingue el motivo del rechazo a pedido del negocio (equipo interno, sin registro público),
// aceptando que revela qué usuarios existen.
export const LOGIN_ERROR_CODES = {
  userNotFound: "user_not_found",
  wrongPassword: "wrong_password",
  userInactive: "user_inactive",
} as const;

class UserNotFoundError extends CredentialsSignin {
  code = LOGIN_ERROR_CODES.userNotFound;
}
class WrongPasswordError extends CredentialsSignin {
  code = LOGIN_ERROR_CODES.wrongPassword;
}
class UserInactiveError extends CredentialsSignin {
  code = LOGIN_ERROR_CODES.userInactive;
}

// Credentials exige sesión JWT, por eso no se usa PrismaAdapter por ahora.
// Account/Session/VerificationToken ya existen en el schema para sumar OAuth después.
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { username: {}, password: {} },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.username },
          include: { role: true },
        });
        if (!user) throw new UserNotFoundError();
        if (!user.isActive) throw new UserInactiveError();
        if (!user.passwordHash) throw new WrongPasswordError();

        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!valid) throw new WrongPasswordError();

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role.name,
          permissions: user.role.permissions,
        };
      },
    }),
  ],
});
