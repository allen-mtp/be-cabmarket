import { Router } from 'express';
import { memberController } from '../controllers/member.controller.js';
import { auth } from '../middlewares/auth.middleware.js';
import { validate, validateQuery } from '../middlewares/validate.middleware.js';
import {
  settleMemberSchema,
  spendingQuerySchema,
  updateMembersSchema,
} from '../schemas/member.schema.js';

/**
 * Member (roster) routes — đều cần auth.
 *   GET /api/members  -> danh sách thành viên
 *   PUT /api/members  -> ghi đè toàn bộ danh sách
 */
const router = Router();

router.use(auth);

router.get('/balances', memberController.balances);
router.get('/spending', validateQuery(spendingQuerySchema), memberController.spending);
router.put('/settle', validate(settleMemberSchema), memberController.settle);

router.get('/', memberController.list);
router.put('/', validate(updateMembersSchema), memberController.update);

export default router;
