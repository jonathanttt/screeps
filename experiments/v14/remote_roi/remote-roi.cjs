'use strict'
const fs = require('node:fs')
const path = require('node:path')
const code = fs.readFileSync(path.join(__dirname, 'roi.js'), 'utf8').replaceAll('\r\n','\n')

function replaceOnce(source, anchor, body) {
  if (source.split(anchor).length !== 2) throw Error('V14 ROI integration drift: ' + anchor)
  return source.replace(anchor, () => body)
}
function apply(bot) {
  bot.roi = code
  bot.adaptive = replaceOnce(bot.adaptive, '  return state.mask\n}',
    "  return state.mask=require('roi').dispatch(state.mask,remote,crew,sp)\n}")
  bot.infra = replaceOnce(bot.infra, '  const contest=invest&&extensions.length>=7&&level>=3&&',
    "  const contest=invest&&extensions.length>=7&&level>=3&&\n    require('roi').reserve(remote,agents,approach,right,expiry)&&")
  return bot
}
module.exports = {apply}
