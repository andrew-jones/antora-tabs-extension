'use strict'

const fs = require('node:fs')
const ospath = require('node:path')

const PACKAGE_NAME = 'antora-tabs-extension'
const TABS_PACKAGE = '@asciidoctor/tabs'
const CSS_VENDOR_PATH = 'css/vendor/tabs.css'
const JS_VENDOR_PATH = 'js/vendor/tabs.js'
const HEAD_STYLES_PARTIAL = 'partials/head-styles.hbs'
const FOOTER_SCRIPTS_PARTIAL = 'partials/footer-scripts.hbs'
const SAFE_ATTR_RX = /^[\w-]+$/

function tryRequire (contextRequire, id) {
  if (contextRequire) {
    try { return contextRequire(id) } catch {}
  }
  return require(id)
}

function tryResolve (contextResolve, id) {
  if (contextResolve) {
    try { return contextResolve(id) } catch {}
  }
  return require.resolve(id)
}

module.exports.register = function ({ config }) {
  const logger = this.getLogger(PACKAGE_NAME)
  const contextRequire = this.require
  const contextResolve = contextRequire && contextRequire.resolve

  this.on('beforeProcess', ({ siteAsciiDocConfig }) => {
    if (!siteAsciiDocConfig.extensions) siteAsciiDocConfig.extensions = []
    let tabsExtension
    try {
      tabsExtension = tryRequire(contextRequire, TABS_PACKAGE)
    } catch {
      logger.error(`${TABS_PACKAGE} is required but could not be resolved. Install it: npm i ${TABS_PACKAGE}`)
      return
    }
    if (!siteAsciiDocConfig.extensions.some((ext) => ext === tabsExtension || ext.register === tabsExtension.register)) {
      siteAsciiDocConfig.extensions.push(tabsExtension)
    }
  })

  this.on('uiLoaded', ({ uiCatalog, playbook }) => {
    const uiOutputDir = playbook.ui.outputDir
    let tabsPackagePath
    try {
      tabsPackagePath = ospath.dirname(tryResolve(contextResolve, TABS_PACKAGE + '/package.json'))
    } catch {
      logger.error(`Could not resolve ${TABS_PACKAGE} package path. Is it installed?`)
      return
    }

    addAssetFile(uiCatalog, logger, uiOutputDir, CSS_VENDOR_PATH,
      ospath.join(tabsPackagePath, 'dist', 'css', 'tabs.css'))

    addAssetFile(uiCatalog, logger, uiOutputDir, JS_VENDOR_PATH,
      ospath.join(tabsPackagePath, 'dist', 'js', 'tabs.js'))

    appendToPartial(uiCatalog, logger, HEAD_STYLES_PARTIAL,
      '<link rel="stylesheet" href="{{{uiRootPath}}}/css/vendor/tabs.css">')

    const syncStorageKey = config.sync_storage_key || config.syncStorageKey
    const syncStorageScope = config.sync_storage_scope || config.syncStorageScope
    let scriptAttrs = ''
    if (syncStorageKey != null) {
      if (typeof syncStorageKey !== 'string' || !SAFE_ATTR_RX.test(syncStorageKey)) {
        logger.warn(`Ignoring invalid sync_storage_key: ${syncStorageKey} (must match ${SAFE_ATTR_RX})`)
      } else {
        scriptAttrs += ` data-sync-storage-key="${syncStorageKey}"`
        if (syncStorageScope != null) {
          if (typeof syncStorageScope !== 'string' || !SAFE_ATTR_RX.test(syncStorageScope)) {
            logger.warn(`Ignoring invalid sync_storage_scope: ${syncStorageScope} (must match ${SAFE_ATTR_RX})`)
          } else {
            scriptAttrs += ` data-sync-storage-scope="${syncStorageScope}"`
          }
        }
      }
    }
    appendToPartial(uiCatalog, logger, FOOTER_SCRIPTS_PARTIAL,
      `<script async src="{{{uiRootPath}}}/js/vendor/tabs.js"${scriptAttrs}></script>`)
  })
}

function addAssetFile (uiCatalog, logger, uiOutputDir, assetPath, sourcePath) {
  if (uiCatalog.findByType('asset').some(({ path }) => path === assetPath)) {
    logger.info(`The following file already exists in your UI: ${assetPath}, skipping`)
    return
  }
  if (!fs.existsSync(sourcePath)) {
    logger.error(`Expected asset file not found: ${sourcePath}`)
    return
  }
  const basename = ospath.posix.basename(assetPath)
  const dirname = ospath.posix.join(uiOutputDir, ospath.posix.dirname(assetPath))
  uiCatalog.addFile({
    contents: fs.createReadStream(sourcePath),
    type: 'asset',
    path: assetPath,
    out: { dirname, basename, path: ospath.posix.join(dirname, basename) },
  })
}

function appendToPartial (uiCatalog, logger, partialPath, content) {
  const partials = uiCatalog.findByType('partial')
  const existing = partials.find(({ path }) => path === partialPath)
  if (existing) {
    const currentContents = existing.contents.toString()
    if (currentContents.includes(content.trim())) {
      logger.info(`Tabs reference already present in ${partialPath}, skipping`)
      return
    }
    uiCatalog.removeFile(existing)
    uiCatalog.addFile({
      contents: Buffer.from(currentContents.trimEnd() + '\n' + content + '\n'),
      type: 'partial',
      path: partialPath,
      stem: ospath.posix.basename(partialPath, '.hbs'),
    })
  } else {
    uiCatalog.addFile({
      contents: Buffer.from(content + '\n'),
      type: 'partial',
      path: partialPath,
      stem: ospath.posix.basename(partialPath, '.hbs'),
    })
  }
}
