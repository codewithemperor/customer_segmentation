import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";

async function main() {
  const email = "admin@segment.local";
  const password = "password123";
  const name = "Project Admin";

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Seed user already exists: ${email}`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await db.user.create({
    data: { email, name, passwordHash, role: "admin" },
  });

  console.log(`Seeded demo user: ${email} / ${password}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
