const Setting = require('../models/Setting');
const { successResponse, errorResponse } = require('../utils/response');
const { logAudit } = require('../middleware/audit');

const ALLOWED_KEYS = {
  expiryWarningDays: {
    description: 'Number of days before expiry to raise warning alerts',
    min: 1,
    max: 365
  },
  transferOverdueDays: {
    description: 'Number of days in transit before flagging transfer as overdue',
    min: 1,
    max: 90
  }
};

const getSettings = async (req, res) => {
  try {
    const settings = await Setting.find().sort({ key: 1 });
    return successResponse(res, settings, 'System settings retrieved successfully');
  } catch (err) {
    return errorResponse(res, 'Failed to fetch settings', 500);
  }
};

const upsertSetting = async (req, res) => {
  try {
    const key = req.params.key || req.body.key;
    const { value, description } = req.body;

    if (!key || value === undefined || value === null || value === '') {
      return errorResponse(res, 'Setting key and value are required', 400);
    }

    const rule = ALLOWED_KEYS[key];
    let parsedValue = value;
    if (rule) {
      parsedValue = Number(value);
      if (Number.isNaN(parsedValue) || parsedValue < rule.min || parsedValue > rule.max) {
        return errorResponse(
          res,
          `${key} must be a number between ${rule.min} and ${rule.max}`,
          400
        );
      }
    }

    const setting = await Setting.findOneAndUpdate(
      { key },
      {
        value: parsedValue,
        description: description || (rule ? rule.description : '')
      },
      { new: true, upsert: true, runValidators: true }
    );

    await logAudit(req, 'SETTING_UPDATE', 'Setting', setting._id, {
      key: setting.key,
      value: setting.value
    });

    return successResponse(res, setting, 'Setting saved successfully');
  } catch (err) {
    return errorResponse(res, 'Failed to save setting', 500);
  }
};

module.exports = {
  getSettings,
  upsertSetting
};
