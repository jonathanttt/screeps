'use strict'
// A room may be reachable before its sources have been seen. Keep the
// economic scout's tentative route separate from surveyed freight routes.
function step(m,here,home,paths,rooms,now,recall,explore){
  const old=m.march
  if(here===home){
    if(recall||!explore){delete m.march;return}
    const valid=old&&old.at>now-150&&!old.back&&!rooms[old.dest].blocked&&
      rooms[old.dest].seen<old.at&&paths[old.dest]?.join('/')===old.path.join('/')
    if(!valid)m.march={path:paths[explore].slice(),dest:explore,at:now}
  }
  const route=m.march
  if(!route)return
  const {path,dest,at}=route
  m.target=dest
  const i=path.indexOf(here)
  if(i<0){delete m.march;return}
  if(recall||here===dest||now-at>=150||rooms[dest].seen>=at||
    (here!==home&&(rooms[here]?.threat||rooms[here]?.blocked)))route.back=true
  if(route.back&&i===0){delete m.march;return}
  return path[i+(route.back?-1:1)]
}
module.exports={step}
