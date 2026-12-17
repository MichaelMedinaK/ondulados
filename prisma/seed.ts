import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  ROLE_DESCRIPTIONS,
  ROLE_NAMES,
  ROLE_PERMISSIONS,
} from "../src/lib/permissions";

const prisma = new PrismaClient();

const DEMO_PRODUCTS = [
  { name: "Ondulado clásico", sku: "OND-001", category: "Salado", price: 2500, stock: 40, minStock: 10 },
  { name: "Ondulado de queso", sku: "OND-002", category: "Salado", price: 2900, stock: 25, minStock: 10 },
  { name: "Ondulado de dulce de leche", sku: "OND-003", category: "Dulce", price: 2800, stock: 4, minStock: 8 },
  { name: "Gaseosa 500 ml", sku: "BEB-001", category: "Bebidas", price: 1800, stock: 30, minStock: 12 },
  { name: "Agua mineral 500 ml", sku: "BEB-002", category: "Bebidas", price: 1500, stock: 0, minStock: 12 },
  { name: "Combo familiar x6", sku: "CMB-001", category: "Combos", price: 14500, stock: 12, minStock: 3, packUnits: 6 },
];

async function main() {
  for (const name of ROLE_NAMES) {
    const data = {
      description: ROLE_DESCRIPTIONS[name],
      permissions: [...ROLE_PERMISSIONS[name]],
    };
    await prisma.role.upsert({ where: { name }, update: data, create: { name, ...data } });
  }

  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn("SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD no definidos: se omite el ADMIN inicial.");
    return;
  }

  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: "ADMIN" } });
  await prisma.user.upsert({
    where: { email },
    update: { roleId: adminRole.id },
    create: {
      email,
      name: "Administrador",
      passwordHash: await bcrypt.hash(password, 12),
      roleId: adminRole.id,
    },
  });
  console.info(`Seed OK. Admin: ${email}`);

  if (process.env.SEED_DEMO_DATA === "true") {
    for (const { sku, stock, minStock, packUnits = 1, ...data } of DEMO_PRODUCTS) {
      await prisma.product.upsert({
        where: { sku },
        update: {},
        create: {
          sku, ...data, packUnits,
          stockItem: { create: { name: data.name, stock: stock * packUnits, minStock: minStock * packUnits } },
        },
      });
    }
    console.info(`Productos demo: ${DEMO_PRODUCTS.length}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
