import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import {
  CommonStatus,
  MemoryScope,
  UserRole,
} from '../src/constants/enums';

// 种子数据：创建一个测试门店 + 一个测试用户 + 用户-门店关系。
// 幂等：可重复执行（基于唯一键 upsert）。
const prisma = new PrismaClient();

const TEST_STORE_CODE = 'DEMO-STORE-001';
const TEST_USERNAME = 'demo_doctor';
const TEST_PASSWORD = 'demo123456'; // 仅本地测试用

async function main() {
  // 1. 测试门店
  const store = await prisma.store.upsert({
    where: { code: TEST_STORE_CODE },
    update: {},
    create: {
      name: '示范宠物医院（测试店）',
      code: TEST_STORE_CODE,
      city: '上海',
      address: '上海市示范路 1 号',
      phone: '021-00000000',
      status: CommonStatus.ACTIVE,
    },
  });

  // 2. 测试用户（密码哈希存储）
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);
  const user = await prisma.user.upsert({
    where: { username: TEST_USERNAME },
    update: {
      currentStoreId: store.id,
    },
    create: {
      username: TEST_USERNAME,
      passwordHash,
      phone: '13800000000',
      nickname: '测试医生',
      role: UserRole.DOCTOR,
      position: '主治医师',
      city: '上海',
      currentStoreId: store.id,
      isDirector: false,
      status: CommonStatus.ACTIVE,
    },
  });

  // 3. 用户-门店关系（设为默认门店）
  await prisma.userStoreRelation.upsert({
    where: { userId_storeId: { userId: user.id, storeId: store.id } },
    update: { isDefault: true },
    create: {
      userId: user.id,
      storeId: store.id,
      role: UserRole.DOCTOR,
      isDefault: true,
    },
  });

  // 4. 一条示例记忆（演示 memories 表可用，非必须）
  const existingMemory = await prisma.memory.findFirst({
    where: { userId: user.id, key: 'seed_welcome', deletedAt: null },
  });
  if (!existingMemory) {
    await prisma.memory.create({
      data: {
        userId: user.id,
        storeId: store.id,
        scope: MemoryScope.USER,
        key: 'seed_welcome',
        title: '欢迎使用',
        content: '这是一条种子记忆，用于验证 memories 表写入。',
        source: 'seed',
      },
    });
  }

  console.log('✅ Seed 完成');
  console.log(`   门店: ${store.name} (id=${store.id})`);
  console.log(`   用户: ${user.username} (id=${user.id})`);
  console.log(`   登录: 用户名 ${TEST_USERNAME} / 密码 ${TEST_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error('❌ Seed 失败:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
