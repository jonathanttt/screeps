// V3 hybrid. All cargo is transferred physically. Each source has a three-miner
// loading dock. One controller-side container is built and stocked during play.
const E = RESOURCE_ENERGY;
const bodies = {
    miner: [WORK, WORK, CARRY, MOVE],
    carrier: [CARRY, CARRY, CARRY, MOVE, MOVE, MOVE],
    upgrader: [WORK, WORK, CARRY, MOVE]
};
const order = ['m0','c0','m1','m2','c2','m3','c1','m4','m5','c3','u0','u1',
               'c4','c5','u2','u3','u4','u5','u6','u7'];
function produce(spawn, roster) {
    if (spawn.spawning || spawn.store[E] < 300) return;
    for (const code of order) {
        const role = {m:'miner', c:'carrier', u:'upgrader'}[code[0]];
        const slot = Number(code[1]);
        if (roster[role].some(c => c.memory.slot === slot)) continue;
        const route = role === 'miner' ? Number(slot >= 3) : slot % 2;
        const prefix = role === 'miner' ? 'm' + route : code[0];
        spawn.spawnCreep(bodies[role], prefix + '_' + Game.time, {memory:{role, route, slot}});
        break;
    }
}
function go(c, pos, range=0) {
    if (!c.fatigue && !c.pos.inRangeTo(pos,range)) {
        c.moveTo(pos, {range,maxRooms:1,reusePath:1,ignoreCreeps:false,plainCost:1});
    }
}
module.exports.loop = function() {
    const spawn = Game.spawns.Spawn1;
    if (!spawn) return;
    const room = spawn.room, ctrl = room.controller;
    const roster = {miner:[],carrier:[],upgrader:[]};
    for (const name in Memory.creeps) if (!Game.creeps[name]) delete Memory.creeps[name];
    for (const c of Object.values(Game.creeps)) roster[c.memory.role].push(c);
    produce(spawn,roster);
    const miners = roster.miner.filter(c=>!c.spawning);
    const trucks = roster.carrier.filter(c=>!c.spawning);
    const crew = roster.upgrader.filter(c=>!c.spawning).sort((a,b)=>a.memory.slot-b.memory.slot);
    const mines = room.find(FIND_SOURCES).sort((a,b)=>a.pos.x-b.pos.x);
    const pos = (x,y)=>new RoomPosition(x,y,room.name);
    const station = pos(25,32);
    const bin = room.find(FIND_STRUCTURES).find(s=>s.structureType===STRUCTURE_CONTAINER);
    const site = room.find(FIND_MY_CONSTRUCTION_SITES).find(s=>s.structureType===STRUCTURE_CONTAINER);
    if (!bin && !site) room.createConstructionSite(station,STRUCTURE_CONTAINER);
    const docks = [pos(19,21),pos(33,18)];
    const ore = room.find(FIND_DROPPED_RESOURCES).filter(p=>p.resourceType===E);
    const buried = room.find(FIND_TOMBSTONES).filter(t=>t.store[E]);
    let missing = spawn.store.getFreeCapacity(E);
    // Limit the number of couriers detouring to a nearly full spawn.
    const recipients = crew.map(u=>({u,free:u.store.getFreeCapacity(E)}));
    const ready = [];
    for (const c of trucks) {
        const m=c.memory;
        if (!c.store[E]) m.delivery=false;
        if (c.store[E]>=140 || (c.store[E] && c.ticksToLive<20)) m.delivery=true;
        if (m.delivery) ready.push(c);
    }
    ready.sort((a,b)=>a.pos.getRangeTo(spawn)-b.pos.getRangeTo(spawn));
    for (const c of ready) {
        const dock=docks[c.memory.route];
        if (missing>0) {
            const n=Math.min(missing,c.store[E]);
            missing-=n;
            if (c.transfer(spawn,E,n)===ERR_NOT_IN_RANGE) go(c,spawn.pos,1);
            else if (n===c.store[E]) go(c,dock);
            continue;
        }
        if (bin && bin.store.getFreeCapacity(E)>=c.store[E]) {
            if (c.transfer(bin,E)===OK) go(c,dock);
            else go(c,pos(c.memory.route ? 26 : 24,31));
            continue;
        }
        // While building (and on bin overflow), deliver to the workers themselves.
        const target=recipients.filter(t=>t.free>=Math.min(c.store[E],30))
            .sort((a,b)=>c.pos.getRangeTo(a.u)-c.pos.getRangeTo(b.u) || b.free-a.free)[0];
        if (target) {
            const n=Math.min(target.free,c.store[E]);
            target.free-=n;
            if (c.transfer(target.u,E,n)===ERR_NOT_IN_RANGE) go(c,target.u.pos,1);
            else if (n===c.store[E]) go(c,dock);
        } else go(c,station,4);
    }
    for (let route=0;route<2;route++) {
        const dock=docks[route], source=mines[route];
        const queue=trucks.filter(c=>c.memory.route===route && !c.memory.delivery)
            .sort((a,b)=>b.store[E]-a.store[E] || a.pos.getRangeTo(dock)-b.pos.getRangeTo(dock));
        const receivers=queue.map(c=>({c,free:c.store.getFreeCapacity(E)}));
        for (const m of miners.filter(c=>c.memory.route===route)) {
            const seat=pos(source.pos.x+(route?-1:1),source.pos.y+[0,1,-1][m.memory.slot%3]);
            // Bootstrap without waiting a full 300 ticks for passive recharge.
            if (!trucks.length && m.memory.slot===0) {
                if (m.store[E]>=48) m.memory.returning=true;
                if (m.memory.returning && m.store[E]) {
                    if (m.transfer(spawn,E)===ERR_NOT_IN_RANGE) go(m,spawn.pos,1);
                    else { m.memory.returning=false;go(m,seat); }
                    continue;
                }
            }
            go(m,seat);
            if (!m.pos.isNearTo(source)) continue;
            let free=m.store.getFreeCapacity(E);
            const r=receivers.find(r=>r.free && r.c.pos.isEqualTo(dock) && m.pos.isNearTo(r.c));
            if (r && m.store[E]) {
                const n=Math.min(r.free,m.store[E]);
                if (m.transfer(r.c,E,n)===OK) { r.free-=n; free+=n; }
            }
            // Transfer resolves before harvest. Keep unsold energy inside CARRY.
            if (free>=4) m.harvest(source);
        }
        for (let i=0;i<receivers.length;i++) {
            const {c,free}=receivers[i];
            if (free<=10 || (source.energy===0 && free<125)) {
                c.memory.delivery=true;
                go(c,missing ? spawn.pos : station,1);
            } else if (!i) {
                go(c,dock);
                if (c.pos.isEqualTo(dock)) {
                    const loose=ore.find(p=>c.pos.isNearTo(p));
                    const tomb=buried.find(t=>c.pos.isNearTo(t));
                    if (loose) c.pickup(loose);
                    else if(tomb) c.withdraw(tomb,E);
                }
            } else {
                go(c,pos(dock.x+(route?-2:2),dock.y+(i===1?-1:1)));
            }
        }
    }
    const seats=[[24,33],[26,33],[25,33],[24,32],[26,32],[25,32],[25,31],[23,31]];
    let available=bin ? bin.store[E] : 0;
    for (const u of crew) {
        const i=u.memory.slot, load=u.store[E];
        if (!bin) {
            // Keep the two inbound paths open. Every builder is a real upgrader.
            go(u,pos(22+i%7,i===7?30:29));
            if (load && site && u.pos.inRangeTo(site,3)) u.build(site);
            continue;
        }
        go(u,pos(...seats[i]));
        if (i===3 && load>=24) {
            const extra=crew.find(c=>c.memory.slot===7 && c.store[E]<=12 && c.pos.isNearTo(u));
            if (extra) u.transfer(extra,E,Math.min(load-4,extra.store.getFreeCapacity(E)));
        }
        if (load<=14 && available>0 && u.pos.isNearTo(bin)) {
            const n=Math.min(available,50-load);
            if (u.withdraw(bin,E,n)===OK) available-=n;
        }
        if (load) u.upgradeController(ctrl);
    }
};
