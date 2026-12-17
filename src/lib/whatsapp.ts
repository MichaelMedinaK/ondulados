export function whatsappLink(phone: string | null | undefined, message: string) {
  const number = phone?.trim().replace(/^\+/, "");
  if (!number || !/^[1-9]\d{7,14}$/.test(number)) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
