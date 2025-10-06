const express = require('express');
const router = express.Router();
const { getDatabase } = require('../config/database');
const { logger } = require('../utils/logger');

router.get('/', async (req, res) => {
  try {
    const health = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      services: {}
    };

    // Check database connection
    try {
      const db = getDatabase();
      await db.raw('SELECT 1');
      health.services.database = {
        status: 'healthy',
        type: 'postgresql'
      };
    } catch (error) {
      health.services.database = {
        status: 'unhealthy',
        error: error.message,
        type: 'postgresql'
      };
      health.status = 'degraded';
    }

    // Check Python service connection
    try {
      const pythonServiceUrl = process.env.PYTHON_SERVICE_URL || 'http://localhost:8001';
      const response = await fetch(`${pythonServiceUrl}/health`, {
        method: 'GET',
        timeout: 5000
      });
      
      if (response.ok) {
        const pythonHealth = await response.json();
        health.services.python_service = {
          status: 'healthy',
          url: pythonServiceUrl,
          version: pythonHealth.version || 'unknown'
        };
      } else {
        throw new Error(`HTTP ${response.status}`);
      }
    } catch (error) {
      health.services.python_service = {
        status: 'unhealthy',
        error: error.message,
        url: process.env.PYTHON_SERVICE_URL || 'http://localhost:8001'
      };
      health.status = 'degraded';
    }

    // Check Spotify API availability
    try {
      const spotifyResponse = await fetch('https://api.spotify.com/v1/', {
        method: 'GET',
        timeout: 5000
      });
      
      health.services.spotify_api = {
        status: spotifyResponse.status === 401 ? 'healthy' : 'degraded', // 401 is expected without auth
        url: 'https://api.spotify.com/v1/'
      };
    } catch (error) {
      health.services.spotify_api = {
        status: 'unhealthy',
        error: error.message,
        url: 'https://api.spotify.com/v1/'
      };
      health.status = 'degraded';
    }

    // Add system information
    health.system = {
      uptime: process.uptime(),
      memory: {
        used: process.memoryUsage().heapUsed,
        total: process.memoryUsage().heapTotal,
        external: process.memoryUsage().external,
        rss: process.memoryUsage().rss
      },
      cpu: process.cpuUsage(),
      node_version: process.version,
      platform: process.platform,
      arch: process.arch
    };

    // Log health check (only if degraded or unhealthy)
    if (health.status !== 'healthy') {
      logger.warn('Health check shows degraded services', {
        status: health.status,
        unhealthyServices: Object.entries(health.services)
          .filter(([_, service]) => service.status !== 'healthy')
          .map(([name, service]) => ({ name, status: service.status, error: service.error }))
      });
    }

    // Set appropriate HTTP status
    const statusCode = health.status === 'healthy' ? 200 : 
                      health.status === 'degraded' ? 200 : 503;

    res.status(statusCode).json(health);
  } catch (error) {
    logger.error('Health check failed:', {
      error: error.message,
      stack: error.stack
    });

    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: 'Health check failed',
      message: error.message
    });
  }
});

router.get('/ready', async (req, res) => {
  try {
    // Check if all critical services are available
    const checks = [];

    // Database readiness
    checks.push(
      getDatabase().raw('SELECT 1')
        .then(() => ({ service: 'database', ready: true }))
        .catch(error => ({ service: 'database', ready: false, error: error.message }))
    );

    // Python service readiness
    checks.push(
      fetch(`${process.env.PYTHON_SERVICE_URL || 'http://localhost:8001'}/health`, {
        method: 'GET',
        timeout: 3000
      })
        .then(response => ({ 
          service: 'python_service', 
          ready: response.ok,
          error: response.ok ? null : `HTTP ${response.status}`
        }))
        .catch(error => ({ service: 'python_service', ready: false, error: error.message }))
    );

    const results = await Promise.all(checks);
    const allReady = results.every(result => result.ready);

    const readiness = {
      ready: allReady,
      timestamp: new Date().toISOString(),
      services: results.reduce((acc, result) => {
        acc[result.service] = {
          ready: result.ready,
          error: result.error || null
        };
        return acc;
      }, {})
    };

    res.status(allReady ? 200 : 503).json(readiness);
  } catch (error) {
    logger.error('Readiness check failed:', {
      error: error.message,
      stack: error.stack
    });

    res.status(503).json({
      ready: false,
      timestamp: new Date().toISOString(),
      error: 'Readiness check failed',
      message: error.message
    });
  }
});

router.get('/live', (req, res) => {
  // Simple liveness check - just return if the server is running
  res.status(200).json({
    alive: true,
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

module.exports = router;