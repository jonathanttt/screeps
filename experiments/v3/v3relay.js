// V3 relay: cache fresh energy inside four WORK/CARRY workers at the two mines.
const jobs = [
    ['miner', 8, [WORK, WORK, MOVE]],
    ['carrier', 4, [CARRY, CARRY, MOVE, MOVE]],
    ['upgrader', 16, [WORK, WORK, CARRY, MOVE]]
];
const E = RESOURCE_ENERGY;
function produce(spawn, roster) {
    if (spawn.spawning) return;
    // Alternate the two mines early; delay spare seats until the freight network is live.
    const sequence = ['m0','c0','m4','c1','m1','c2','m5','c3','u0','u1','u6','u7',
        'u2','u3','u8','u9','u4','u5','m2','m6','u10','u11','u12','u13','m3','m7','u14','u15'];
    for (const key of sequence) {
        const [role,target,body] = jobs.find(j => j[0][0] === key[0]);
        const slot=+key.slice(1);
        if (roster[role].some(c=>c.memory.slot===slot)) continue;
        const route=role==='miner'?Number(slot>=4):slot%2;
        const prefix=role==='miner'?'m'+route:role[0];
        spawn.spawnCreep(body,prefix+'_'+Game.time,{memory:{role,slot,route}});
        return;
    }
}
function go(c, pos, range) {
    if (!c.fatigue && !c.pos.inRangeTo(pos, range))
        c.moveTo(pos, {range, maxRooms: 1, reusePath: 2, ignoreCreeps: false});
}
module.exports.loop = function() {
    const spawn = Game.spawns.Spawn1;
    if (!spawn) return;
    const room = spawn.room, ctrl = room.controller;
    const roster = {miner: [], carrier: [], upgrader: []};
    for (const name in Memory.creeps) if (!Game.creeps[name]) delete Memory.creeps[name];
    for (const name in Game.creeps) {
        const c = Game.creeps[name];
        if (roster[c.memory.role]) roster[c.memory.role].push(c);
    }
    produce(spawn, roster);
    const mines = room.find(FIND_SOURCES).sort((a,b) => a.pos.x - b.pos.x);
    const point = (x,y) => new RoomPosition(x, y, room.name);
    const stock = room.find(FIND_DROPPED_RESOURCES)
        .filter(p => p.resourceType === E)
        .map(p => ({p, left:p.amount}));
    function collect(c, piles) {
        let best, score = 0;
        const free = c.store.getFreeCapacity(E);
        for (const pile of piles) {
            if (pile.left <= 0) continue;
            const d = c.pos.getRangeTo(pile.p);
            const value = Math.min(pile.left,free) / Math.max(1,d);
            if (value > score) { score = value; best = pile; }
        }
        if (!best) return false;
        if (c.pickup(best.p) === ERR_NOT_IN_RANGE) go(c,best.p.pos,1);
        best.left -= Math.min(free,best.left);
        return true;
    }
    const relay=[[],[]];
    const available=[0,0];
    for (const c of roster.upgrader) {
        const {route, slot}=c.memory;
        if (slot<6 || slot>=10 || c.spawning) continue;
        const source=mines[route], dx=route?-1:1;
        const seat=point(source.pos.x+dx,source.pos.y+(slot>=8?1:0));
        go(c,seat,0);
        if(c.pos.isNearTo(source)) {
            relay[route].push(c);
            if(c.store.getFreeCapacity(E)>=4) {
                c.harvest(source);
                available[route]++;
            }
        }
    }
    for (const c of roster.miner) {
        if (c.spawning) continue;
        const {route,slot} = c.memory;
        const source = mines[route];
        const dx = route ? -1 : 1;
        const k=slot%4;
        const offsets=[[0,1],[dx,-1],[0,-1],[-dx,1]];
        const seat=point(source.pos.x+offsets[k][0],source.pos.y+offsets[k][1]);
        go(c,seat,0);
        if (!c.pos.isNearTo(source)) continue;
        // Pace floor drops according to remaining supply and time until source renewal.
        const left=source.ticksToRegeneration||300;
        const required=Math.ceil(source.energy / Math.max(1,left) / 4);
        if(available[route]<required) {
            c.harvest(source);
            available[route]++;
        }
    }
    const used=new Set();
    function handoff(c,route) {
        let free=c.store.getFreeCapacity(E);
        for(const donor of relay[route]){
            if(!free || !donor.pos.isNearTo(c) || used.has(donor.name) || !donor.store[E])continue;
            const n=Math.min(free,donor.store[E]);
            if(donor.transfer(c,E,n)===OK){free-=n;used.add(donor.name);}
        }
        return free;
    }
    const deposits = stock.filter(s => s.p.pos.y >= 29);
    const ore = stock.filter(s => s.p.pos.y < 29);
    const local = mines.map(m => ore.filter(s => s.p.pos.inRangeTo(m,1)));
    let missing = spawn.store.getFreeCapacity(E);
    for (const c of roster.carrier) {
        if (c.spawning) continue;
        const m = c.memory, load = c.store[E];
        if (!load) m.delivering = false;
        if (load >= 90) m.delivering = true;
        if (!m.delivering) {
            const near=local[m.route], src=mines[m.route];
            const dock=point(src.pos.x+(m.route?-2:2),src.pos.y+1);
            const free=handoff(c,m.route);
            if(free<=8) {
                go(c,missing?spawn.pos:point(m.route?27:23,30),1);
                continue;
            }
            if(free<c.store.getFreeCapacity(E)) continue;
            if(relay[m.route].length && !c.pos.inRangeTo(dock,1)){
                go(c,dock,0); continue;
            }
            if(collect(c,near.filter(s=>s.left>=Math.min(free,18))))continue;
            if(load<64) {go(c,dock,0);continue;}
            m.delivering=true;
        }
        if (missing > 0) {
            const amount = Math.min(missing,load);
            missing -= amount;
            if (c.transfer(spawn,E,amount) === ERR_NOT_IN_RANGE) go(c,spawn.pos,1);
            continue;
        }
        const x = m.route ? 27 : 23;
        const station = point(x,30);
        if (c.pos.isEqualTo(station)) {
            c.drop(E);
            go(c,mines[m.route].pos,2);
        } else go(c,station,0);
    }
    for (const c of roster.upgrader) {
        if (c.spawning) continue;
        const {slot, route} = c.memory;
        if (slot>=6 && slot<10) continue;
        if (slot < 6) {
            // Three workers in reach of each courier drop.
            const seat = point((route ? 27 : 23) + Math.floor(slot/2) - 1,31);
            if (!c.pos.isEqualTo(seat)) go(c,seat,0);
            if (c.store[E] <= 8) collect(c,deposits.filter(s => c.pos.isNearTo(s.p)));
            if (c.store[E]) c.upgradeController(ctrl);
        } else if (c.store[E]) {
            if (c.upgradeController(ctrl) === ERR_NOT_IN_RANGE) go(c,ctrl.pos,3);
        } else {
            if (!collect(c,ore.filter(s=>s.left>=16))) {
                if(handoff(c,route)===50) go(c,mines[route].pos,2);
            }
        }
    }
};
