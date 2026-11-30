import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

type Seed = {
  name: string;
  sets: { garment: string; fit?: string; ago: number; m: [string, number][] }[];
};

const DATA: Seed[] = [
  {
    name: "Ramesh Kumar",
    sets: [
      { garment: "Shirt", fit: "Slim fit", ago: 3, m: [["Shoulder", 16.5], ["Chest", 38], ["Waist", 34], ["Length", 28], ["Sleeve", 24]] },
      { garment: "Pant", fit: "Regular fit", ago: 3, m: [["Waist", 34], ["Hip", 40], ["Length", 40], ["Bottom", 17]] },
      { garment: "Shirt", fit: "Regular fit", ago: 140, m: [["Shoulder", 16], ["Chest", 37.5], ["Waist", 33], ["Length", 28], ["Sleeve", 24]] },
    ],
  },
  {
    name: "Sunita Devi",
    sets: [
      { garment: "Blouse", fit: "Slim fit", ago: 12, m: [["Chest", 34], ["Waist", 29], ["Shoulder", 14], ["Sleeve", 11.5], ["Length", 15]] },
      { garment: "Kurta", fit: "Loose fit", ago: 60, m: [["Shoulder", 14.5], ["Chest", 36], ["Hip", 38], ["Length", 42], ["Sleeve", 18]] },
    ],
  },
  {
    name: "Imran Sheikh",
    sets: [
      { garment: "Sherwani", fit: "Regular fit", ago: 25, m: [["Shoulder", 18], ["Chest", 42], ["Waist", 38], ["Length", 44], ["Sleeve", 25.5], ["Neck", 16]] },
    ],
  },
];

async function main() {
  const existing = await db.customer.count();
  if (existing > 0) {
    console.log(`Seed skipped: ${existing} customers already in the book.`);
    return;
  }
  for (const c of DATA) {
    await db.customer.create({
      data: {
        name: c.name,
        nameKey: c.name.toLowerCase(),
        createdAt: daysAgo(Math.max(...c.sets.map((s) => s.ago))),
        sets: {
          create: c.sets.map((s) => ({
            garment: s.garment,
            fit: s.fit ?? "",
            createdAt: daysAgo(s.ago),
            items: { create: s.m.map(([name, value], position) => ({ name, value, position })) },
          })),
        },
      },
    });
  }
  console.log(`Seeded ${DATA.length} example customers.`);
}

main().finally(() => db.$disconnect());
