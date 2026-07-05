import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const hastane = await prisma.customerCategory.create({
    data: { name: 'Hastane' },
  });
  await prisma.customerCategory.create({ data: { name: 'Diğer' } });

  const sutlac = await prisma.product.create({
    data: {
      name: 'Sütlaç',
      ingredients: 'Süt, pirinç, şeker',
      price: 25.0,
      info: [
        { label: 'Raf Ömrü', value: '5 gün' },
        { label: 'Saklama', value: '+4°C' },
      ],
    },
  });

  const musteri = await prisma.customer.create({
    data: {
      name: 'Acıbadem Hastanesi',
      categoryId: hastane.id,
      latitude: 41.0082,
      longitude: 28.9784,
      addressText: 'İstanbul',
    },
  });

  await prisma.order.create({
    data: {
      customerId: musteri.id,
      orderDate: new Date(),
      vatRate: 20,
      items: { create: [{ productId: sutlac.id, quantity: 20 }] },
    },
  });

  await prisma.courier.create({
    data: {
      fullName: 'Ahmet Yılmaz',
      phone: '05001234567',
      email: 'ahmet@example.com',
      vehiclePlate: '34ABC123',
    },
  });

  // eslint-disable-next-line no-console
  console.log('Örnek veriler eklendi.');
}

main()
  .catch((e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
