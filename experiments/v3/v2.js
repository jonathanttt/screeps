// V2: relay at the controller, with mobile upgraders collecting surplus at the mines.
const jobs = [
    ['miner', 8, [WORK, WORK, MOVE]],
    ['carrier', 4, [CARRY, CARRY, MOVE, MOVE]],
    ['upgrader', 16, [WORK, WORK, CARRY, MOVE]]
];
const E = RESOURCE_ENERGY;
function produce(spawn, roster) {
    if (spawn.spawning) return;
    let best = 1, plan;
    for (const [role, target, body] of jobs) {
        const group = roster[role];
        if (group.length / target >= best) continue;
        best = group.length / target;
        let slot = 0;
        while (group.some(c => c.memory.slot === slot)) slot++;
        const route = role === 'miner' ? Number(slot >= 4) : slot % 2;
        const prefix = role === 'miner' ? 'm' + route : role[0];
        plan = [body, prefix + '_' + Game.time, {memory: {role, slot, route}}];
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
            const near = local[m.route];
            if (collect(c,near.length ? near : ore)) continue;
            if (!load) { go(c,mines[m.route].pos,2); continue; }
            m.delivering = true;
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
        if (slot < 6) {
            // Three workers in reach of each courier drop.
            const seat = point((route ? 27 : 23) + Math.floor(slot/2) - 1,31);
            if (!c.pos.isEqualTo(seat)) go(c,seat,0);
            if (c.store[E] <= 8) collect(c,deposits.filter(s => c.pos.isNearTo(s.p)));
            if (c.store[E]) c.upgradeController(ctrl);
        } else if (c.store[E]) {
            if (c.upgradeController(ctrl) === ERR_NOT_IN_RANGE) go(c,ctrl.pos,3);
        } else {
            if (!collect(c,ore)) go(c,mines[route].pos,2);
        }
    }
};
