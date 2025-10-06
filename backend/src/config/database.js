const knex = require('knex');
const { logger } = require('../utils/logger');
const config = require('./config');

// Database configuration
const dbConfig = {
  client: 'pg',
  connection: config.DATABASE_URL,
  pool: {
    min: 2,
    max: 10,
    createTimeoutMillis: 3000,
    acquireTimeoutMillis: 30000,
    idleTimeoutMillis: 30000,
    reapIntervalMillis: 1000,
    createRetryIntervalMillis: 100,
  },
  migrations: {
    directory: './migrations',
    tableName: 'knex_migrations'
  },
  seeds: {
    directory: './seeds'
  }
};

// Create knex instance
let db = null;

const connectDatabase = async () => {
  try {
    db = knex(dbConfig);
    
    // Test connection
    await db.raw('SELECT 1');
    
    // Store globally for easy access
    global.db = db;
    
    logger.info('Database connected successfully');
    return db;
  } catch (error) {
    logger.error('Database connection failed:', error);
    throw error;
  }
};

const disconnectDatabase = async () => {
  if (db) {
    await db.destroy();
    db = null;
    global.db = null;
    logger.info('Database disconnected');
  }
};

// Helper function to get database instance
const getDatabase = () => {
  if (!db) {
    throw new Error('Database not connected');
  }
  return db;
};

// Migration helpers
const runMigrations = async () => {
  try {
    const db = getDatabase();
    await db.migrate.latest();
    logger.info('Database migrations completed');
  } catch (error) {
    logger.error('Migration failed:', error);
    throw error;
  }
};

const rollbackMigrations = async () => {
  try {
    const db = getDatabase();
    await db.migrate.rollback();
    logger.info('Database migrations rolled back');
  } catch (error) {
    logger.error('Migration rollback failed:', error);
    throw error;
  }
};

const runSeeds = async () => {
  try {
    const db = getDatabase();
    await db.seed.run();
    logger.info('Database seeds completed');
  } catch (error) {
    logger.error('Seeding failed:', error);
    throw error;
  }
};

// Health check
const checkDatabaseHealth = async () => {
  try {
    const db = getDatabase();
    const result = await db.raw('SELECT NOW() as current_time');
    return {
      status: 'healthy',
      timestamp: result.rows[0].current_time,
      connection: 'active'
    };
  } catch (error) {
    return {
      status: 'unhealthy',
      error: error.message,
      connection: 'failed'
    };
  }
};

module.exports = {
  connectDatabase,
  disconnectDatabase,
  getDatabase,
  runMigrations,
  rollbackMigrations,
  runSeeds,
  checkDatabaseHealth,
  dbConfig
};