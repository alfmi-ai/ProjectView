const assert = require('node:assert/strict');
const { test } = require('node:test');

const {
  applyProjectTaskOrderToGrouped,
  assignGroupedOrder,
  getGroupedOrder,
  moveEntry,
  sortGroupedEntries,
  sortProjectTasksByGroupedOrder,
} = require('../task-order.js');

function createEntry(task, projectIndex, index) {
  return { task, projectIndex, index };
}

test('grouped entries keep collection order until an order is saved', () => {
  const entries = [
    createEntry({ id: 'AL-01' }, 1, 0),
    createEntry({ id: 'AL-11' }, 1, 1),
    createEntry({ id: 'LO-02' }, 2, 0),
  ];

  assert.deepEqual(
    sortGroupedEntries(entries).map((entry) => entry.task.id),
    ['AL-01', 'AL-11', 'LO-02'],
  );
});

test('cross-project grouped order can put a LO task above AL tasks', () => {
  const projects = [
    { id: 'alfmir-ai', tasks: [{ id: 'AL-01' }, { id: 'AL-11' }] },
    { id: 'lochner-tech', tasks: [{ id: 'LO-02' }, { id: 'LO-01' }] },
  ];
  const entries = projects.flatMap((project, projectIndex) =>
    project.tasks.map((task, index) => createEntry(task, projectIndex, index)),
  );

  const sourcePosition = entries.findIndex((entry) => entry.task.id === 'LO-02');
  const targetPosition = entries.findIndex((entry) => entry.task.id === 'AL-01');
  const reorderedEntries = moveEntry(entries, sourcePosition, targetPosition);
  assignGroupedOrder(reorderedEntries);

  assert.deepEqual(
    sortGroupedEntries(entries).map((entry) => entry.task.id),
    ['LO-02', 'AL-01', 'AL-11', 'LO-01'],
  );
  assert.deepEqual(
    projects[0].tasks.map((task) => task.id),
    ['AL-01', 'AL-11'],
    'moving a grouped row must not move the task to another project',
  );
  assert.deepEqual(
    projects[1].tasks.map((task) => task.id),
    ['LO-02', 'LO-01'],
  );
});

test('ordered entries come first and unordered entries keep their position after them', () => {
  const entries = [
    createEntry({ id: 'AL-01' }, 1, 0),
    createEntry({ id: 'AL-11' }, 1, 1),
    createEntry({ id: 'LO-02', groupedOrder: 0 }, 2, 0),
    createEntry({ id: 'LO-01', groupedOrder: 1 }, 2, 1),
  ];

  assert.deepEqual(
    sortGroupedEntries(entries).map((entry) => entry.task.id),
    ['LO-02', 'LO-01', 'AL-01', 'AL-11'],
  );
});

test('moveEntry inserts the moved entry before the target entry', () => {
  const entries = [
    createEntry({ id: 'A' }, 0, 0),
    createEntry({ id: 'B' }, 0, 1),
    createEntry({ id: 'C' }, 0, 2),
  ];

  assert.deepEqual(
    moveEntry(entries, 0, 2).map((entry) => entry.task.id),
    ['B', 'A', 'C'],
  );
  assert.deepEqual(
    moveEntry(entries, 2, 0).map((entry) => entry.task.id),
    ['C', 'A', 'B'],
  );
  assert.deepEqual(
    moveEntry(entries, 1, 1).map((entry) => entry.task.id),
    ['A', 'B', 'C'],
  );
  assert.deepEqual(
    moveEntry(entries, -1, 2).map((entry) => entry.task.id),
    ['A', 'B', 'C'],
  );
});

test('assignGroupedOrder stores sequential positions and reports changes', () => {
  const alTask = { id: 'AL-01' };
  const loTask = { id: 'LO-02' };
  const entries = [
    createEntry(loTask, 2, 0),
    createEntry(alTask, 1, 0),
  ];

  assert.equal(assignGroupedOrder(entries), true);
  assert.equal(loTask.groupedOrder, 0);
  assert.equal(alTask.groupedOrder, 1);
  assert.equal(assignGroupedOrder(entries), false);
});

