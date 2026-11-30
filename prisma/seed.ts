import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const isoDay = (ahead: number) => {
  const d = new Date(Date.now() + ahead * 86_400_000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

type Seed = {
  name: string;
  phone: string;
  sets: { garment: string; fit?: string; ago: number; due?: number; done?: boolean; m: [string, number][] }[];
};

const DATA: Seed[] = [
  {
    name: "Ramesh Kumar",
    phone: "9876501234",
    sets: [
      { garment: "Shirt", fit: "Slim fit", ago: 3, due: 2, m: [["Shoulder", 16.5], ["Chest", 38], ["Waist", 34], ["Length", 28], ["Sleeve", 24]] },
      { garment: "Pant", fit: "Regular fit", ago: 3, due: 2, m: [["Waist", 34], ["Hip", 40], ["Length", 40], ["Bottom", 17]] },
      { garment: "Shirt", fit: "Regular fit", ago: 140, done: true, m: [["Shoulder", 16], ["Chest", 37.5], ["Waist", 33], ["Length", 28], ["Sleeve", 24]] },
    ],
  },
  {
    name: "Sunita Devi",
    phone: "9812345670",
    sets: [
      { garment: "Blouse", fit: "Slim fit", ago: 12, due: 2, m: [["Chest", 34], ["Waist", 29], ["Shoulder", 14], ["Sleeve", 11.5], ["Length", 15]] },
      { garment: "Kurta", fit: "Loose fit", ago: 60, done: true, m: [["Shoulder", 14.5], ["Chest", 36], ["Hip", 38], ["Length", 42], ["Sleeve", 18]] },
    ],
  },
  {
    name: "Imran Sheikh",
    phone: "9988776655",
    sets: [
      { garment: "Sherwani", fit: "Regular fit", ago: 25, due: 5, m: [["Shoulder", 18], ["Chest", 42], ["Waist", 38], ["Length", 44], ["Sleeve", 25.5], ["Neck", 16]] },
    ],
  },
];

async function main() {
  const existing = await db.profile.count();
  if (existing > 0) {
    console.log(`Seed skipped: ${existing} shop(s) already exist.`);
    return;
  }
  // A demo shop: sign in with phone 9000000000 to see the example customers.
  const shop = await db.profile.create({
    data: { name: "Demo Tailor", phone: "9000000000", location: "Pune", language: "en" },
  });
  for (const c of DATA) {
    await db.customer.create({
      data: {
        profileId: shop.id,
        name: c.name,
        nameKey: c.name.toLowerCase(),
        phone: c.phone,
        createdAt: daysAgo(Math.max(...c.sets.map((s) => s.ago))),
        sets: {
          create: c.sets.map((s) => ({
            garment: s.garment,
            fit: s.fit ?? "",
            dueOn: s.due !== undefined ? isoDay(s.due) : null,
            delivered: s.done ?? false,
            createdAt: daysAgo(s.ago),
            items: { create: s.m.map(([name, value], position) => ({ name, value, position })) },
          })),
        },
      },
    });
  }
  console.log(`Seeded demo shop (phone 9000000000) with ${DATA.length} example customers.`);
}

main().finally(() => db.$disconnect());
