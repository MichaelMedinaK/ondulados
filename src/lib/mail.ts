// Reemplazar por un proveedor real (Resend, SES, SMTP) antes de producir.
export async function sendPasswordResetEmail(to: string, resetUrl: string) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("sendPasswordResetEmail: configurar un proveedor de correo.");
  }
  console.info(`[mail:dev] Restablecer contraseña de ${to}: ${resetUrl}`);
}
