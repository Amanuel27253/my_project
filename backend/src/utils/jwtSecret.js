/**
 * Resolves the JWT signing secret safely.
 * Fails closed in production if JWT_SECRET is not explicitly configured.
 */
const getJwtSecret = () => {
  if (process.env.JWT_SECRET) {
    return process.env.JWT_SECRET;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable must be configured in production');
  }
  return 'dev_local_secret_change_me';
};

module.exports = {
  getJwtSecret
};
