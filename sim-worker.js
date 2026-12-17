'use strict'
importScripts('economy.js')
self.onmessage = ({data}) => {
  try {
    self.postMessage({result: self.Economy.simulate(data)})
  } catch (error) {
    self.postMessage({error: error.message})
  }
}
