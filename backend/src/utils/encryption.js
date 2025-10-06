const crypto = require('crypto');
const config = require('../config/config');

// Encryption settings
const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32; // 256 bits
const IV_LENGTH = 16;  // 128 bits
const TAG_LENGTH = 16; // 128 bits

// Derive key from config
const getKey = () => {
  const key = config.ENCRYPTION_KEY || 'default-key-change-in-production';
  
  // If key is too short, derive a proper key using pbkdf2
  if (key.length < KEY_LENGTH) {
    return crypto.pbkdf2Sync(key, 'spotisync-salt', 10000, KEY_LENGTH, 'sha256');
  }
  
  // If key is too long, truncate it
  return Buffer.from(key.substring(0, KEY_LENGTH), 'utf8');
};

/**
 * Encrypt sensitive data
 * @param {string} text - Text to encrypt
 * @returns {string} - Encrypted text as base64
 */
const encrypt = (text) => {
  try {
    if (!text) {
      throw new Error('Text to encrypt cannot be empty');
    }
    
    const key = getKey();
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipher(ALGORITHM, key, iv);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const tag = cipher.getAuthTag();
    
    // Combine iv + tag + encrypted data
    const result = iv.toString('hex') + ':' + tag.toString('hex') + ':' + encrypted;
    
    // Return as base64 for easier storage
    return Buffer.from(result).toString('base64');
  } catch (error) {
    throw new Error(`Encryption failed: ${error.message}`);
  }
};

/**
 * Decrypt sensitive data
 * @param {string} encryptedData - Base64 encrypted data
 * @returns {string} - Decrypted text
 */
const decrypt = (encryptedData) => {
  try {
    if (!encryptedData) {
      throw new Error('Encrypted data cannot be empty');
    }
    
    // Decode from base64
    const data = Buffer.from(encryptedData, 'base64').toString();
    
    // Split iv:tag:encrypted
    const parts = data.split(':');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted data format');
    }
    
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const encrypted = parts[2];
    
    const key = getKey();
    const decipher = crypto.createDecipher(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (error) {
    throw new Error(`Decryption failed: ${error.message}`);
  }
};

/**
 * Hash password using bcrypt-compatible method
 * @param {string} password - Plain text password
 * @param {number} rounds - Salt rounds (default from config)
 * @returns {Promise<string>} - Hashed password
 */
const hashPassword = async (password, rounds = config.BCRYPT_ROUNDS) => {
  const bcrypt = require('bcrypt');
  
  try {
    if (!password) {
      throw new Error('Password cannot be empty');
    }
    
    return await bcrypt.hash(password, rounds);
  } catch (error) {
    throw new Error(`Password hashing failed: ${error.message}`);
  }
};

/**
 * Verify password against hash
 * @param {string} password - Plain text password
 * @param {string} hash - Hashed password
 * @returns {Promise<boolean>} - True if password matches
 */
const verifyPassword = async (password, hash) => {
  const bcrypt = require('bcrypt');
  
  try {
    if (!password || !hash) {
      return false;
    }
    
    return await bcrypt.compare(password, hash);
  } catch (error) {
    return false;
  }
};

/**
 * Generate cryptographically secure random string
 * @param {number} length - Length of random string
 * @returns {string} - Random hex string
 */
const generateRandomString = (length = 32) => {
  return crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
};

/**
 * Generate secure API key
 * @returns {string} - API key
 */
const generateApiKey = () => {
  const timestamp = Date.now().toString(36);
  const random = generateRandomString(16);
  return `sk_${timestamp}_${random}`;
};

/**
 * Create HMAC signature for webhook verification
 * @param {string} payload - Payload to sign
 * @param {string} secret - Secret key
 * @returns {string} - HMAC signature
 */
const createHMACSignature = (payload, secret) => {
  return crypto
    .createHmac('sha256', secret)
    .update(payload, 'utf8')
    .digest('hex');
};

/**
 * Verify HMAC signature
 * @param {string} payload - Original payload
 * @param {string} signature - Signature to verify
 * @param {string} secret - Secret key
 * @returns {boolean} - True if signature is valid
 */
const verifyHMACSignature = (payload, signature, secret) => {
  const expectedSignature = createHMACSignature(payload, secret);
  
  // Use timingSafeEqual to prevent timing attacks
  try {
    const sigBuffer = Buffer.from(signature, 'hex');
    const expectedBuffer = Buffer.from(expectedSignature, 'hex');
    
    if (sigBuffer.length !== expectedBuffer.length) {
      return false;
    }
    
    return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
  } catch (error) {
    return false;
  }
};

/**
 * Encrypt object to JSON string
 * @param {Object} obj - Object to encrypt
 * @returns {string} - Encrypted JSON
 */
const encryptObject = (obj) => {
  try {
    const jsonString = JSON.stringify(obj);
    return encrypt(jsonString);
  } catch (error) {
    throw new Error(`Object encryption failed: ${error.message}`);
  }
};

/**
 * Decrypt JSON string to object
 * @param {string} encryptedData - Encrypted JSON data
 * @returns {Object} - Decrypted object
 */
const decryptObject = (encryptedData) => {
  try {
    const jsonString = decrypt(encryptedData);
    return JSON.parse(jsonString);
  } catch (error) {
    throw new Error(`Object decryption failed: ${error.message}`);
  }
};

/**
 * Sanitize data for logging (remove sensitive fields)
 * @param {Object} data - Data to sanitize
 * @param {Array} sensitiveFields - Fields to redact
 * @returns {Object} - Sanitized data
 */
const sanitizeForLogging = (data, sensitiveFields = []) => {
  const defaultSensitiveFields = [
    'password',
    'token',
    'secret',
    'key',
    'authorization',
    'cookie',
    'credentials',
    'access_token',
    'refresh_token',
    'client_secret'
  ];
  
  const allSensitiveFields = [...defaultSensitiveFields, ...sensitiveFields];
  
  const sanitize = (obj) => {
    if (typeof obj !== 'object' || obj === null) {
      return obj;
    }
    
    if (Array.isArray(obj)) {
      return obj.map(sanitize);
    }
    
    const sanitized = {};
    for (const [key, value] of Object.entries(obj)) {
      const keyLower = key.toLowerCase();
      const isSensitive = allSensitiveFields.some(field => 
        keyLower.includes(field.toLowerCase())
      );
      
      if (isSensitive) {
        sanitized[key] = '[REDACTED]';
      } else {
        sanitized[key] = sanitize(value);
      }
    }
    
    return sanitized;
  };
  
  return sanitize(data);
};

/**
 * Generate session token
 * @param {Object} payload - Token payload
 * @param {number} expiresIn - Expiration time in seconds
 * @returns {string} - Session token
 */
const generateSessionToken = (payload, expiresIn = 3600) => {
  const data = {
    ...payload,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + expiresIn
  };
  
  return encryptObject(data);
};

/**
 * Verify session token
 * @param {string} token - Session token
 * @returns {Object|null} - Decoded payload or null if invalid
 */
const verifySessionToken = (token) => {
  try {
    const payload = decryptObject(token);
    
    // Check expiration
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
      return null; // Token expired
    }
    
    return payload;
  } catch (error) {
    return null; // Invalid token
  }
};

module.exports = {
  encrypt,
  decrypt,
  hashPassword,
  verifyPassword,
  generateRandomString,
  generateApiKey,
  createHMACSignature,
  verifyHMACSignature,
  encryptObject,
  decryptObject,
  sanitizeForLogging,
  generateSessionToken,
  verifySessionToken
};