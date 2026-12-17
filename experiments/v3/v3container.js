// V3 A: build one controller-side container and maintain a shared distribution point.
const jobs = [
    ['miner', 8, [WORK, WORK, MOVE]],
    ['carrier', 4, [CARRY, CARRY, MOVE, MOVE]],
    ['upgrader', 16, [WORK, WORK, CARRY, MOVE]]
];
const E = RESOURCE_ENERGY;
function produce(spawn, roster) {
    if (spawn.spawning) return;
    // Bootstrap independent mining and hauling first. Fill workers after stable income.
    const order = [
        [0,0],[1,0],[0,4],[1,1],[0,1],[0,5],[1,2],[1,3],
        [0,2],[0,6],[0,3],[0,7]
    ];
    for (let i = 0; i < 16; i++) order.push([2,i]);
    let plan;
    for (const [index,slot] of order) {
        const [role,,body] = jobs[index];
        if (roster[role].some(c => c.memory.slot === slot)) continue;
        const route = role === 'miner' ? Number(slot >= 4) : slot % 2;
        const prefix = role === 'miner' ? 'm' + route : role[0];
        plan = [body, prefix + '_' + Game.time, {memory: {role, slot, route}}];
        break;
    }
    if (plan) spawn.spawnCreep(...plan);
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
    for (const c of roster.miner) {
        if (c.spawning) continue;
        const {route,slot} = c.memory;
        const source = mines[route];
        const dx = route ? -1 : 1;
        const seat = point(source.pos.x + (slot%4 >= 2 ? dx : 0), source.pos.y + (slot%2 ? 1 : -1));
        if (c.pos.isNearTo(source)) c.harvest(source);
        go(c,seat,0);
    }
    const station = point(25,31);
    const bin = room.find(FIND_STRUCTURES).find(s=>s.structureType===STRUCTURE_CONTAINER);
    const site = room.find(FIND_MY_CONSTRUCTION_SITES).find(s=>s.structureType===STRUCTURE_CONTAINER);
    if (!bin && !site) room.createConstructionSite(station, STRUCTURE_CONTAINER);
    const ore = stock.filter(s => s.p.pos.y < 29);
    const local = mines.map(m => ore.filter(s => s.p.pos.inRangeTo(m,1)));
    const crew = roster.upgrader.filter(c=>!c.spawning);
    let missing = spawn.store.getFreeCapacity(E);
    let available = bin ? bin.store[E] : 0;
    const seats = [[24,31],[26,31],[25,32],[24,32],[26,32],[25,31]];
    for (const c of roster.carrier) {
        if (c.spawning) continue;
        const m = c.memory, load = c.store[E];
        if (!load) m.delivering = false;
        if (load >= 90) m.delivering = true;
        if (!m.delivering) {
            const own = local[m.route];
            if (collect(c, own.some(p=>p.left>0) ? own : ore)) continue;
            if (!load) { go(c,mines[m.route].pos,2); continue; }
            m.delivering = true;
        }
        if (missing > 0) {
            const amount = Math.min(missing,load);
            missing -= amount;
            if (c.transfer(spawn,E,amount) === ERR_NOT_IN_RANGE) go(c,spawn.pos,1);
            continue;
        }
        if (!bin) {
            // Hand directly to workers building the station. They can also pick up at the mines.
            const recipient = crew.filter(u=>u.store[E]<15 && u.pos.y>=26)
                .sort((a,b)=>c.pos.getRangeTo(a)-c.pos.getRangeTo(b))[0];
            if (recipient) {
                if (c.transfer(recipient,E)===ERR_NOT_IN_RANGE) go(c,recipient.pos,1);
            } else go(c,spawn.pos,2);
        } else if (c.transfer(bin,E)===ERR_NOT_IN_RANGE) {
            go(c,bin.pos,1);
        } else go(c,mines[m.route].pos,2);
    }
    for (const c of crew) {
        const {slot,route} = c.memory;
        if (!bin) {
            if (c.store[E]) {
                if (site && c.build(site)===ERR_NOT_IN_RANGE) go(c,site.pos,3);
            } else if (slot<4) {
                go(c,point(23+slot,28),0);
            } else if (!collect(c,ore)) go(c,mines[route].pos,2);
            continue;
        }
        if (slot < seats.length) {
            go(c,point(...seats[slot]),0);
            if (c.store[E] <= 12 && c.pos.isNearTo(bin) && available) {
                const n = Math.min(available, c.store.getFreeCapacity(E));
                if (c.withdraw(bin,E,n)===OK) available-=n;
            }
            if (c.store[E]) c.upgradeController(ctrl);
        } else if (c.store[E]) {
            if (c.upgradeController(ctrl)===ERR_NOT_IN_RANGE) {
                go(c,point(route ? 28 : 22,31),1);
                if (c.pos.y===30) go(c,ctrl.pos,3);
            }
        } else if (available >= 200 && c.pos.isNearTo(bin)) {
            if(c.withdraw(bin,E)===OK) available-=50;
        } else if (!collect(c,ore)) go(c,mines[route].pos,2);
    }
};
