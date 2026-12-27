'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),Q=require('q')
const {install}=require('../../../economy/tri/frozen.cjs')
const id=n=>({$and:[{user:n},{activeWorld:true}]})
test('private runner keeps active users separate and driver key rewrites never enter the cache',async()=>{
  let calls=0
  const db={findOne(q){calls++;const user=q.$and[0].user;return Q({user,activeWorld:true,modules:{'a$DOT$b':user}})}}
  install(db,Q,200)
  const d=await db.findOne(id('a'))
  delete d.modules['a$DOT$b']
  for(const k of ['b','a','b'])assert.equal((await db.findOne(id(k))).modules['a$DOT$b'],k)
  assert.equal(calls,2)
})
test('reject a changed frozen program and bypass unrelated queries',async()=>{
  let calls=0
  const db={findOne(){calls++;return Q({user:'a',activeWorld:true,modules:{main:String(calls)}})}}
  install(db,Q,2)
  await db.findOne(id('a'));await db.findOne(id('a'))
  assert.equal(calls,1)
  await assert.rejects(Promise.resolve(db.findOne(id('a'))),/program changed/)
  await db.findOne({});await db.findOne({...id('a'),x:1});await db.findOne(id('a'),{})
  assert.equal(calls,5)
})
