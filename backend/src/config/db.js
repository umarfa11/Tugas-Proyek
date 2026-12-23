const { PrismaClient } = require('@prisma/client');

// Prevent multiple instances of Prisma Client (including warm serverless invocations)
const prisma = global.prisma || new PrismaClient();
global.prisma = prisma;

module.exports = prisma;
