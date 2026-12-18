function north(c,P){
 const dest=new RoomPosition(...P.controllers[1],P.rooms[1])
 if(c.room.name!==P.rooms[1]||!c.pos.isNearTo(dest))return transit.go(c,dest,1,2)
 const ctrl=c.room.controller
 if(!ctrl||ctrl.owner)return
 if(ctrl.reservation&&ctrl.reservation.username!==c.owner.username)c.attackController(ctrl)
 else c.reserveController(ctrl)
}
