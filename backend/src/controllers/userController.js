const User = require('../models/User');
const Location = require('../models/Location');
const { successResponse, errorResponse } = require('../utils/response');
const { logAudit } = require('../middleware/audit');
const { validatePassword } = require('../utils/passwordValidator');
const { canAccessLocation } = require('../utils/locationScope');

const isCallerSystemAdmin = (caller) => {
  if (!caller) return true;
  const callerRole = (caller.role || '').toUpperCase();
  return (
    callerRole === 'SYSTEM_ADMIN' ||
    callerRole === 'ADMIN' ||
    caller.username === 'admin' ||
    !caller.role
  );
};

const assertCallerCanManageUser = async (caller, targetUser, newRole = null, newLocationId = null) => {
  if (!caller || isCallerSystemAdmin(caller)) return null;

  const callerRole = (caller.role || '').toUpperCase();
  if (callerRole !== 'WOREDA_OFFICER') {
    return 'Unauthorized to manage staff accounts';
  }

  const allowedRoles = ['KEBELE_OFFICER', 'STOREKEEPER', 'STORE_MANAGER'];
  if (targetUser && !allowedRoles.includes((targetUser.role || '').toUpperCase())) {
    return 'Woreda Officers can only manage Kebele Record Officers and Cooperative Storekeepers';
  }
  if (newRole && !allowedRoles.includes(newRole.toUpperCase())) {
    return 'Woreda Officers can only assign Kebele Record Officer or Cooperative Storekeeper roles';
  }

  if (targetUser && targetUser.locationId) {
    const allowed = await canAccessLocation(caller, targetUser.locationId);
    if (!allowed) {
      return 'Access denied: target staff member is outside your Woreda jurisdiction';
    }
  }
  if (newLocationId) {
    const allowed = await canAccessLocation(caller, newLocationId);
    if (!allowed) {
      return 'Access denied: assigned office is outside your Woreda jurisdiction';
    }
  }

  return null;
};

const getUsers = async (req, res) => {
  try {
    const { role, status, locationId } = req.query;
    const filter = {};

    if (role) filter.role = role;
    if (status) filter.status = status;
    if (locationId) filter.locationId = locationId;

    // Delegated boundary filtering for Woreda Officers
    if (req.user) {
      const callerRole = (req.user.role || '').toUpperCase();
      if (callerRole === 'WOREDA_OFFICER') {
        const callerWoredaId = req.user.locationId ? (req.user.locationId._id || req.user.locationId) : null;
        if (callerWoredaId) {
          const kebeles = await Location.find({ parentId: callerWoredaId });
          const kebeleIds = kebeles.map(k => k._id);
          filter.$or = [
            { locationId: callerWoredaId },
            { locationId: { $in: kebeleIds } },
            { createdBy: req.user._id }
          ];
        }
      }
    }

    const users = await User.find(filter)
      .populate('locationId')
      .select('-passwordHash')
      .sort({ createdAt: -1 });

    return successResponse(res, users, 'Users retrieved successfully');
  } catch (err) {
    return errorResponse(res, 'Failed to fetch users', 500);
  }
};

const getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .populate('locationId')
      .select('-passwordHash');

    if (!user) {
      return errorResponse(res, 'User not found', 404);
    }

    if (req.user && !isCallerSystemAdmin(req.user) && req.user._id.toString() !== user._id.toString()) {
      const allowed = await canAccessLocation(req.user, user.locationId?._id || user.locationId);
      if (!allowed) {
        return errorResponse(res, 'Access denied for this staff account', 403);
      }
    }

    return successResponse(res, user, 'User retrieved successfully');
  } catch (err) {
    return errorResponse(res, 'Failed to fetch user', 500);
  }
};

