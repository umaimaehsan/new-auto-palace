// Test environment. In CI these come from the workflow; locally they default to a throw-away test DB.
process.env.NODE_ENV = 'test';
process.env.DB_HOST ??= 'localhost';
process.env.DB_PORT ??= '5432';
process.env.DB_USERNAME ??= 'napuser';
process.env.DB_PASSWORD ??= 'napdev123';
process.env.DB_NAME ??= 'new_auto_palace_test';
process.env.DB_SYNC = 'true';
process.env.JWT_SECRET ??= 'test_secret_test_secret_test_secret_test_secret';
process.env.BCRYPT_ROUNDS = '4';
process.env.LOGIN_THROTTLE_LIMIT = '1000';
