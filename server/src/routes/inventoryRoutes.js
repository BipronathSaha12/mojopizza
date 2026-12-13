import { Router } from 'express';
import { getBuilderOptions } from '../controllers/inventoryController.js';

const router = Router();

router.get('/options', getBuilderOptions);

export default router;
