import { Router } from 'express';
import healthRouter from './health';
import authRouter from './auth';
import memoryRouter from './memory';
import recordingsRouter from './recordings';
import generationResultsRouter from './generation-results';
import todosRouter from './todos';
import customToolsRouter from './custom-tools';
import projectsRouter from './projects';
import auditLogsRouter from './audit-logs';

/**
 * 业务路由聚合。后续任务卡 (AI 生成 / 待办等) 在此挂载。
 */
const router = Router();

router.use(healthRouter);
router.use('/auth', authRouter);
router.use('/memory', memoryRouter);
router.use('/recordings', recordingsRouter);
router.use('/generation-results', generationResultsRouter);
router.use('/todos', todosRouter);
router.use('/custom-tools', customToolsRouter);
router.use('/projects', projectsRouter);
router.use('/audit-logs', auditLogsRouter);

export default router;