const createUser = async (req, res) => {
  try {
    const { fullName, username, email, password, phone, role, locationId, language } = req.body;

    if (!fullName || !username || !password || !role) {
      return errorResponse(res, 'Full name, username, password, and role are required', 400);
    }

    const cleanUsername = username.trim().toLowerCase();

    // Delegated Staff Provisioning & RBAC
    if (req.user) {
      const callerRole = (req.user.role || '').toUpperCase();
      const isSystemAdmin = callerRole === 'SYSTEM_ADMIN' || callerRole === 'ADMIN' || req.user.username === 'admin' || !req.user.role;
      const isWoredaOfficer = callerRole === 'WOREDA_OFFICER';

      if (!isSystemAdmin && !isWoredaOfficer) {
        return errorResponse(res, 'Unauthorized to provision staff accounts', 403);
      }

      if (isWoredaOfficer) {
        const targetRoleUpper = (role || '').toUpperCase();
        const allowedRoles = ['KEBELE_OFFICER', 'STOREKEEPER', 'STORE_MANAGER'];
        if (!allowedRoles.includes(targetRoleUpper)) {
          return errorResponse(res, 'Woreda Officers can only provision Kebele Record Officers and Cooperative Storekeepers', 403);
        }

        if (!locationId) {
          return errorResponse(res, 'Staff account must be assigned to a Kebele or Cooperative Store within your Woreda', 400);
        }

        const withinScope = await canAccessLocation(req.user, locationId);
        if (!withinScope) {
          return errorResponse(res, 'Access denied: assigned office is outside your Woreda jurisdiction', 403);
        }
      }
    }

    // Server-side strong password validation
    const validation = validatePassword(password, cleanUsername);
    if (!validation.isValid) {
      return errorResponse(res, validation.message, 400);
    }

    const existingUser = await User.findOne({ username: cleanUsername });
    if (existingUser) {
      return errorResponse(res, 'Username already exists', 409);
    }

    const passwordHash = await User.hashPassword(password);
    const mustChangePassword = req.body.mustChangePassword !== undefined ? !!req.body.mustChangePassword : true;

    const newUser = await User.create({
      fullName,
      username: cleanUsername,
      email: email || '',
      passwordHash,
      phone: phone || '',
      role,
      locationId: locationId || null,
      language: language || 'en',
      mustChangePassword,
      createdBy: req.user ? req.user._id : null
    });

    await logAudit(req, 'USER_CREATE', 'User', newUser._id, {
      username: newUser.username,
      role: newUser.role,
      locationId: newUser.locationId
    });

    const userObj = newUser.toObject();
    delete userObj.passwordHash;

    return successResponse(res, userObj, 'User created successfully', 201);
  } catch (err) {
    console.error('Error creating user:', err);
    return errorResponse(res, err.message || 'Failed to create user', 500);
  }
};

const updateUser = async (req, res) => {
  try {
    const { fullName, email, phone, role, locationId, language, password } = req.body;
    const user = await User.findById(req.params.id);

    if (!user) {
      return errorResponse(res, 'User not found', 404);
    }

    const guardError = await assertCallerCanManageUser(req.user, user, role, locationId);
    if (guardError) {
      return errorResponse(res, guardError, 403);
    }

    if (fullName) user.fullName = fullName;
    if (email !== undefined) user.email = email;
    if (phone !== undefined) user.phone = phone;
    if (role) user.role = role;
    if (locationId !== undefined) user.locationId = locationId;
    if (language) user.language = language;

    if (password) {
      // Server-side strong password validation
      const validation = validatePassword(password, user.username);
      if (!validation.isValid) {
        return errorResponse(res, validation.message, 400);
      }
      user.passwordHash = await User.hashPassword(password);
    }

    await user.save();

    await logAudit(req, 'USER_UPDATE', 'User', user._id, {
      username: user.username,
      role: user.role
    });

    const userObj = user.toObject();
    delete userObj.passwordHash;

    return successResponse(res, userObj, 'User updated successfully');
  } catch (err) {
    return errorResponse(res, 'Failed to update user', 500);
  }
};

const resetPassword = async (req, res) => {
  try {
    const { newPassword } = req.body;
    if (!newPassword) {
      return errorResponse(res, 'New password is required', 400);
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return errorResponse(res, 'User not found', 404);
    }

    const guardError = await assertCallerCanManageUser(req.user, user);
    if (guardError) {
      return errorResponse(res, guardError, 403);
    }

    // Server-side strong password validation
    const validation = validatePassword(newPassword, user.username);
    if (!validation.isValid) {
      return errorResponse(res, validation.message, 400);
    }

    user.passwordHash = await User.hashPassword(newPassword);
    const forceReset = req.body.mustChangePassword !== undefined ? !!req.body.mustChangePassword : true;
    user.mustChangePassword = forceReset;
    user.failedLogins = 0;
    user.lockedUntil = null;
    await user.save();

    await logAudit(req, 'USER_PASSWORD_RESET', 'User', user._id, {
      username: user.username,
      resetBy: req.user.username
    });

    return successResponse(res, null, `Password for user '${user.username}' was reset successfully`);
  } catch (err) {
    console.error('Error resetting password:', err);
    return errorResponse(res, 'Failed to reset password', 500);
  }
};

const updateUserStatus = async (req, res) => {
  try {
    const { status, unlock } = req.body;
    const user = await User.findById(req.params.id);

    if (!user) {
      return errorResponse(res, 'User not found', 404);
    }

    const guardError = await assertCallerCanManageUser(req.user, user);
    if (guardError) {
      return errorResponse(res, guardError, 403);
    }

    if (status && ['active', 'inactive'].includes(status)) {
      user.status = status;
    }

    if (unlock) {
      user.failedLogins = 0;
      user.lockedUntil = null;
    }

    await user.save();

    await logAudit(req, 'USER_STATUS_CHANGE', 'User', user._id, {
      username: user.username,
      status: user.status,
      unlocked: !!unlock
    });

    const userObj = user.toObject();
    delete userObj.passwordHash;

    return successResponse(res, userObj, 'User status updated successfully');
  } catch (err) {
    return errorResponse(res, 'Failed to update user status', 500);
  }
};

module.exports = {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  resetPassword,
  updateUserStatus
};
