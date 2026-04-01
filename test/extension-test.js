'use strict'

const { assert, assertx, beforeEach, describe, it } = require('./harness')

describe('extension', () => {
  const ext = require('../lib/index')

  class MockUiCatalog {
    constructor () {
      this._files = new Map()
    }

    addFile (file) {
      const key = file.type + ':' + file.path
      if (this._files.has(key)) throw new Error('Duplicate UI file: ' + file.path)
      this._files.set(key, file)
      return file
    }

    findByType (type) {
      return [...this._files.values()].filter((f) => f.type === type)
    }

    removeFile (file) {
      return this._files.delete(file.type + ':' + file.path)
    }
  }

  const createGeneratorContext = () => { const context = {
    variables: {},
    _logger: undefined,
    on (eventName, fn) {
      this[eventName] = fn
    },
    getLogger () {
      const messages = { info: [], warn: [], error: [] }
      const logger = {
        messages,
        info (...args) { messages.info.push(args) },
        warn (...args) { messages.warn.push(args) },
        error (...args) { messages.error.push(args) },
      }
      context._logger = logger
      return logger
    },
    updateVariables (updates) {
      Object.assign(this.variables, updates)
    },
  }; return context }

  let generatorContext

  const reset = () => {
    generatorContext = createGeneratorContext()
  }

  describe('bootstrap', () => {
    beforeEach(reset)

    it('should be able to require extension', () => {
      assertx.instanceOf(ext, Object)
      assertx.instanceOf(ext.register, Function)
    })

    it('should be able to call register and set up event listeners', () => {
      ext.register.call(generatorContext, { config: {} })
      assertx.instanceOf(generatorContext.beforeProcess, Function)
      assertx.instanceOf(generatorContext.uiLoaded, Function)
    })
  })

  describe('beforeProcess listener', () => {
    beforeEach(reset)

    it('should register @asciidoctor/tabs as an Asciidoctor extension in siteAsciiDocConfig', () => {
      const siteAsciiDocConfig = { attributes: {} }
      ext.register.call(generatorContext, { config: {} })
      generatorContext.beforeProcess({ siteAsciiDocConfig })
      assertx.exist(siteAsciiDocConfig.extensions)
      assertx.length(siteAsciiDocConfig.extensions, 1)
      const registered = siteAsciiDocConfig.extensions[0]
      assertx.instanceOf(registered.register, Function)
    })

    it('should initialize extensions array if not present', () => {
      const siteAsciiDocConfig = { attributes: {} }
      ext.register.call(generatorContext, { config: {} })
      generatorContext.beforeProcess({ siteAsciiDocConfig })
      assert.ok(Array.isArray(siteAsciiDocConfig.extensions))
    })

    it('should not duplicate if tabs extension already registered', () => {
      const tabsExtension = require('@asciidoctor/tabs')
      const siteAsciiDocConfig = { attributes: {}, extensions: [tabsExtension] }
      ext.register.call(generatorContext, { config: {} })
      generatorContext.beforeProcess({ siteAsciiDocConfig })
      assertx.length(siteAsciiDocConfig.extensions, 1)
    })

    it('should not duplicate if extension with same register function already present', () => {
      const tabsExtension = require('@asciidoctor/tabs')
      const siteAsciiDocConfig = { attributes: {}, extensions: [{ register: tabsExtension.register }] }
      ext.register.call(generatorContext, { config: {} })
      generatorContext.beforeProcess({ siteAsciiDocConfig })
      assertx.length(siteAsciiDocConfig.extensions, 1)
    })
  })

  describe('uiLoaded listener', () => {
    let uiCatalog
    let playbook

    beforeEach(() => {
      reset()
      uiCatalog = new MockUiCatalog()
      playbook = { ui: { outputDir: '_' } }
    })

    it('should add tabs CSS as asset file to uiCatalog', () => {
      ext.register.call(generatorContext, { config: {} })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      const assets = uiCatalog.findByType('asset')
      const cssFile = assets.find(({ path }) => path === 'css/vendor/tabs.css')
      assertx.exist(cssFile)
      assert.equal(cssFile.out.dirname, '_/css/vendor')
      assert.equal(cssFile.out.basename, 'tabs.css')
      assert.equal(cssFile.out.path, '_/css/vendor/tabs.css')
    })

    it('should add tabs JS as asset file to uiCatalog', () => {
      ext.register.call(generatorContext, { config: {} })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      const assets = uiCatalog.findByType('asset')
      const jsFile = assets.find(({ path }) => path === 'js/vendor/tabs.js')
      assertx.exist(jsFile)
      assert.equal(jsFile.out.dirname, '_/js/vendor')
      assert.equal(jsFile.out.basename, 'tabs.js')
      assert.equal(jsFile.out.path, '_/js/vendor/tabs.js')
    })

    it('should respect custom ui outputDir', () => {
      playbook.ui.outputDir = '_static'
      ext.register.call(generatorContext, { config: {} })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      const assets = uiCatalog.findByType('asset')
      const cssFile = assets.find(({ path }) => path === 'css/vendor/tabs.css')
      assert.equal(cssFile.out.dirname, '_static/css/vendor')
      assert.equal(cssFile.out.path, '_static/css/vendor/tabs.css')
    })

    it('should append CSS link to existing head-styles.hbs partial', () => {
      const existingContent = '<link rel="stylesheet" href="{{{uiRootPath}}}/css/site.css">'
      uiCatalog.addFile({
        contents: Buffer.from(existingContent),
        type: 'partial',
        path: 'partials/head-styles.hbs',
        stem: 'head-styles',
      })
      ext.register.call(generatorContext, { config: {} })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      const partials = uiCatalog.findByType('partial')
      const headStyles = partials.find(({ path }) => path === 'partials/head-styles.hbs')
      const contents = headStyles.contents.toString()
      assertx.include(contents, 'css/site.css')
      assertx.include(contents, 'css/vendor/tabs.css')
    })

    it('should append JS script to existing footer-scripts.hbs partial', () => {
      const existingContent = '<script id="site-script" src="{{{uiRootPath}}}/js/site.js"></script>'
      uiCatalog.addFile({
        contents: Buffer.from(existingContent),
        type: 'partial',
        path: 'partials/footer-scripts.hbs',
        stem: 'footer-scripts',
      })
      ext.register.call(generatorContext, { config: {} })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      const partials = uiCatalog.findByType('partial')
      const footerScripts = partials.find(({ path }) => path === 'partials/footer-scripts.hbs')
      const contents = footerScripts.contents.toString()
      assertx.include(contents, 'js/site.js')
      assertx.include(contents, 'js/vendor/tabs.js')
      assertx.include(contents, 'async')
    })

    it('should create head-styles.hbs partial if not present', () => {
      ext.register.call(generatorContext, { config: {} })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      const partials = uiCatalog.findByType('partial')
      const headStyles = partials.find(({ path }) => path === 'partials/head-styles.hbs')
      assertx.exist(headStyles)
      assertx.include(headStyles.contents.toString(), 'css/vendor/tabs.css')
      assert.equal(headStyles.stem, 'head-styles')
    })

    it('should create footer-scripts.hbs partial if not present', () => {
      ext.register.call(generatorContext, { config: {} })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      const partials = uiCatalog.findByType('partial')
      const footerScripts = partials.find(({ path }) => path === 'partials/footer-scripts.hbs')
      assertx.exist(footerScripts)
      assertx.include(footerScripts.contents.toString(), 'js/vendor/tabs.js')
      assert.equal(footerScripts.stem, 'footer-scripts')
    })

    it('should skip adding CSS if already present in uiCatalog', () => {
      uiCatalog.addFile({
        contents: Buffer.from('/* existing */'),
        type: 'asset',
        path: 'css/vendor/tabs.css',
        out: { dirname: '_/css/vendor', basename: 'tabs.css', path: '_/css/vendor/tabs.css' },
      })
      ext.register.call(generatorContext, { config: {} })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      const assets = uiCatalog.findByType('asset')
      const cssFiles = assets.filter(({ path }) => path === 'css/vendor/tabs.css')
      assertx.length(cssFiles, 1)
      assert.equal(cssFiles[0].contents.toString(), '/* existing */')
    })

    it('should skip adding JS if already present in uiCatalog', () => {
      uiCatalog.addFile({
        contents: Buffer.from('/* existing */'),
        type: 'asset',
        path: 'js/vendor/tabs.js',
        out: { dirname: '_/js/vendor', basename: 'tabs.js', path: '_/js/vendor/tabs.js' },
      })
      ext.register.call(generatorContext, { config: {} })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      const assets = uiCatalog.findByType('asset')
      const jsFiles = assets.filter(({ path }) => path === 'js/vendor/tabs.js')
      assertx.length(jsFiles, 1)
      assert.equal(jsFiles[0].contents.toString(), '/* existing */')
    })

    it('should not duplicate tabs reference if partial already contains it', () => {
      const existingContent = '<link rel="stylesheet" href="{{{uiRootPath}}}/css/vendor/tabs.css">\n'
      uiCatalog.addFile({
        contents: Buffer.from(existingContent),
        type: 'partial',
        path: 'partials/head-styles.hbs',
        stem: 'head-styles',
      })
      ext.register.call(generatorContext, { config: {} })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      const partials = uiCatalog.findByType('partial')
      const headStyles = partials.find(({ path }) => path === 'partials/head-styles.hbs')
      const contents = headStyles.contents.toString()
      const matches = contents.match(/tabs\.css/g)
      assertx.length(matches, 1)
    })

    it('should add sync storage attributes to script tag when configured', () => {
      ext.register.call(generatorContext, { config: { sync_storage_key: 'preferred-tab', sync_storage_scope: 'session' } })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      const partials = uiCatalog.findByType('partial')
      const footerScripts = partials.find(({ path }) => path === 'partials/footer-scripts.hbs')
      const contents = footerScripts.contents.toString()
      assertx.include(contents, 'data-sync-storage-key="preferred-tab"')
      assertx.include(contents, 'data-sync-storage-scope="session"')
    })

    it('should not add sync storage attributes when not configured', () => {
      ext.register.call(generatorContext, { config: {} })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      const partials = uiCatalog.findByType('partial')
      const footerScripts = partials.find(({ path }) => path === 'partials/footer-scripts.hbs')
      const contents = footerScripts.contents.toString()
      assertx.notInclude(contents, 'data-sync-storage-key')
    })
  })

  describe('error handling', () => {
    let uiCatalog
    let playbook

    beforeEach(() => {
      reset()
      uiCatalog = new MockUiCatalog()
      playbook = { ui: { outputDir: '_' } }
    })

    it('should log error and skip if @asciidoctor/tabs cannot be required in beforeProcess', () => {
      const failingRequire = () => { throw new Error('MODULE_NOT_FOUND') }
      failingRequire.resolve = require.resolve
      generatorContext.require = failingRequire
      ext.register.call(generatorContext, { config: {} })
      const siteAsciiDocConfig = { attributes: {} }
      generatorContext.beforeProcess({ siteAsciiDocConfig })
      assertx.length(generatorContext._logger.messages.error, 1)
      assertx.include(generatorContext._logger.messages.error[0][0], '@asciidoctor/tabs')
      assertx.length(siteAsciiDocConfig.extensions, 0)
    })

    it('should log error and abort uiLoaded if package path cannot be resolved', () => {
      const mockRequire = (name) => require(name)
      mockRequire.resolve = () => { throw new Error('MODULE_NOT_FOUND') }
      generatorContext.require = mockRequire
      ext.register.call(generatorContext, { config: {} })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      assertx.length(generatorContext._logger.messages.error, 1)
      assertx.include(generatorContext._logger.messages.error[0][0], '@asciidoctor/tabs')
      assertx.empty(uiCatalog.findByType('asset'))
      assertx.empty(uiCatalog.findByType('partial'))
    })

    it('should log error for asset files missing on disk', () => {
      const mockRequire = (name) => require(name)
      mockRequire.resolve = (name) => {
        if (name === '@asciidoctor/tabs/package.json') return '/nonexistent/package.json'
        return require.resolve(name)
      }
      generatorContext.require = mockRequire
      ext.register.call(generatorContext, { config: {} })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      assertx.length(generatorContext._logger.messages.error, 2)
      assertx.empty(uiCatalog.findByType('asset'))
      assertx.notEmpty(uiCatalog.findByType('partial'))
    })

    it('should warn and ignore sync_storage_key with invalid characters', () => {
      ext.register.call(generatorContext, { config: { sync_storage_key: 'bad"value' } })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      const partials = uiCatalog.findByType('partial')
      const footerScripts = partials.find(({ path }) => path === 'partials/footer-scripts.hbs')
      const contents = footerScripts.contents.toString()
      assertx.notInclude(contents, 'data-sync-storage-key')
      assertx.length(generatorContext._logger.messages.warn, 1)
    })

    it('should warn and ignore sync_storage_scope with invalid characters when key is valid', () => {
      ext.register.call(generatorContext, { config: { sync_storage_key: 'valid-key', sync_storage_scope: '<script>' } })
      generatorContext.uiLoaded({ uiCatalog, playbook })
      const partials = uiCatalog.findByType('partial')
      const footerScripts = partials.find(({ path }) => path === 'partials/footer-scripts.hbs')
      const contents = footerScripts.contents.toString()
      assertx.include(contents, 'data-sync-storage-key="valid-key"')
      assertx.notInclude(contents, 'data-sync-storage-scope')
      assertx.length(generatorContext._logger.messages.warn, 1)
    })
  })
})
