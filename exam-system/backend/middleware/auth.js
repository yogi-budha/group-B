const jwt = require('jsonwebtoken');
const User = require('../models/User');

const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    console.log('[AUTH_MIDDLEWARE] Verifying token for path:', req.path);
    
    if (!token) {
      console.error('[AUTH_MIDDLEWARE] FAILED: No token provided');
      return res.status(401).json({ message: 'No token, authorization denied' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret');
    console.log('[AUTH_MIDDLEWARE] Token verified for user:', decoded.id);
    
    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      console.error('[AUTH_MIDDLEWARE] FAILED: User not found:', decoded.id);
      return res.status(401).json({ message: 'Token is not valid' });
    }
    
    if (!user.isActive) {
      console.error('[AUTH_MIDDLEWARE] FAILED: Account deactivated for user:', decoded.id);
      return res.status(401).json({ message: 'Account is deactivated' });
    }

    console.log('[AUTH_MIDDLEWARE] Authorization successful for user:', user.email || user.name);
    req.user = user;
    next();
  } catch (err) {
    console.error('[AUTH_MIDDLEWARE] EXCEPTION:', err.message);
    res.status(401).json({ message: 'Token is not valid' });
  }
};

const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'Access denied: insufficient permissions' });
  }
  next();
};

module.exports = { auth, authorize };
