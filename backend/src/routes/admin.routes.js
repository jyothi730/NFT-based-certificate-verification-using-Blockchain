import express from 'express';
import { z } from 'zod';
import { authenticate, authorize } from '../middleware/auth.js';
import { USER_ROLES, User } from '../models/User.js';
import { Certificate } from '../models/Certificate.js';

const router = express.Router();

router.use(authenticate, authorize(USER_ROLES.ADMIN));

router.get('/users', async (req, res, next) => {
  try {
    const users = await User.find().select('-passwordHash');
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

const updateRoleSchema = z.object({ role: z.enum([USER_ROLES.ADMIN, USER_ROLES.ISSUER, USER_ROLES.VERIFIER]) });

router.patch('/users/:id/role', async (req, res, next) => {
  try {
    const { role } = updateRoleSchema.parse(req.body);
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select('-passwordHash');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ message: 'Invalid input', issues: err.issues });
    next(err);
  }
});

router.post('/issuers/:id/approve', async (req, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { approvalStatus: 'approved', approvedAt: new Date() },
      { new: true }
    ).select('-passwordHash');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.post('/issuers/:id/reject', async (req, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { approvalStatus: 'rejected' },
      { new: true }
    ).select('-passwordHash');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.delete('/users/:id', async (req, res, next) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id).select('-passwordHash');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ message: 'User deleted successfully', user });
  } catch (err) {
    next(err);
  }
});


router.get('/stats', async (req, res, next) => {
  try {
    const totalCertificates = await Certificate.countDocuments();
    const totalIssuers = await User.countDocuments({ role: USER_ROLES.ISSUER });
    const pendingIssuers = await User.countDocuments({ role: USER_ROLES.ISSUER, approvalStatus: 'pending' });
    
    const stats = {
      totalCertificates,
      totalIssuers,
      pendingIssuers,
      totalVerified: totalCertificates, // Fallback
      nftsMinted: await Certificate.countDocuments({ tokenId: { $exists: true, $ne: null } })
    };
    
    res.json({ stats });
  } catch (err) {
    next(err);
  }
});

export default router;


