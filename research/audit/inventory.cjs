'use strict'
// Read Git objects, never load programs from other branches. Use --find to
// search unique bodies even when ref names differ or a file has been moved.
const cp=require('node:child_process'),path=require('node:path')
const cwd=path.resolve(__dirname,'../..')
function git(...args){
  return cp.execFileSync('git',args,{cwd,encoding:'utf8',maxBuffer:48*1024*1024}).trimEnd()
}
const source=p=>/\.(?:[cm]?js|tsx?|jsx|md)$/i.test(p)&&!/(?:^|\/)(?:node_modules|vendor|dist[^/]*|scratch|results?|docs|assets|coverage|replays?|web)(?:\/|$)/i.test(p)&&!/(?:\.test\.|template|replay-|package-lock|\.min\.)/.test(p)
function tree(ref,all=false){
 const files=new Map()
 for(const row of git('ls-tree','-rl',ref).split('\n')){
   const [meta,p]=row.split('\t')
   const [,type,id,size]=meta.split(/ +/)
   if(type!=='blob'||!p)continue
   if(all ? /\.(?:[cm]?js|tsx?|jsx|md|html?|json|csv|txt|css|yml|yaml)$/i.test(p)&&Number(size)<=1000000 : source(p))
     files.set(p,id)
 }
 return files
}
function inventory(base='HEAD',all=false){
 const root=tree(base,all),seen=new Set(root.values()),byId=new Map(),refs=[]
 const names=git('for-each-ref','--format=%(refname:short)','refs/heads','refs/remotes/origin').split('\n')
 const remote=names.filter(r=>r.startsWith('origin/'))
 for(const [p,id] of root)byId.set(id,{ref:base,p})
 const unique=new Map()
 for(const ref of [...remote,...names.filter(k=>!remote.includes(k))]){
   if(ref==='origin/HEAD'||/(?:^|\/)(?:gh-pages|pages)(?:\/|$)/.test(ref))continue
   const sha=git('rev-parse',ref),files=unique.get(sha)||tree(ref,all)
   unique.set(sha,files)
   let extra=0
   for(const [p,id] of files){
     if(!seen.has(id))extra++
     if(!byId.has(id))byId.set(id,{p,ref})
   }
   refs.push({ref,sha:sha.slice(0,10),files:files.size,extra})
 }
 return {base:git('rev-parse',base),tracked:git('ls-tree','-r','--name-only',base).split('\n').length,refs,byId,root,seen}
}
function find(data,query){
 const terms=query.toLowerCase().split('|').filter(Boolean)
 if(!terms.length)throw Error('Please give a non-empty search term')
 // Batch reads avoid launching a new Git process per file.
 const list=[...data.byId],results=[]
 for(let i=0;i<list.length;i+=40){
   const group=list.slice(i,i+40)
   const buf=cp.execFileSync('git',['cat-file','--batch'],{cwd,input:group.map(a=>a[0]).join('\n')+'\n',maxBuffer:64*1024*1024})
   let start=0
   for(const [id,{ref,p}] of group){
     const end=buf.indexOf(10,start),meta=buf.toString('ascii',start,end).split(' ')
     if(meta[0]!==id||meta[1]!=='blob')throw Error('unexpected Git object')
     start=end+1
     const text=buf.toString('utf8',start,start+Number(meta[2]))
     start+=Number(meta[2])+1
     const lines=text.split(/\r?\n/)
     const k=lines.findIndex(l=>terms.some(t=>l.toLowerCase().includes(t)))
     if(k>=0)results.push({ref,p,line:k+1,example:lines[k].trim().slice(0,140)})
   }
 }
 return results
}
if(require.main===module){
 const a=process.argv.slice(2),data=inventory(a.includes('--base')?a[a.indexOf('--base')+1]:'HEAD',a.includes('--all'))
 if(a.includes('--find')){
   const rows=find(data,a[a.indexOf('--find')+1])
   for(const r of rows)console.log(r.ref+':'+r.p+':'+r.line+'  '+r.example)
   console.log(rows.length+' unique files')
 }else{
   console.log(data.base,data.tracked+' tracked paths',data.refs.length+' branch refs',data.byId.size+' unique text blobs')
   for(const r of data.refs)console.log(r.ref,r.sha,r.files,r.extra)
 }
}
module.exports={inventory,find,source}
