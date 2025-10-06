#!/usr/bin/env node

require('dotenv').config();
const knex = require('knex');
const path = require('path');

const knexConfig = require('../knexfile');

async function setupDatabase() {
  const environment = process.env.NODE_ENV || 'development';
  const config = knexConfig[environment];
  
  console.log(`🗄️  Setting up database for ${environment} environment...`);
  
  try {
    // Create connection to postgres (not the specific database)
    const adminConfig = {
      ...config,
      connection: {
        ...config.connection,
        database: 'postgres' // Connect to default postgres database
      }
    };
    
    const adminDb = knex(adminConfig);
    
    const targetDatabase = config.connection.database;
    const targetUser = config.connection.user;
    const targetPassword = config.connection.password;
    
    console.log(`📊 Checking if database '${targetDatabase}' exists...`);
    
    // Check if database exists
    const dbExists = await adminDb.raw(`
      SELECT 1 FROM pg_database WHERE datname = ?
    `, [targetDatabase]);
    
    if (dbExists.rows.length === 0) {
      console.log(`📊 Creating database '${targetDatabase}'...`);
      await adminDb.raw(`CREATE DATABASE ??`, [targetDatabase]);
      console.log('✅ Database created successfully');
    } else {
      console.log('✅ Database already exists');
    }
    
    // Check if user exists
    console.log(`👤 Checking if user '${targetUser}' exists...`);
    const userExists = await adminDb.raw(`
      SELECT 1 FROM pg_roles WHERE rolname = ?
    `, [targetUser]);
    
    if (userExists.rows.length === 0) {
      console.log(`👤 Creating user '${targetUser}'...`);
      await adminDb.raw(`CREATE USER ?? WITH PASSWORD ?`, [targetUser, targetPassword]);
      console.log('✅ User created successfully');
    } else {
      console.log('✅ User already exists');
    }
    
    // Grant privileges
    console.log(`🔐 Granting privileges to user '${targetUser}'...`);
    await adminDb.raw(`GRANT ALL PRIVILEGES ON DATABASE ?? TO ??`, [targetDatabase, targetUser]);
    
    // Close admin connection
    await adminDb.destroy();
    
    // Connect to the target database
    console.log(`🔌 Connecting to database '${targetDatabase}'...`);
    const db = knex(config);
    
    // Test connection
    await db.raw('SELECT 1');
    console.log('✅ Database connection successful');
    
    // Run migrations
    console.log('🔄 Running database migrations...');
    const [batchNo, migrations] = await db.migrate.latest();
    
    if (migrations.length === 0) {
      console.log('✅ Database is already up to date');
    } else {
      console.log(`✅ Batch ${batchNo} run: ${migrations.length} migrations`);
      migrations.forEach(migration => {
        console.log(`  ✓ ${migration}`);
      });
    }
    
    // Check if we should run seeds
    if (process.argv.includes('--seed')) {
      console.log('🌱 Running database seeds...');
      await db.seed.run();
      console.log('✅ Seeds completed');
    }
    
    // Close connection
    await db.destroy();
    
    console.log('🎉 Database setup completed successfully!');
    
  } catch (error) {
    console.error('❌ Database setup failed:', error.message);
    console.error('Stack:', error.stack);
    process.exit(1);
  }
}

// Enhanced UUID extension setup
async function setupUUIDExtension() {
  const environment = process.env.NODE_ENV || 'development';
  const config = knexConfig[environment];
  
  try {
    const db = knex(config);
    
    console.log('🔧 Setting up UUID extension...');
    
    // Create extension if it doesn't exist
    await db.raw('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    
    // For PostgreSQL 13+ also add the newer pgcrypto extension
    try {
      await db.raw('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');
      console.log('✅ UUID extensions installed successfully');
    } catch (err) {
      console.log('⚠️  pgcrypto extension not available, using uuid-ossp only');
    }
    
    await db.destroy();
    
  } catch (error) {
    console.error('❌ Failed to setup UUID extension:', error.message);
    throw error;
  }
}

// Main execution
async function main() {
  try {
    await setupDatabase();
    await setupUUIDExtension();
    
    console.log('\n🚀 Your database is ready to use!');
    console.log('\nNext steps:');
    console.log('1. Start the backend server: npm run dev');
    console.log('2. The API will be available at http://localhost:5000');
    console.log('3. Database migrations have been applied');
    
    if (!process.argv.includes('--seed')) {
      console.log('4. To add sample data, run: npm run db:seed');
    }
    
  } catch (error) {
    console.error('\n💥 Setup failed. Please check your database configuration.');
    console.error('Make sure PostgreSQL is running and the connection details in .env are correct.');
    process.exit(1);
  }
}

// Handle command line arguments
if (require.main === module) {
  main();
}

module.exports = { setupDatabase, setupUUIDExtension };