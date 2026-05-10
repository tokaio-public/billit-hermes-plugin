/**
 * Test Setup
 */

// Mock environment
process.env.BILLIT_ENVIRONMENT = 'sandbox';
process.env.BILLIT_READ_ONLY_MODE = 'true';
process.env.LOG_LEVEL = 'error'; // Suppress logs during tests

// Set longer timeout for CI environments
jest.setTimeout(15000);
