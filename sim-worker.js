'use strict'
importScripts('economy.js?v=3')
self.onmessage = ({data}) => {
  try {
    self.postMessage({result: self.Economy.simulate(data)})
  } catch (error) {
    self.postMessage({error: error.message})
  }
}
