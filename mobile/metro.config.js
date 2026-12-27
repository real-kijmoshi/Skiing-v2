const { getDefaultConfig } = require('expo/metro-config')
const path = require('node:path')

const config = getDefaultConfig(__dirname)
// Types, coaches, geo maths and the audio codec are shared with the server and the web app.
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, '../shared')]
module.exports = config
