# Phase 5 - Testing Expansion Guide

## Overview

Phase 5 focuses on scaling test coverage from 50% to 80%+ coverage to ensure all 67 tools are production-ready.

## Current Status

✅ **Infrastructure Tests** (50+ cases)
- Schema validation (10+ cases)
- Error types (8+ cases)  
- Utility functions (15+ cases)
- Money handling (Decimal.js tests)

✅ **Integration Test Files Created** (3 new files)
- [tests/integration/tool-execution.test.ts](tests/integration/tool-execution.test.ts) - 25 test cases covering all tool categories
- [tests/integration/error-scenarios.test.ts](tests/integration/error-scenarios.test.ts) - 15+ test cases for error handling
- [tests/security/controls.test.ts](tests/security/controls.test.ts) - 20+ test cases for security validation

## Test Coverage by Category

### 1. Tool Execution Tests ✅ Created
**File**: [tests/integration/tool-execution.test.ts](tests/integration/tool-execution.test.ts)

Tests for each tool category:
- ✅ Parties (2 tests): list, create
- ✅ Invoices (4 tests): list, create, send, delete
- ✅ Credit Notes (1 test): create
- ✅ Purchase Invoices (1 test): accept
- ✅ Payments (2 tests): record, status
- ✅ Webhooks (2 tests): create with validation
- ✅ Documents (1 test): upload
- ✅ Peppol (1 test): register
- ✅ Utility (2 tests): search, VAT rates
- ✅ Reports (1 test): generate
- ✅ Tool Discovery (3 tests): list all, group, find

**Coverage**: 21 tests for tool-specific execution

### 2. Error Scenario Tests ✅ Created
**File**: [tests/integration/error-scenarios.test.ts](tests/integration/error-scenarios.test.ts)

Error handling validation:
- ✅ Authentication errors (2 tests)
- ✅ Validation errors (4 tests)
- ✅ Rate limiting errors (2 tests)
- ✅ Security errors (4 tests)
- ✅ Tool not found (1 test)
- ✅ Confirmation workflow (2 tests)
- ✅ Malformed responses (2 tests)

**Coverage**: 17 tests for error scenarios

### 3. Security Control Tests ✅ Created
**File**: [tests/security/controls.test.ts](tests/security/controls.test.ts)

Security feature validation:
- ✅ Read-only mode (3 tests)
- ✅ Confirmation workflow (4 tests)
- ✅ Secret redaction (5 tests)
- ✅ Input validation (5 tests)
- ✅ HTTPS enforcement (2 tests)
- ✅ Audit logging (2 tests)
- ✅ Environment separation (2 tests)
- ✅ Idempotency protection (1 test)

**Coverage**: 24 tests for security controls

## Running Tests

### All Tests
```bash
npm test
```

### Watch Mode (Development)
```bash
npm test -- --watch
```

### Coverage Report
```bash
npm test -- --coverage
```

### Specific Test File
```bash
# Tool execution tests
npm test -- tests/integration/tool-execution.test.ts

# Error scenario tests
npm test -- tests/integration/error-scenarios.test.ts

# Security tests
npm test -- tests/security/controls.test.ts
```

### Coverage by Category
```bash
npm test -- --coverage --collectCoverageFrom='src/tools/**/*.ts'
```

## Expected Coverage

After running all Phase 5 tests:

| Category | Tests | Expected Coverage |
|----------|-------|-------------------|
| Infrastructure | 50+ | 95%+ |
| Tool Execution | 21 | 85%+ |
| Error Scenarios | 17 | 90%+ |
| Security Controls | 24 | 90%+ |
| **Overall** | **112+** | **80%+** |

## Test Patterns

### 1. Tool Execution Pattern
```typescript
it('toolNameTool should execute and return result', async () => {
  mockClient.get.mockResolvedValueOnce(expectedData);

  const result = await toolRegistry.executeTool('tool_name', {
    param1: 'value1',
  });

  expect(result).toEqual(expectedData);
  expect(mockClient.get).toHaveBeenCalledWith('/v1/endpoint', expect.any(Object));
});
```

### 2. Error Handling Pattern
```typescript
it('should handle specific error', async () => {
  mockClient.get.mockRejectedValueOnce(new SpecificError());

  expect(() =>
    toolRegistry.executeTool('tool_name', {})
  ).rejects.toThrow(SpecificError);
});
```

### 3. Security Control Pattern
```typescript
it('should enforce security control', async () => {
  // Validate security properties
  const tool = toolRegistry.getTool('tool_name');
  expect(tool?.requiresConfirmation).toBe(true);
  expect(tool?.financialImpact).toBe(true);
});
```

## Adding More Tests

To add tests for remaining tool scenarios:

1. **Copy template**: Use existing test pattern as template
2. **Mock API response**: Set up mock client response
3. **Execute tool**: Call toolRegistry.executeTool()
4. **Verify result**: Assert expected output and client calls

### Example: Adding Test for New Tool

```typescript
describe('New Tool Category', () => {
  it('newCategoryToolTool should do X', async () => {
    const mockData = { id: '1', name: 'Test' };
    mockClient.get.mockResolvedValueOnce(mockData);

    const result = await toolRegistry.executeTool('new_category_tool', {
      id: '1',
    });

    expect(result).toEqual(mockData);
    expect(mockClient.get).toHaveBeenCalledWith('/v1/endpoint/1', expect.any(Object));
  });
});
```

## Continuous Integration

Tests run automatically on:
- ✅ Pull requests
- ✅ Commits to main
- ✅ Pre-commit hooks (optional)

### Jest Configuration
```javascript
// jest.config.js
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  coveragePathIgnorePatterns: ['/node_modules/'],
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.d.ts'],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80,
    },
  },
};
```

## Monitoring Coverage

Track coverage over time:
```bash
# Generate coverage report
npm test -- --coverage

# View HTML report
open coverage/lcov-report/index.html
```

## Phase 5 Completion Checklist

- [x] Create tool execution tests
- [x] Create error scenario tests
- [x] Create security control tests
- [ ] Run full test suite
- [ ] Verify 80%+ coverage
- [ ] Fix any failing tests
- [ ] Document test results

## Next Steps (Phase 6)

After Phase 5 completion:

1. ✅ Documentation polish
2. ✅ Configuration examples
3. ✅ Troubleshooting guide
4. ✅ Deployment procedures
5. ⏳ Final production readiness report

## Success Criteria

Phase 5 is complete when:
- ✅ 80%+ overall code coverage achieved
- ✅ All 67 tools have execution tests
- ✅ All error scenarios covered
- ✅ All security controls validated
- ✅ CI/CD pipeline green
- ✅ Ready for Phase 6 documentation

---

**Status**: Phase 5 In Progress - 112+ tests created, ready to run
