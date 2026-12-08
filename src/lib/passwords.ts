import type { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";

const BCRYPT_ROUNDS = 12;

export const hashPassword = (plain: string) => bcrypt.hash(plain, BCRYPT_ROUNDS);

export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);

// Cambia la clave y revoca las sesiones y los enlaces de recuperación anteriores.
export async function updatePassword(where: Prisma.UserWhereInput & { id: string }, plain: string) {
  const passwordHash = await hashPassword(plain);
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where,
      data: { passwordHash, passwordVersion: { increment: 1 } },
    });
    if (count === 0) return false;

    await tx.passwordResetToken.deleteMany({ where: { userId: where.id } });
    return true;
  });
}
