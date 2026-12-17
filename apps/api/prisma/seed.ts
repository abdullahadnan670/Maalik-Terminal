import dotenv from 'dotenv';

dotenv.config({ path: '../../.env', override: true });

import {
  AgentVerificationStatus,
  AreaType,
  PrismaClient,
  PropertyAreaUnit,
  PropertyPurpose,
  PropertyStatus,
  PropertyType,
  ProviderVerificationStatus,
  UserRole,
  UserStatus,
} from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const areas = [
    {
      name: 'F-6',
      slug: 'f-6',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 73.0769,
      latitude: 33.7316,
    },
    {
      name: 'F-7',
      slug: 'f-7',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 73.0641,
      latitude: 33.7207,
    },
    {
      name: 'F-8',
      slug: 'f-8',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 73.0475,
      latitude: 33.7142,
    },
    {
      name: 'F-10',
      slug: 'f-10',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 73.0124,
      latitude: 33.6999,
    },
    {
      name: 'F-11',
      slug: 'f-11',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 72.9858,
      latitude: 33.6844,
    },
    {
      name: 'G-10',
      slug: 'g-10',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 73.0147,
      latitude: 33.6798,
    },
    {
      name: 'G-11',
      slug: 'g-11',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 72.9907,
      latitude: 33.6711,
    },
    {
      name: 'G-13',
      slug: 'g-13',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 72.9544,
      latitude: 33.6428,
    },
    {
      name: 'E-11',
      slug: 'e-11',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 72.9797,
      latitude: 33.7027,
    },
    {
      name: 'DHA',
      slug: 'dha',
      type: AreaType.society,
      city: 'Islamabad',
      longitude: 73.0431,
      latitude: 33.5479,
    },
    {
      name: 'Bahria Town',
      slug: 'bahria-town',
      type: AreaType.society,
      city: 'Rawalpindi',
      longitude: 73.1278,
      latitude: 33.4911,
    },
  ];

  for (const area of areas) {
    await prisma.area.upsert({
      where: { slug: area.slug },
      update: {
        name: area.name,
        type: area.type,
        city: area.city,
        active: true,
      },
      create: {
        name: area.name,
        slug: area.slug,
        type: area.type,
        city: area.city,
        active: true,
      },
    });

    await prisma.$executeRaw`
      UPDATE "Area"
      SET "location" = ST_SetSRID(ST_MakePoint(${area.longitude}, ${area.latitude}), 4326)
      WHERE "slug" = ${area.slug}
    `;
  }

  await prisma.user.upsert({
    where: { firebaseUid: 'seed-admin' },
    update: {
      name: 'Maalik Admin',
      roles: [UserRole.admin, UserRole.user],
      status: UserStatus.active,
    },
    create: {
      firebaseUid: 'seed-admin',
      name: 'Maalik Admin',
      email: 'admin@example.invalid',
      roles: [UserRole.admin, UserRole.user],
      language: 'en',
      status: UserStatus.active,
    },
  });

  const demoUser = await prisma.user.upsert({
    where: { firebaseUid: 'seed-demo-user' },
    update: {
      name: 'Demo User',
      roles: [UserRole.user],
      status: UserStatus.active,
    },
    create: {
      firebaseUid: 'seed-demo-user',
      name: 'Demo User',
      email: 'buyer@example.invalid',
      phone: '+923000000000',
      roles: [UserRole.user],
      language: 'en',
      status: UserStatus.active,
    },
  });

  await prisma.user.upsert({
    where: { firebaseUid: 'seed-moderator' },
    update: {
      name: 'Maalik Moderator',
      roles: [UserRole.moderator, UserRole.user],
      status: UserStatus.active,
    },
    create: {
      firebaseUid: 'seed-moderator',
      name: 'Maalik Moderator',
      email: 'moderator@example.invalid',
      roles: [UserRole.moderator, UserRole.user],
      language: 'en',
      status: UserStatus.active,
    },
  });

  const verifiedAgentUser = await prisma.user.upsert({
    where: { firebaseUid: 'seed-agent-verified' },
    update: {
      name: 'Tariq Mahmood',
      roles: [UserRole.agent, UserRole.user],
      status: UserStatus.active,
    },
    create: {
      firebaseUid: 'seed-agent-verified',
      name: 'Tariq Mahmood',
      email: 'tariq.agent@example.invalid',
      phone: '+923005551234',
      roles: [UserRole.agent, UserRole.user],
      language: 'en',
      status: UserStatus.active,
    },
  });

  const verifiedAgent = await prisma.agentProfile.upsert({
    where: { userId: verifiedAgentUser.id },
    update: {
      agencyName: 'Margalla Prime Realty',
      verificationStatus: AgentVerificationStatus.verified,
      verifiedAt: new Date(),
    },
    create: {
      userId: verifiedAgentUser.id,
      agencyName: 'Margalla Prime Realty',
      bio: 'Verified residential specialist serving F-6, F-10, F-11, and DHA Islamabad.',
      areasServed: ['F-6', 'F-10', 'F-11', 'DHA'],
      verificationStatus: AgentVerificationStatus.verified,
      verifiedAt: new Date(),
    },
  });

  const pendingAgentUser = await prisma.user.upsert({
    where: { firebaseUid: 'seed-agent-pending' },
    update: {
      name: 'Sana Ullah',
      roles: [UserRole.user],
      status: UserStatus.active,
    },
    create: {
      firebaseUid: 'seed-agent-pending',
      name: 'Sana Ullah',
      email: 'sana.agent@example.invalid',
      phone: '+923335559876',
      roles: [UserRole.user],
      language: 'ur',
      status: UserStatus.active,
    },
  });

  await prisma.agentProfile.upsert({
    where: { userId: pendingAgentUser.id },
    update: {},
    create: {
      userId: pendingAgentUser.id,
      agencyName: 'Capital Estate Advisors',
      bio: 'Plots and family homes across G-13 and Bahria Town.',
      areasServed: ['G-13', 'Bahria Town'],
      verificationStatus: AgentVerificationStatus.pending,
    },
  });

  const categories = [
    { slug: 'shifting', nameEn: 'Home shifting', nameUr: 'گھر شفٹنگ' },
    { slug: 'renovation', nameEn: 'Renovation', nameUr: 'تزئین و تعمیر' },
    {
      slug: 'interior-design',
      nameEn: 'Interior design',
      nameUr: 'انٹیریئر ڈیزائن',
    },
    { slug: 'electrician', nameEn: 'Electrician', nameUr: 'الیکٹریشن' },
    { slug: 'plumber', nameEn: 'Plumber', nameUr: 'پلمبر' },
  ];
  for (const cat of categories) {
    await prisma.serviceCategory.upsert({
      where: { slug: cat.slug },
      update: { nameEn: cat.nameEn, nameUr: cat.nameUr, active: true },
      create: { ...cat, active: true },
    });
  }

  const featureFlags = [
    {
      key: 'saved_search_digests',
      description: 'Enable daily saved-search email digest dispatch',
      enabled: true,
    },
    {
      key: 'public_services_beta',
      description: 'Show home services booking beta entry points',
      enabled: false,
    },
    {
      key: 'providers_require_verification',
      description: 'Hide service providers publicly until verified',
      enabled: true,
    },
  ];
  for (const flag of featureFlags) {
    await prisma.featureFlag.upsert({
      where: { key: flag.key },
      update: {},
      create: flag,
    });
  }

  const areaBySlug = new Map(
    (await prisma.area.findMany({ select: { id: true, slug: true } })).map(
      (a) => [a.slug, a.id],
    ),
  );

  const demoListings = [
    {
      id: '11111111-1111-4111-8111-111111111101',
      slug: 'f-11',
      purpose: PropertyPurpose.sale,
      type: PropertyType.house,
      title: '10 Marla Modern Corner House in F-11/2',
      description:
        'Newly built 10 marla solid-construction family house near F-11 Markaz with double kitchen, servant quarter, and solar backup.',
      pricePkr: 68500000,
      areaValue: 10,
      areaUnit: PropertyAreaUnit.marla,
      bedrooms: 5,
      bathrooms: 6,
      furnished: false,
      amenities: ['parking', 'solar', 'servant-quarter', 'lawn'],
      address: 'Street 14, F-11/2, Islamabad',
      longitude: 72.9865,
      latitude: 33.6852,
      status: PropertyStatus.active,
    },
    {
      id: '11111111-1111-4111-8111-111111111102',
      slug: 'f-6',
      purpose: PropertyPurpose.rent,
      type: PropertyType.house,
      title: '1 Kanal Upper Portion in F-6/3',
      description:
        'Bright 3-bedroom upper portion with independent entrance, Margalla Hills view, and covered car parking.',
      pricePkr: 320000,
      areaValue: 1,
      areaUnit: PropertyAreaUnit.kanal,
      bedrooms: 3,
      bathrooms: 3,
      furnished: true,
      amenities: ['parking', 'balcony', 'security'],
      address: 'Street 5, F-6/3, Islamabad',
      longitude: 73.0772,
      latitude: 33.7321,
      status: PropertyStatus.active,
    },
    {
      id: '11111111-1111-4111-8111-111111111103',
      slug: 'e-11',
      purpose: PropertyPurpose.rent,
      type: PropertyType.flat,
      title: '2-Bedroom Furnished Apartment in E-11/2',
      description:
        'Ready-to-move 2-bed apartment with elevator, standby generator, and 24/7 gated security.',
      pricePkr: 115000,
      areaValue: 1250,
      areaUnit: PropertyAreaUnit.sqft,
      bedrooms: 2,
      bathrooms: 2,
      furnished: true,
      amenities: ['elevator', 'backup-power', 'security'],
      address: 'Main Double Road, E-11/2, Islamabad',
      longitude: 72.9801,
      latitude: 33.7032,
      status: PropertyStatus.active,
    },
    {
      id: '11111111-1111-4111-8111-111111111104',
      slug: 'g-13',
      purpose: PropertyPurpose.sale,
      type: PropertyType.house,
      title: '7 Marla Designer Home in G-13/1',
      description:
        'Well-maintained 7 marla double-unit house walking distance from schools and Kashmir Highway access.',
      pricePkr: 39500000,
      areaValue: 7,
      areaUnit: PropertyAreaUnit.marla,
      bedrooms: 4,
      bathrooms: 5,
      furnished: false,
      amenities: ['parking', 'gas', 'water-bore'],
      address: 'Street 42, G-13/1, Islamabad',
      longitude: 72.9551,
      latitude: 33.6435,
      status: PropertyStatus.active,
    },
    {
      id: '11111111-1111-4111-8111-111111111105',
      slug: 'dha',
      purpose: PropertyPurpose.sale,
      type: PropertyType.plot,
      title: '1 Kanal Level Residential Plot in DHA Phase 2',
      description:
        'Possession-ready level plot on a 50-foot boulevard close to Central Park and Giga Mall.',
      pricePkr: 46000000,
      areaValue: 1,
      areaUnit: PropertyAreaUnit.kanal,
      bedrooms: null,
      bathrooms: null,
      furnished: null,
      amenities: ['possession', 'gated-community'],
      address: 'Sector F, DHA Phase 2, Islamabad',
      longitude: 73.0442,
      latitude: 33.5485,
      status: PropertyStatus.active,
    },
    {
      id: '11111111-1111-4111-8111-111111111106',
      slug: 'bahria-town',
      purpose: PropertyPurpose.sale,
      type: PropertyType.house,
      title: '10 Marla Brand New House in Bahria Town Phase 7',
      description:
        'Contemporary elevation, imported tiles, spacious basement lounge, and proximity to commercial hub.',
      pricePkr: 42000000,
      areaValue: 10,
      areaUnit: PropertyAreaUnit.marla,
      bedrooms: 5,
      bathrooms: 6,
      furnished: false,
      amenities: ['parking', 'gated-community', 'basement'],
      address: 'Bahria Town Phase 7, Rawalpindi',
      longitude: 73.1282,
      latitude: 33.4918,
      status: PropertyStatus.active,
    },
    {
      id: '11111111-1111-4111-8111-111111111107',
      slug: 'f-10',
      purpose: PropertyPurpose.rent,
      type: PropertyType.commercial,
      title: 'Commercial Office Floor in F-10 Markaz',
      description:
        'Open-plan 1,800 sq ft office floor ideal for software teams or consultancies with dedicated parking.',
      pricePkr: 280000,
      areaValue: 1800,
      areaUnit: PropertyAreaUnit.sqft,
      bedrooms: null,
      bathrooms: 2,
      furnished: false,
      amenities: ['elevator', 'backup-power', 'parking'],
      address: 'F-10 Markaz, Islamabad',
      longitude: 73.0128,
      latitude: 33.7002,
      status: PropertyStatus.pending,
    },
  ];

  const now = new Date();
  for (const item of demoListings) {
    await prisma.property.upsert({
      where: { id: item.id },
      update: {},
      create: {
        id: item.id,
        ownerUserId: verifiedAgentUser.id,
        agentProfileId: verifiedAgent.id,
        areaId: areaBySlug.get(item.slug) ?? null,
        purpose: item.purpose,
        type: item.type,
        title: item.title,
        description: item.description,
        pricePkr: item.pricePkr,
        areaValue: item.areaValue,
        areaUnit: item.areaUnit,
        bedrooms: item.bedrooms,
        bathrooms: item.bathrooms,
        furnished: item.furnished,
        amenities: item.amenities,
        address: item.address,
        status: item.status,
        verifiedAt: item.status === PropertyStatus.active ? now : null,
        publishedAt: item.status === PropertyStatus.active ? now : null,
      },
    });
    await prisma.$executeRaw`
      UPDATE "Property"
      SET "location" = ST_SetSRID(ST_MakePoint(${item.longitude}, ${item.latitude}), 4326)
      WHERE "id" = ${item.id}::uuid
    `;
  }

  await prisma.favorite.upsert({
    where: {
      userId_propertyId: {
        userId: demoUser.id,
        propertyId: '11111111-1111-4111-8111-111111111101',
      },
    },
    update: {},
    create: {
      userId: demoUser.id,
      propertyId: '11111111-1111-4111-8111-111111111101',
    },
  });

  const electricianUser = await prisma.user.upsert({
    where: { firebaseUid: 'seed-provider-electrician' },
    update: {
      name: 'Bilal Electric Works',
      roles: [UserRole.provider, UserRole.user],
      status: UserStatus.active,
    },
    create: {
      firebaseUid: 'seed-provider-electrician',
      name: 'Bilal Electric Works',
      email: 'bilal.electric@example.invalid',
      phone: '+923125551122',
      roles: [UserRole.provider, UserRole.user],
      language: 'ur',
      status: UserStatus.active,
    },
  });

  await prisma.providerProfile.upsert({
    where: { userId: electricianUser.id },
    update: {},
    create: {
      userId: electricianUser.id,
      businessName: 'Islamabad Spark Electricians',
      categories: ['electrician'],
      bio: 'Licensed home wiring, UPS/solar inverter setup, and emergency electrical repair across F and G sectors.',
      serviceAreas: ['F-6', 'F-7', 'F-10', 'F-11', 'G-10', 'G-11', 'G-13'],
      verificationStatus: ProviderVerificationStatus.verified,
      verifiedAt: now,
      ratingAvg: 4.8,
      ratingCount: 14,
    },
  });

  const plumberUser = await prisma.user.upsert({
    where: { firebaseUid: 'seed-provider-plumber' },
    update: {
      name: 'Kamran Plumbing Services',
      roles: [UserRole.provider, UserRole.user],
      status: UserStatus.active,
    },
    create: {
      firebaseUid: 'seed-provider-plumber',
      name: 'Kamran Plumbing Services',
      email: 'kamran.plumber@example.invalid',
      phone: '+923215553344',
      roles: [UserRole.provider, UserRole.user],
      language: 'en',
      status: UserStatus.active,
    },
  });

  await prisma.providerProfile.upsert({
    where: { userId: plumberUser.id },
    update: {},
    create: {
      userId: plumberUser.id,
      businessName: 'Capital Flow Plumbing',
      categories: ['plumber'],
      bio: 'Leak detection, geyser installation, water motor & tank maintenance in Islamabad and Rawalpindi.',
      serviceAreas: ['F-10', 'F-11', 'E-11', 'DHA', 'Bahria Town'],
      verificationStatus: ProviderVerificationStatus.verified,
      verifiedAt: now,
      ratingAvg: 4.7,
      ratingCount: 9,
    },
  });

  const existingConversation = await prisma.conversation.findUnique({
    where: {
      propertyId_buyerUserId: {
        propertyId: '11111111-1111-4111-8111-111111111101',
        buyerUserId: demoUser.id,
      },
    },
  });
  if (!existingConversation) {
    await prisma.conversation.create({
      data: {
        propertyId: '11111111-1111-4111-8111-111111111101',
        buyerUserId: demoUser.id,
        sellerUserId: verifiedAgentUser.id,
        messages: {
          create: [
            {
              senderUserId: demoUser.id,
              body: 'Assalam o Alaikum, is the F-11/2 corner house available for a weekend visit?',
            },
            {
              senderUserId: verifiedAgentUser.id,
              body: 'Wa Alaikum Assalam! Yes, Saturday afternoon works well. What time suits you?',
            },
          ],
        },
      },
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
