'use strict'

const assert = require('node:assert/strict')

const assertx = {
  assert,
  empty: (actual) => assert.equal(actual.length, 0, 'Expected value to be empty'),
  exist: (actual) => assert.notEqual(actual ?? null, null, `Expected value to exist`),
  hasProperty (actual, expectedKey, expectedValue) {
    if (arguments.length > 2) {
      return assert(
        actual != null && expectedKey in actual && actual[expectedKey] === expectedValue,
        `Expected object to have property '${expectedKey}' with value '${expectedValue}'`
      )
    }
    return assert(actual != null && expectedKey in actual, `Expected object to have property '${expectedKey}'`)
  },
  include: (actual, expected) => assert(actual.includes(expected), `Expected value to include ${JSON.stringify(expected)}`),
  instanceOf: (actual, expected) => assert(actual instanceof expected, `Expected value to be an instance of ${expected.name}`),
  length: (actual, expected) => assert.equal(actual.length, expected, `Expected length ${expected}, got ${actual.length}`),
  notEmpty: (actual) => assert.notEqual(actual.length, 0, 'Expected value to not be empty'),
  notInclude: (actual, expected) => assert(!actual.includes(expected), `Expected value to not include ${JSON.stringify(expected)}`),
  startWith: (actual, expected) => assert(actual.startsWith(expected), `Expected value to start with ${JSON.stringify(expected)}`),
}

module.exports = assertx
