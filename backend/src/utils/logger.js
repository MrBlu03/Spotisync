const winston = require('winston');
const path = require('path');
const config = require('../config/config');

// Define log levels
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

// Define colors for each level
const colors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'white',
};

// Tell winston that we want to link the colors
winston.addColors(colors);

// Custom format for console output
const consoleFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss:ms' }),
  winston.format.colorize({ all: true }),
  winston.format.printf((info) => {
    const { timestamp, level, message, ...meta } = info;
    
    let metaString = '';
    if (Object.keys(meta).length > 0) {
      metaString = ' ' + JSON.stringify(meta, null, 2);
    }
    
    return `${timestamp} [${level}]: ${message}${metaString}`;
  })
);

// Custom format for file output
const fileFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss:ms' }),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// Create transports array
const transports = [];

// Console transport (always enabled in development)
if (config.NODE_ENV === 'development') {
  transports.push(
    new winston.transports.Console({
      level: config.LOG_LEVEL,
      format: consoleFormat,
    })
  );
}

// File transports
if (config.LOG_FILE) {
  // Error log file
  transports.push(
    new winston.transports.File({
      filename: path.join(process.cwd(), 'logs', 'error.log'),
      level: 'error',
      format: fileFormat,
      maxsize: config.LOG_MAX_SIZE || '10m',
      maxFiles: config.LOG_MAX_FILES || 5,
    })
  );

  // Combined log file
  transports.push(
    new winston.transports.File({
      filename: path.join(process.cwd(), 'logs', config.LOG_FILE),
      level: config.LOG_LEVEL,
      format: fileFormat,
      maxsize: config.LOG_MAX_SIZE || '10m',
      maxFiles: config.LOG_MAX_FILES || 5,
    })
  );
}

// Create logger instance
const logger = winston.createLogger({
  level: config.LOG_LEVEL,
  levels,
  format: fileFormat,
  transports,
  exitOnError: false,
});

// Handle uncaught exceptions and unhandled rejections
if (config.NODE_ENV === 'production') {
  logger.exceptions.handle(
    new winston.transports.File({
      filename: path.join(process.cwd(), 'logs', 'exceptions.log'),
      format: fileFormat,
    })
  );

  logger.rejections.handle(
    new winston.transports.File({
      filename: path.join(process.cwd(), 'logs', 'rejections.log'),
      format: fileFormat,
    })
  );
}

// Create logs directory if it doesn't exist
const fs = require('fs');
const logsDir = path.join(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Helper functions for structured logging
const logWithContext = (level, message, context = {}) => {
  const logData = {
    message,
    timestamp: new Date().toISOString(),
    ...context
  };
  
  logger.log(level, logData);
};

// Specific logging functions
const logSync = (event, data = {}) => {
  logWithContext('info', `SYNC: ${event}`, {
    category: 'sync',
    event,
    ...data
  });
};

const logAuth = (event, data = {}) => {
  logWithContext('info', `AUTH: ${event}`, {
    category: 'auth',
    event,
    ...data
  });
};

const logAPI = (method, path, status, duration, data = {}) => {
  logWithContext('http', `${method} ${path} ${status} ${duration}ms`, {
    category: 'api',
    method,
    path,
    status,
    duration,
    ...data
  });
};

const logError = (error, context = {}) => {
  logWithContext('error', error.message, {
    category: 'error',
    error: {
      name: error.name,
      message: error.message,
      stack: error.stack,
    },
    ...context
  });
};

const logSecurity = (event, data = {}) => {
  logWithContext('warn', `SECURITY: ${event}`, {
    category: 'security',
    event,
    ...data
  });
};

const logPerformance = (operation, duration, data = {}) => {
  logWithContext('info', `PERF: ${operation} took ${duration}ms`, {
    category: 'performance',
    operation,
    duration,
    ...data
  });
};

// Request logging middleware
const requestLogger = (req, res, next) => {
  const start = Date.now();
  
  // Log request
  logAPI(req.method, req.path, 'START', 0, {
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: req.user?.userId
  });
  
  // Override res.end to log response
  const originalEnd = res.end;
  res.end = function(...args) {
    const duration = Date.now() - start;
    
    logAPI(req.method, req.path, res.statusCode, duration, {
      ip: req.ip,
      userId: req.user?.userId,
      contentLength: res.get('Content-Length')
    });
    
    originalEnd.apply(this, args);
  };
  
  next();
};

// Performance monitoring decorator
const withPerformanceLogging = (operationName) => {
  return (target, propertyName, descriptor) => {
    const method = descriptor.value;
    
    descriptor.value = async function(...args) {
      const start = Date.now();
      
      try {
        const result = await method.apply(this, args);
        const duration = Date.now() - start;
        
        logPerformance(operationName, duration, {
          success: true,
          method: propertyName
        });
        
        return result;
      } catch (error) {
        const duration = Date.now() - start;
        
        logPerformance(operationName, duration, {
          success: false,
          method: propertyName,
          error: error.message
        });
        
        throw error;
      }
    };
    
    return descriptor;
  };
};

// Async operation logging
const logAsyncOperation = async (operationName, operation, context = {}) => {
  const start = Date.now();
  
  try {
    logWithContext('info', `Starting ${operationName}`, {
      category: 'operation',
      operation: operationName,
      ...context
    });
    
    const result = await operation();
    const duration = Date.now() - start;
    
    logPerformance(operationName, duration, {
      success: true,
      ...context
    });
    
    return result;
  } catch (error) {
    const duration = Date.now() - start;
    
    logError(error, {
      operation: operationName,
      duration,
      ...context
    });
    
    throw error;
  }
};

// Database query logging
const logDatabaseQuery = (query, params, duration) => {
  logWithContext('debug', 'Database query executed', {
    category: 'database',
    query: query.substring(0, 200) + (query.length > 200 ? '...' : ''),
    paramCount: params?.length || 0,
    duration
  });
};

// Rate limiting logging
const logRateLimit = (identifier, limit, current) => {
  logSecurity('Rate limit hit', {
    identifier,
    limit,
    current,
    timestamp: new Date().toISOString()
  });
};

module.exports = {
  logger,
  logWithContext,
  logSync,
  logAuth,
  logAPI,
  logError,
  logSecurity,
  logPerformance,
  logAsyncOperation,
  logDatabaseQuery,
  logRateLimit,
  requestLogger,
  withPerformanceLogging
};