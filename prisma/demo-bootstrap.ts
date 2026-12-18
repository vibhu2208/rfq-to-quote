import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const DEMO_EMAIL = "demo@rfq.local";
const DEMO_PASSWORD = "rfqdemo5373";

const prisma = new PrismaClient({
  datasources: {
    db: { url: process.env.DEMO_DATABASE_URL },
  },
});

async function main() {
  if (!process.env.DEMO_DATABASE_URL?.trim()) {
    throw new Error("DEMO_DATABASE_URL is not set");
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const demo = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: { passwordHash, name: "Demo" },
    create: { email: DEMO_EMAIL, name: "Demo", passwordHash },
  });

  const organisation = await prisma.organisation.upsert({
    where: { code: "DEFAULT" },
    update: { name: "Demo Organisation", status: "ACTIVE" },
    create: {
      code: "DEFAULT",
      name: "Demo Organisation",
      inventoryPolicy: "WEIGHTED_AVERAGE",
      policyMetadata: {
        inventoryValuation: "WEIGHTED_AVERAGE",
        negativeStockAllowed: false,
        costingPrecision: 4,
      },
    },
  });

  const legalEntity = await prisma.legalEntity.upsert({
    where: {
      organisationId_legalName: {
        organisationId: organisation.id,
        legalName: "Demo Organisation",
      },
    },
    update: { active: true },
    create: {
      organisationId: organisation.id,
      name: "Demo Organisation",
      legalName: "Demo Organisation",
      entityType: "PROPRIETORSHIP",
    },
  });

  const gstRegistration = await prisma.gSTRegistration.upsert({
    where: { gstin: "29AAAAA0000A1Z5" },
    update: { legalEntityId: legalEntity.id, active: true },
    create: {
      legalEntityId: legalEntity.id,
      gstin: "29AAAAA0000A1Z5",
      stateCode: "29",
      tradeName: "Demo Organisation",
    },
  });

  const location = await prisma.businessLocation.upsert({
    where: {
      gstRegistrationId_code: {
        gstRegistrationId: gstRegistration.id,
        code: "HO",
      },
    },
    update: { active: true, isPrimary: true },
    create: {
      gstRegistrationId: gstRegistration.id,
      code: "HO",
      name: "Head Office",
      addressLine1: "Demo address",
      city: "Bengaluru",
      state: "Karnataka",
      stateCode: "29",
      postalCode: "560001",
      isPrimary: true,
    },
  });

  const adminRole = await prisma.role.upsert({
    where: {
      organisationId_code: {
        organisationId: organisation.id,
        code: "ADMIN",
      },
    },
    update: { name: "Administrator" },
    create: {
      organisationId: organisation.id,
      code: "ADMIN",
      name: "Administrator",
      description: "Full organisation administration",
      system: true,
    },
  });

  const membership = await prisma.organisationMembership.upsert({
    where: {
      organisationId_userId: {
        organisationId: organisation.id,
        userId: demo.id,
      },
    },
    update: { status: "ACTIVE", joinedAt: new Date() },
    create: {
      organisationId: organisation.id,
      userId: demo.id,
      status: "ACTIVE",
      joinedAt: new Date(),
    },
  });

  await prisma.membershipRole.upsert({
    where: {
      membershipId_roleId: {
        membershipId: membership.id,
        roleId: adminRole.id,
      },
    },
    update: {},
    create: { membershipId: membership.id, roleId: adminRole.id },
  });

  await prisma.warehouse.upsert({
    where: {
      organisationId_code: {
        organisationId: organisation.id,
        code: "MAIN",
      },
    },
    update: {
      gstRegistrationId: gstRegistration.id,
      businessLocationId: location.id,
      active: true,
    },
    create: {
      organisationId: organisation.id,
      gstRegistrationId: gstRegistration.id,
      businessLocationId: location.id,
      code: "MAIN",
      name: "Main Warehouse",
      valuationMethod: "WEIGHTED_AVERAGE",
      policyMetadata: { negativeStockAllowed: false, costingPrecision: 4 },
    },
  });

  const products = await prisma.product.count();
  const users = await prisma.user.count();
  console.log(JSON.stringify({ demo: DEMO_EMAIL, users, products }));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "demo bootstrap failed");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
