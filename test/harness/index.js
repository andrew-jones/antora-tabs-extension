'use strict'

process.env.NODE_ENV = 'test'

// Load Asciidoctor.js first to make the Opal runtime available globally,
// which is required by @asciidoctor/tabs transpiled Ruby code.
require('@asciidoctor/core')()

const assertx = require('./assertx')
const { assert } = assertx
const { afterEach, beforeEach, describe, it } = require('node:test')

function spy (method) {
  const calls = []
  const methodProxy = function (...args) {
    calls.push(args)
    return method.apply(this, args)
  }
  return Object.defineProperty(methodProxy, 'calls', { get: () => calls })
}

module.exports = { afterEach, assert, assertx, beforeEach, describe, it, spy }