test('getGroupedOrder ignores missing and non-finite values', () => {
  assert.equal(getGroupedOrder({}), null);
  assert.equal(getGroupedOrder({ groupedOrder: Number.NaN }), null);
  assert.equal(getGroupedOrder({ groupedOrder: Infinity }), null);
  assert.equal(getGroupedOrder({ groupedOrder: 0 }), 0);
});

test('grouped dividers participate in grouped ordering alongside tasks', () => {
  const divider = { id: 'GDIV-1' };
  const entries = [
    { task: { id: 'AL-01' }, projectIndex: 0, index: 0 },
    { divider, index: 0 },
    { task: { id: 'LO-01' }, projectIndex: 1, index: 0 },
  ];

  const moved = moveEntry(entries, 1, 0);
  assignGroupedOrder(moved);

  assert.equal(divider.groupedOrder, 0);
  assert.deepEqual(
    sortGroupedEntries(entries).map((entry) => (entry.divider ? 'divider' : entry.task.id)),
    ['divider', 'AL-01', 'LO-01'],
  );
});

test('project tasks follow grouped order while project dividers keep their position', () => {
  const tasks = [
    { id: 'AL-02', groupedOrder: 2 },
    { id: 'DIV-1', isDivider: true },
    { id: 'AL-03' },
    { id: 'AL-01', groupedOrder: 1 },
  ];

  assert.equal(sortProjectTasksByGroupedOrder(tasks), true);
  assert.deepEqual(
    tasks.map((task) => task.id),
    ['AL-01', 'DIV-1', 'AL-02', 'AL-03'],
  );
  assert.equal(sortProjectTasksByGroupedOrder(tasks), false);
});

test('a project reorder fills the grouped slots that project already occupies', () => {
  const alTask = { id: 'AL-01', groupedOrder: 0 };
  const loTask = { id: 'LO-01', groupedOrder: 1 };
  const alSecondTask = { id: 'AL-02', groupedOrder: 2 };
  const divider = { id: 'GDIV-1', groupedOrder: 3 };
  const entries = [
    { task: alTask, projectIndex: 0, index: 0 },
    { task: loTask, projectIndex: 1, index: 0 },
    { task: alSecondTask, projectIndex: 0, index: 1 },
    { divider, index: 0, projectIndex: -1, isGroupedDivider: true },
  ];

  const changed = applyProjectTaskOrderToGrouped(
    entries,
    0,
    [alSecondTask, alTask],
  );

  assert.equal(changed, true);
  assert.deepEqual(
    sortGroupedEntries(entries).map((entry) =>
      entry.divider ? entry.divider.id : entry.task.id,
    ),
    ['AL-02', 'LO-01', 'AL-01', 'GDIV-1'],
  );
  assert.equal(alSecondTask.groupedOrder, 0);
  assert.equal(loTask.groupedOrder, 1);
  assert.equal(alTask.groupedOrder, 2);
  assert.equal(divider.groupedOrder, 3);

  assert.equal(
    applyProjectTaskOrderToGrouped(entries, 0, [alSecondTask, alTask]),
    false,
  );
});

test('a project reorder can pull an unordered task ahead of ordered tasks', () => {
  const loTask = { id: 'LO-01', groupedOrder: 0 };
  const alTask = { id: 'AL-01', groupedOrder: 1 };
  const unorderedTask = { id: 'AL-02' };
  const entries = [
    { task: loTask, projectIndex: 1, index: 0 },
    { task: alTask, projectIndex: 0, index: 0 },
    { task: unorderedTask, projectIndex: 0, index: 1 },
  ];

  assert.equal(
    applyProjectTaskOrderToGrouped(entries, 0, [unorderedTask, alTask]),
    true,
  );
  assert.deepEqual(
    sortGroupedEntries(entries).map((entry) => entry.task.id),
    ['LO-01', 'AL-02', 'AL-01'],
  );

  const projectTasks = [alTask, unorderedTask];
  assert.equal(sortProjectTasksByGroupedOrder(projectTasks), true);
  assert.deepEqual(
    projectTasks.map((task) => task.id),
    ['AL-02', 'AL-01'],
  );
});
