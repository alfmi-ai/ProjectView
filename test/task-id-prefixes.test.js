const assert = require('node:assert/strict');
const { test } = require('node:test');

const {
  ensureUniqueProjectTaskIdPrefixes,
  generateTaskId,
  getDisplayedTaskId,
  getTaskIdPrefix,
  parseTaskId,
} = require('../task-id-prefixes.js');

test('assigns unique prefixes and migrates colliding task IDs', () => {
  const projects = [
    { id: 'alfmir-ai', name: 'Alfmi.ai', tasks: [{ id: 'AL-01' }] },
    {
      id: 'lochner-tech',
      name: 'Lochner.tech',
      tasks: [{ id: 'LO-02' }, { id: 'LO-01' }],
    },
    {
      id: 'lochner-apparel',
      name: 'Lochner Apparel',
      tasks: [{ id: 'LO-01' }, { id: 'LO-02' }],
    },
    { id: 'personal', name: 'Personal', tasks: [{ id: 'PE-15' }] },
    { id: 'later-important', name: 'Later Important', tasks: [] },
    { id: 'later', name: 'Later', tasks: [] },
  ];

  const changed = ensureUniqueProjectTaskIdPrefixes(projects);

  assert.equal(changed, true);
  assert.deepEqual(
    projects.map((project) => project.taskIdPrefix),
    ['AL', 'LO', 'LA', 'PE', 'LI', 'LAT'],
  );
  assert.deepEqual(
    projects[1].tasks.map((task) => task.id),
    ['LO-02', 'LO-01'],
  );
  assert.deepEqual(
    projects[2].tasks.map((task) => task.id),
    ['LA-01', 'LA-02'],
  );
  assert.equal(
    new Set(projects.map((project) => project.taskIdPrefix)).size,
    projects.length,
  );
});

test('is stable after the first migration', () => {
  const projects = [
    { id: 'lochner-tech', name: 'Lochner.tech', tasks: [{ id: 'LO-01' }] },
    { id: 'lochner-apparel', name: 'Lochner Apparel', tasks: [{ id: 'LO-01' }] },
  ];

  ensureUniqueProjectTaskIdPrefixes(projects);
  const snapshot = JSON.stringify(projects);

  assert.equal(ensureUniqueProjectTaskIdPrefixes(projects), false);
  assert.equal(JSON.stringify(projects), snapshot);
});

test('generateTaskId uses the assigned project prefix', () => {
  const projects = [
    { id: 'lochner-tech', name: 'Lochner.tech', tasks: [{ id: 'LO-01' }] },
    {
      id: 'lochner-apparel',
      name: 'Lochner Apparel',
      tasks: [{ id: 'LA-01' }, { id: 'LA-02' }],
    },
  ];
  ensureUniqueProjectTaskIdPrefixes(projects);

  assert.equal(generateTaskId(projects[1], projects), 'LA-03');
});

test('new projects with colliding initials receive another prefix', () => {
  const projects = [
    { id: 'later', name: 'Later', taskIdPrefix: 'LAT', tasks: [] },
  ];
  const project = { id: 'lochner-apparel', name: 'Lochner Apparel', tasks: [] };
  projects.push(project);

  ensureUniqueProjectTaskIdPrefixes(projects);

  assert.equal(project.taskIdPrefix, 'LA');
});

test('explicit prefixes win over collisions from earlier projects', () => {
  const newcomer = { id: 'later', name: 'Later', tasks: [] };
  const existing = {
    id: 'lochner-tech',
    name: 'Lochner Tech',
    taskIdPrefix: 'LA',
    tasks: [],
  };

  ensureUniqueProjectTaskIdPrefixes([newcomer, existing]);

  assert.equal(existing.taskIdPrefix, 'LA');
  assert.notEqual(newcomer.taskIdPrefix, 'LA');
});

test('duplicate task IDs inside one project are made unique', () => {
  const projects = [
    {
      id: 'personal',
      name: 'Personal',
      tasks: [{ id: 'PE-01' }, { id: 'PE-01' }],
    },
  ];

  ensureUniqueProjectTaskIdPrefixes(projects);

  assert.deepEqual(
    projects[0].tasks.map((task) => task.id),
    ['PE-01', 'PE-02'],
  );
});

test('explicit prefixes are preserved when they are not taken', () => {
  const projects = [
    { id: 'alpha', name: 'Alpha', taskIdPrefix: 'ZZ', tasks: [] },
  ];

  ensureUniqueProjectTaskIdPrefixes(projects);

  assert.equal(projects[0].taskIdPrefix, 'ZZ');
});

test('getTaskIdPrefix assigns a missing prefix from the project list', () => {
  const project = { id: 'lochner-apparel', name: 'Lochner Apparel', tasks: [] };
  const projects = [
    { id: 'lochner-tech', name: 'Lochner.tech', tasks: [{ id: 'LO-01' }] },
    project,
  ];

  assert.equal(getTaskIdPrefix(project, projects), 'LA');
});

test('parseTaskId recognizes prefixed numeric task IDs', () => {
  assert.deepEqual(parseTaskId('LA-12'), { prefix: 'LA', number: 12 });
  assert.equal(parseTaskId('not-a-task-id'), null);
});

test('displayed task IDs strip alphanumeric prefixes when hiding is enabled', () => {
  assert.equal(getDisplayedTaskId('AL-01', true), '#01');
  assert.equal(getDisplayedTaskId('LA2-01', true), '#01');
  assert.equal(getDisplayedTaskId('AL-01', false), '#AL-01');
  assert.equal(getDisplayedTaskId('', true), '');
});
