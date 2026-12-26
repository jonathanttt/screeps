'use strict'
const {startMatch}=require('../i/run.cjs')
const {match}=require('./match.cjs')
const {observe}=require('../l/run.cjs')
startMatch({dir:__dirname,match,observe})
