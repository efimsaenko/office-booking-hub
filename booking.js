"use strict";

function createDemo() {
  const desks = ["A1", "A2", "B1", "B2"];
  const rooms = ["Маяк", "Волна"];
  const groups = [
    { title: "Практикум", hours: 24, capacity: 6, taken: 5, users: new Set() },
    { title: "Растяжка", hours: 6, capacity: 8, taken: 2, users: new Set([1]) }
  ];
  const bookings = [];
  const overlaps = (a, b) => a.start < b.end && b.start < a.end;
  const valid = user => user === 1 || user === 2;

  function reserve(user, resource, start, end) {
    if (!valid(user) || ![...desks, ...rooms].includes(resource) ||
        !Number.isInteger(start) || !Number.isInteger(end) ||
        start < 0 || end > 24 || start >= end) return "invalid";
    const slot = { user, resource, start, end };
    if (bookings.some(b => b.resource === resource && overlaps(b, slot))) return "busy";
    if (desks.includes(resource)) {
      const mine = bookings.find(b => b.user === user && desks.includes(b.resource) && overlaps(b, slot));
      if (mine) return "desk:" + mine.resource;
    }
    bookings.push(slot);
    return "saved";
  }

  function cancel(user, resource, start) {
    const index = bookings.findIndex(b => b.user === user && b.resource === resource && b.start === start);
    if (index < 0) return "missing";
    bookings.splice(index, 1);
    return "cancelled";
  }

  function signup(user, index, join) {
    const group = groups[index];
    if (!valid(user) || !Number.isInteger(index) || !group || typeof join !== "boolean") return "invalid";
    if (join) {
      if (group.users.has(user)) return "duplicate";
      if (group.taken + group.users.size >= group.capacity) return "full";
      group.users.add(user);
      return "saved";
    }
    if (!group.users.has(user)) return "missing";
    if (group.hours <= 6) return "closed";
    group.users.delete(user);
    return "cancelled";
  }

  function snapshot(user, start) {
    return {
      spaces: [...desks, ...rooms].map(name => {
        const owner = bookings.find(b => b.resource === name && overlaps(b, { start, end: start + 1 }))?.user;
        return { name, mine: owner === user, busy: Boolean(owner) };
      }),
      groups: groups.map(g => ({
        title: g.title, hours: g.hours, mine: g.users.has(user),
        free: g.capacity - g.taken - g.users.size
      }))
    };
  }
  return { reserve, cancel, signup, snapshot };
}

if (typeof module !== "undefined") module.exports = createDemo;
