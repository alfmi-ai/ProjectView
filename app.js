const tabsContainer = document.getElementById('tabs');
const sterlingTabsContainer = document.getElementById('sterling-tabs');
const sterlingTabsRow = document.getElementById('sterling-tabs-row');
const taskTableBody = document.getElementById('task-table-body');
const projectTitle = document.getElementById('project-title');
const addTaskButton = document.getElementById('add-task');
const addTaskTopButton = document.getElementById('add-task-top');
const addDividerButton = document.getElementById('add-divider');
const taskSortSelect = document.getElementById('task-sort');
const saveButton = document.getElementById('save-projects');
const statusMessage = document.getElementById('status-message');
const archiveProjectButton = document.getElementById('archive-project');
const renameProjectButton = document.getElementById('rename-project');
const newProjectButton = document.getElementById('new-project');
const projectGitRepoInput = document.getElementById('project-git-repo');
const projectGitRepoField = document.getElementById('project-git-repo-field');
const groupedSelector = document.getElementById('grouped-projects-selector');
const groupedOptions = document.getElementById('grouped-projects-options');
const groupedCount = document.getElementById('grouped-projects-count');
const hideTaskIdPrefixLabel = document.getElementById('hide-task-id-prefix-label');
const newProjectDialog = document.getElementById('new-project-dialog');
const newProjectForm = document.getElementById('new-project-form');
const newProjectNameInput = document.getElementById('new-project-name');
const newProjectCancelButton = document.getElementById('new-project-cancel');
const archivedProjectsSection = document.getElementById('archived-projects');
const archivedProjectsList = document.getElementById('archived-projects-list');
const archivedProjectsEmpty = document.getElementById('archived-projects-empty');
const archivedProjectsCount = document.getElementById('archived-projects-count');
const loggedOutState = document.getElementById('logged-out-state');
const loggedOutLoginButton = document.getElementById('logged-out-login');
const appContainer = document.querySelector('.app');
const isDialogSupported = Boolean(
  newProjectDialog && typeof newProjectDialog.showModal === 'function',
);
const openSettingsButton = document.getElementById('open-settings');
const settingsDialog = document.getElementById('settings-dialog');
const themeSelect = document.getElementById('theme-select');

const taskIdUtils =
  (typeof window !== 'undefined' && window.ProjectViewTaskIds) || {};
const taskOrderUtils =
  (typeof window !== 'undefined' && window.ProjectViewTaskOrder) || {};

const PINNED_PROJECT = Object.freeze({
  id: 'pinned-project',
  name: 'Admin Tasks',
  taskIdPrefix: 'AD',
  tasks: [
    {
      id: 'AD-01',
      title: 'Admin Tasks',
      completed: false,
    },
  ],
});

function cloneTasks(tasks) {
  if (!Array.isArray(tasks)) {
    return [];
  }

  return tasks
    .filter((task) => task && typeof task === 'object')
    .map((task) => ({ ...task }));
}

const TASK_AUDIT_EDIT_FIELDS = [
  'title',
  'bodyContents',
  'url',
  'description',
  'attachments',
];

const TASK_AUDIT_FIELD_LABELS = {
  title: 'Title',
  bodyContents: 'Text',
  url: 'URL',
  description: 'Description',
  attachments: 'Attachments',
};

function getAuditTimestamp() {
  return new Date().toISOString();
}

function createTaskAudit() {
  const timestamp = getAuditTimestamp();
  return {
    createdAt: timestamp,
    updatedAt: timestamp,
    edits: TASK_AUDIT_EDIT_FIELDS.reduce((edits, field) => {
      edits[field] = [];
      return edits;
    }, {}),
  };
}

function ensureTaskAudit(task) {
  if (!task || typeof task !== 'object') {
    return false;
  }

  let changed = false;
  if (!task.audit || typeof task.audit !== 'object' || Array.isArray(task.audit)) {
    task.audit = createTaskAudit();
    changed = true;
  }

  const audit = task.audit;
  if (typeof audit.createdAt !== 'string' || !audit.createdAt) {
    audit.createdAt =
      typeof task.createdAt === 'string' && task.createdAt
        ? task.createdAt
        : getAuditTimestamp();
    changed = true;
  }

  if (
    !audit.edits ||
    typeof audit.edits !== 'object' ||
    Array.isArray(audit.edits)
  ) {
    audit.edits = {};
    changed = true;
  }

  TASK_AUDIT_EDIT_FIELDS.forEach((field) => {
    if (!Array.isArray(audit.edits[field])) {
      audit.edits[field] = [];
      changed = true;
    }
  });

  return changed;
}

function recordTaskAudit(task, field, previousValue, nextValue) {
  if (
    !task ||
    !TASK_AUDIT_EDIT_FIELDS.includes(field) ||
    previousValue === nextValue
  ) {
    return false;
  }

  ensureTaskAudit(task);

  const timestamp = getAuditTimestamp();
  const entry = { at: timestamp };

  if (field === 'title' || field === 'url') {
    entry.from = typeof previousValue === 'string' ? previousValue : '';
    entry.to = typeof nextValue === 'string' ? nextValue : '';
  } else if (field === 'attachments') {
    entry.from = Array.isArray(previousValue) ? previousValue.length : 0;
    entry.to = Array.isArray(nextValue) ? nextValue.length : 0;
  }

  task.audit.edits[field].push(entry);
  task.audit.updatedAt = timestamp;
  return true;
}

function formatAuditTimestamp(value) {
  if (!value) {
    return 'Unknown';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString();
}

function summarizeAuditValue(value) {
  if (typeof value !== 'string') {
    return '';
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return '(empty)';
  }

  return trimmed.length > 120 ? `${trimmed.slice(0, 117)}...` : trimmed;
}

function isSterlingGitProject(project) {
  if (!project || typeof project !== 'object') {
    return false;
  }

  if (
    project.isSterlingGitProject ||
    project.isSterlingGit ||
    project.sterlingGitProject ||
    (typeof project.source === 'string' && project.source.toLowerCase().includes('sterling-git'))
  ) {
    return true;
  }

  const typeCandidates = [project.type, project.category, project.projectType];
  if (
    typeCandidates.some(
      (value) => typeof value === 'string' && value.toLowerCase().includes('sterling'),
    )
  ) {
    return true;
  }

  const tagSets = [project.tags, project.labels];
  if (
    tagSets.some(
      (tags) =>
        Array.isArray(tags) &&
        tags.some((tag) => typeof tag === 'string' && tag.toLowerCase().includes('sterling')),
    )
  ) {
    return true;
  }

  const metadata = project.metadata && typeof project.metadata === 'object' ? project.metadata : null;
  if (metadata) {
    if (
      metadata.isSterlingGitProject ||
      metadata.isSterlingGit ||
      metadata.sterlingGitProject
    ) {
      return true;
    }

    const metadataTypeCandidates = [metadata.type, metadata.category, metadata.source];
    if (
      metadataTypeCandidates.some(
        (value) => typeof value === 'string' && value.toLowerCase().includes('sterling'),
      )
    ) {
      return true;
    }

    if (
      Array.isArray(metadata.tags) &&
      metadata.tags.some(
        (tag) => typeof tag === 'string' && tag.toLowerCase().includes('sterling'),
      )
    ) {
      return true;
    }
  }

  const gitIndicators = [
    project.gitRepoLocalPath,
    project.gitRepoNameCLI,
    project.gitRepoName,
    project.repoLocalPath,
  ];

  return gitIndicators.some((value) => typeof value === 'string' && value.trim() !== '');
}

function isProjectIncludedInGrouped(project) {
  return Boolean(project) && project.includeInGrouped !== false;
}

function getVisibleProjectIndices() {
  if (!Array.isArray(projects)) {
    return [];
  }

  return projects.reduce((indices, project, index) => {
    if (project && (!project.archived || project.isPinned)) {
      indices.push(index);
    }
    return indices;
  }, []);
}

function resolveVisibleIndex(preferredIndex, visibleIndices) {
  if (!Array.isArray(visibleIndices) || visibleIndices.length === 0) {
    return -1;
  }

  if (visibleIndices.includes(preferredIndex)) {
    return preferredIndex;
  }

  const sorted = [...visibleIndices].sort((a, b) => a - b);
  for (const index of sorted) {
    if (index > preferredIndex) {
      return index;
    }
  }

  return sorted[sorted.length - 1];
}

const ALL_PROJECT_ID = '__all__';
const GROUPED_VIEW_PATH = 'grouped';

let projects = [];
// Dividers shown only in the Grouped view. Stored separately from projects so
// project dividers never leak into the grouped list and vice versa.
let groupedDividers = [];
let activeProjectIndex = 0;
let isAllViewActive = false;
let dragSourceIndex = null;
let dragSourceProjectIndex = null;
let dragSourceDividerId = null;
let currentDropTargetRow = null;
let projectDragSourceIndex = null;
let currentProjectDropTarget = null;
let currentProjectDropPosition = null;

const ACTIVE_PROJECT_COOKIE = 'projectview_active_project';
const TASK_SORT_STORAGE_KEY = 'projectview_task_sort';
let taskSortMode = 'recent';

function isDividerTask(task) {
  return Boolean(task && typeof task === 'object' && task.isDivider);
}

function isGroupedDividerEntry(entry) {
  return Boolean(entry && entry.divider);
}

function getEntryItem(entry) {
  if (!entry || typeof entry !== 'object') {
    return null;
  }
  return entry.divider || entry.task || null;
}

function getEntryTimestamp(entry) {
  const item = getEntryItem(entry);
  if (!item) {
    return 0;
  }
  const auditTimestamp =
    item.audit && typeof item.audit.createdAt === 'string' ? item.audit.createdAt : null;
  const timestamp = auditTimestamp || item.createdAt;
  if (!timestamp) {
    return 0;
  }
  const time = new Date(timestamp).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function getEntryId(entry) {
  const item = getEntryItem(entry);
  return item && typeof item.id === 'string' ? item.id : '';
}

function createId(prefix) {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${random}`;
}

function createProjectDivider() {
  return {
    id: createId('DIV'),
    isDivider: true,
    title: 'Divider',
    completed: false,
    createdAt: getAuditTimestamp(),
  };
}

function createGroupedDivider() {
  return {
    id: createId('GDIV'),
    createdAt: getAuditTimestamp(),
  };
}

function loadTaskSortPreference() {
  try {
    const stored = window.localStorage.getItem(TASK_SORT_STORAGE_KEY);
    if (stored === 'manual' || stored === 'recent' || stored === 'id') {
      taskSortMode = stored;
    }
  } catch (error) {
    console.warn('[ProjectView] Unable to read sort preference:', error);
  }
  if (taskSortSelect) {
    taskSortSelect.value = taskSortMode;
  }
}

function sortTaskEntries(entries, options = {}) {
  const sorted = entries.slice();
  if (taskSortMode === 'manual') {
    if (
      options.grouped &&
      typeof taskOrderUtils.sortGroupedEntries === 'function'
    ) {
      return taskOrderUtils.sortGroupedEntries(sorted);
    }
    return sorted;
  }

  if (taskSortMode === 'id') {
    sorted.sort((a, b) => {
      const comparison = getEntryId(a).localeCompare(getEntryId(b), undefined, {
        numeric: true,
        sensitivity: 'base',
      });
      return comparison !== 0 ? comparison : (a.index || 0) - (b.index || 0);
    });
    return sorted;
  }

  sorted.sort((a, b) => {
    const difference = getEntryTimestamp(b) - getEntryTimestamp(a);
    return difference !== 0 ? difference : (a.index || 0) - (b.index || 0);
  });
  return sorted;
}

/**
 * Apply the grouped order to a single project's task list. Projects that are
 * active in the grouped view keep their grouped relative order in the project
 * tab as well.
 */
function syncProjectTaskOrderToGrouped(project) {
  if (
    !project ||
    !Array.isArray(project.tasks) ||
    typeof taskOrderUtils.sortProjectTasksByGroupedOrder !== 'function'
  ) {
    return false;
  }
  return taskOrderUtils.sortProjectTasksByGroupedOrder(project.tasks);
}

function syncVisibleGroupedProjectOrders() {
  let changed = false;
  getVisibleProjectIndices().forEach((projectIndex) => {
    const project = projects[projectIndex];
    if (!project || !isProjectIncludedInGrouped(project)) {
      return;
    }
    if (syncProjectTaskOrderToGrouped(project)) {
      changed = true;
    }
  });
  return changed;
}

/**
 * Push a manual reorder from a project tab into the grouped order. The project
 * keeps the slots it already occupies in the grouped list, so other projects
 * and grouped dividers stay where they are.
 */
function syncGroupedOrderFromProject(projectIndex) {
  if (
    typeof taskOrderUtils.applyProjectTaskOrderToGrouped !== 'function' ||
    typeof taskOrderUtils.sortGroupedEntries !== 'function'
  ) {
    return false;
  }
  const project = projects[projectIndex];
  if (
    !project ||
    !isProjectIncludedInGrouped(project) ||
    !Array.isArray(project.tasks)
  ) {
    return false;
  }

  const orderedTasks = project.tasks.filter(
    (task) => task && typeof task === 'object' && !isDividerTask(task),
  );
  const groupedEntries = taskOrderUtils.sortGroupedEntries(
    collectGroupedEntries(),
  );
  const changed = taskOrderUtils.applyProjectTaskOrderToGrouped(
    groupedEntries,
    projectIndex,
    orderedTasks,
  );
  if (changed) {
    syncVisibleGroupedProjectOrders();
  }
  return changed;
}

if (taskSortSelect) {
  taskSortSelect.addEventListener('change', () => {
    taskSortMode = ['manual', 'recent', 'id'].includes(taskSortSelect.value)
      ? taskSortSelect.value
      : 'recent';
    try {
      window.localStorage.setItem(TASK_SORT_STORAGE_KEY, taskSortMode);
    } catch (error) {
      console.warn('[ProjectView] Unable to save sort preference:', error);
    }
    renderTasks();
  });
}
const LOGGED_OUT_PLAN = 'Logged-out Session';

function getCookieValue(name) {
  if (typeof document === 'undefined' || !name) {
    return null;
  }

  const cookies = document.cookie ? document.cookie.split(';') : [];
  for (const rawCookie of cookies) {
    const cookie = rawCookie.trim();
    if (!cookie) {
      continue;
    }

    const separatorIndex = cookie.indexOf('=');
    if (separatorIndex === -1) {
      continue;
    }

    const cookieName = cookie.slice(0, separatorIndex);
    if (cookieName === name) {
      return decodeURIComponent(cookie.slice(separatorIndex + 1));
    }
  }

  return null;
}

function isLoggedOutPlan(plan) {
  return (plan || '').toString().trim() === LOGGED_OUT_PLAN;
}

function setLoggedOutState(isLoggedOut) {
  if (loggedOutState) {
    loggedOutState.hidden = !isLoggedOut;
  }
  if (appContainer) {
    appContainer.hidden = isLoggedOut;
  }
}

function getSessionIdCookie() {
  return getCookieValue('sessionId');
}

async function isLoggedOutSession() {
  try {
    const configResponse = await fetch(
      `/api/config?_=${Date.now()}`,
      {
        cache: 'no-store',
      },
    );
    const config = configResponse.ok
      ? await configResponse.json().catch(() => null)
      : null;
    if (config && config.allowLoggedOut === true) {
      return false;
    }

    const sessionId = getSessionIdCookie();
    const url = '/api/account' + (sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '');
    const response = await fetch(url);
    if (response.status === 401) {
      return true;
    }
    const payload = await response.json().catch(() => null);
    return Boolean(payload && isLoggedOutPlan(payload.plan));
  } catch (error) {
    console.warn('[ProjectView] Unable to check account status:', error);
    return false;
  }
}

function getProjectIdFromPath() {
  if (typeof window === 'undefined' || typeof window.location === 'undefined') return null;
  try {
    const m = window.location.pathname.match(/^\/([^\/\?#]+)/i);
    if (m && m[1]) return decodeURIComponent(m[1]);
  } catch (e) {}
  return null;
}

function isGroupedViewPath(projectId) {
  return (
    typeof projectId === 'string' &&
    projectId.toLowerCase() === GROUPED_VIEW_PATH
  );
}

function updateUrlForActiveProject(replace = true) {
  if (typeof window === 'undefined' || !window.history) return;
  const base = '';
  let newPath = base + '/';
  if (isAllViewActive) {
    newPath = base + '/' + GROUPED_VIEW_PATH;
  } else if (Array.isArray(projects)) {
    const project = projects[activeProjectIndex];
    if (project && project.id) newPath = base + '/' + encodeURIComponent(project.id);
  } else {
    return;
  }
  try {
    if (replace) window.history.replaceState({}, '', newPath);
    else window.history.pushState({}, '', newPath);
  } catch (err) {
    // ignore
  }
}
function setActiveProjectCookie(projectId) {
  if (typeof document === 'undefined') {
    return;
  }

  if (projectId) {
    const expires = new Date();
    expires.setFullYear(expires.getFullYear() + 1);
    document.cookie = `${ACTIVE_PROJECT_COOKIE}=${encodeURIComponent(
      projectId,
    )}; expires=${expires.toUTCString()}; path=/`;
  } else {
    document.cookie = `${ACTIVE_PROJECT_COOKIE}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  }
}

function getStoredActiveProjectId() {
  return getCookieValue(ACTIVE_PROJECT_COOKIE);
}

function setActiveProjectIndex(index, updateUrl = true) {
  isAllViewActive = false;

  if (!Array.isArray(projects) || projects.length === 0) {
    activeProjectIndex = 0;
    setActiveProjectCookie('');
    if (updateUrl) {
      updateUrlForActiveProject();
    }
    return;
  }

  const visibleIndices = getVisibleProjectIndices();
  if (visibleIndices.length === 0) {
    activeProjectIndex = 0;
    setActiveProjectCookie('');
    if (updateUrl) {
      updateUrlForActiveProject();
    }
    return;
  }

  let preferredIndex = Number(index);
  if (!Number.isInteger(preferredIndex)) {
    preferredIndex = visibleIndices[0];
  }

  const resolvedIndex = resolveVisibleIndex(preferredIndex, visibleIndices);
  activeProjectIndex = resolvedIndex === -1 ? visibleIndices[0] : resolvedIndex;

  const activeProject = projects[activeProjectIndex];
  if (activeProject && activeProject.id) {
    setActiveProjectCookie(activeProject.id);
  } else {
    setActiveProjectCookie('');
  }
  if (updateUrl) {
    updateUrlForActiveProject();
  }
}

function setDropTargetRow(row) {
  if (currentDropTargetRow === row) {
    return;
  }

  if (currentDropTargetRow) {
    currentDropTargetRow.classList.remove('task-table__row--drop-target');
  }

  currentDropTargetRow = row || null;

  if (currentDropTargetRow) {
    currentDropTargetRow.classList.add('task-table__row--drop-target');
  }
}

function clearDropTargetRow() {
  setDropTargetRow(null);
}

function getRowDragTarget(row) {
  if (!row) {
    return null;
  }
  if (row.dataset.dividerId) {
    return { kind: 'grouped-divider', id: row.dataset.dividerId };
  }
  if (typeof row.dataset.index === 'undefined') {
    return null;
  }
  const index = Number(row.dataset.index);
  const projectIndex = Number(row.dataset.projectIndex);
  if (Number.isNaN(index) || Number.isNaN(projectIndex)) {
    return null;
  }
  return { kind: 'task', index, projectIndex };
}

function hasActiveDragSource() {
  return dragSourceDividerId !== null || dragSourceIndex !== null;
}

function isSameDragTarget(target) {
  if (!target) {
    return false;
  }
  if (dragSourceDividerId) {
    return target.kind === 'grouped-divider' && target.id === dragSourceDividerId;
  }
  return (
    target.kind === 'task' &&
    target.projectIndex === dragSourceProjectIndex &&
    target.index === dragSourceIndex
  );
}

function resetTaskDragState() {
  if (taskTableBody) {
    taskTableBody
      .querySelectorAll('.task-table__row--dragging')
      .forEach((row) => row.classList.remove('task-table__row--dragging'));
  }
  dragSourceIndex = null;
  dragSourceProjectIndex = null;
  dragSourceDividerId = null;
  clearDropTargetRow();
}

function handleTaskTableDragStart(event) {
  if (taskSortMode !== 'manual') {
    return;
  }

  const handle = event.target.closest('.task-table__drag-handle');
  if (!handle) {
    return;
  }

  const row = handle.closest('tr');
  const target = getRowDragTarget(row);
  if (!target) {
    return;
  }

  if (target.kind === 'grouped-divider') {
    dragSourceDividerId = target.id;
    dragSourceIndex = null;
    dragSourceProjectIndex = null;
  } else {
    dragSourceIndex = target.index;
    dragSourceProjectIndex = target.projectIndex;
    dragSourceDividerId = null;
  }
  row.classList.add('task-table__row--dragging');

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(
      'text/plain',
      target.kind === 'grouped-divider' ? target.id : String(target.index),
    );
    try {
      event.dataTransfer.setDragImage(row, 20, 20);
    } catch (error) {
      // Ignore if setDragImage is not supported
    }
  }
}

function handleTaskTableDragEnd(event) {
  const handle = event.target.closest('.task-table__drag-handle');
  if (!handle) {
    return;
  }

  const row = handle.closest('tr');
  if (row) {
    row.classList.remove('task-table__row--dragging');
  }

  dragSourceIndex = null;
  dragSourceProjectIndex = null;
  dragSourceDividerId = null;
  clearDropTargetRow();
}

function handleTaskTableDragOver(event) {
  if (!hasActiveDragSource() || taskSortMode !== 'manual') {
    return;
  }

  const row = event.target.closest('tr');
  const target = getRowDragTarget(row);
  if (!target || isSameDragTarget(target)) {
    return;
  }

  if (!isAllViewActive) {
    if (dragSourceDividerId) {
      return;
    }
    if (target.kind !== 'task' || target.projectIndex !== dragSourceProjectIndex) {
      return;
    }
  }

  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'move';
  }

  setDropTargetRow(row);
}

function handleTaskTableDragLeave(event) {
  if (!hasActiveDragSource()) {
    return;
  }

  const row = event.target.closest('tr');
  if (!row) {
    return;
  }

  const related = event.relatedTarget;
  if (related && row.contains(related)) {
    return;
  }

  if (row === currentDropTargetRow) {
    row.classList.remove('task-table__row--drop-target');
    currentDropTargetRow = null;
  }
}

function reorderGroupedEntries(source, target) {
  if (
    !taskOrderUtils ||
    typeof taskOrderUtils.moveEntry !== 'function' ||
    typeof taskOrderUtils.assignGroupedOrder !== 'function'
  ) {
    return false;
  }

  const orderedEntries = sortTaskEntries(collectGroupedEntries(), {
    grouped: true,
  });
  const matchesTarget = (entry, ref) =>
    ref.kind === 'grouped-divider'
      ? isGroupedDividerEntry(entry) && entry.divider.id === ref.id
      : !isGroupedDividerEntry(entry) &&
        entry.projectIndex === ref.projectIndex &&
        entry.index === ref.index;
  const sourcePosition = orderedEntries.findIndex((entry) =>
    matchesTarget(entry, source),
  );
  const targetPosition = orderedEntries.findIndex((entry) =>
    matchesTarget(entry, target),
  );
  if (
    sourcePosition === -1 ||
    targetPosition === -1 ||
    sourcePosition === targetPosition
  ) {
    return false;
  }

  const reorderedEntries = taskOrderUtils.moveEntry(
    orderedEntries,
    sourcePosition,
    targetPosition,
  );
  taskOrderUtils.assignGroupedOrder(reorderedEntries);

  // The grouped order is the source of truth for every selected project, so
  // apply it back to each project's task list. Tasks never leave their project.
  syncVisibleGroupedProjectOrders();

  return true;
}

function handleTaskTableDrop(event) {
  if (!hasActiveDragSource() || taskSortMode !== 'manual') {
    return;
  }

  const row = event.target.closest('tr');
  const target = getRowDragTarget(row);
  if (!target) {
    resetTaskDragState();
    return;
  }

  event.preventDefault();

  const isSameTarget = isSameDragTarget(target);
  if (isSameTarget) {
    resetTaskDragState();
    return;
  }

  if (isAllViewActive) {
    const source = dragSourceDividerId
      ? { kind: 'grouped-divider', id: dragSourceDividerId }
      : {
          kind: 'task',
          index: dragSourceIndex,
          projectIndex: dragSourceProjectIndex,
        };
    const reordered = reorderGroupedEntries(source, target);
    resetTaskDragState();
    if (reordered) {
      renderTasks();
      scheduleSave();
      scheduleGroupedSave();
    }
    return;
  }

  if (dragSourceDividerId || target.kind !== 'task') {
    resetTaskDragState();
    return;
  }

  const targetIndex = target.index;
  const targetProjectIndex = target.projectIndex;
  const sourceIndex = dragSourceIndex;
  const sourceProjectIndex = dragSourceProjectIndex;
  if (targetProjectIndex !== sourceProjectIndex) {
    resetTaskDragState();
    return;
  }

  const project = projects[sourceProjectIndex];
  if (!project || !Array.isArray(project.tasks)) {
    resetTaskDragState();
    return;
  }

  const tasks = project.tasks;
  const [movedTask] = tasks.splice(sourceIndex, 1);
  let insertionIndex = targetIndex;
  if (sourceIndex < targetIndex) {
    insertionIndex -= 1;
  }
  tasks.splice(insertionIndex, 0, movedTask);

  const groupedOrderChanged = syncGroupedOrderFromProject(sourceProjectIndex);

  resetTaskDragState();
  renderTasks();
  scheduleSave();
  if (groupedOrderChanged) {
    scheduleGroupedSave();
  }
}


if (taskTableBody) {
  taskTableBody.addEventListener('dragstart', handleTaskTableDragStart);
  taskTableBody.addEventListener('dragend', handleTaskTableDragEnd);
  taskTableBody.addEventListener('dragover', handleTaskTableDragOver);
  taskTableBody.addEventListener('dragleave', handleTaskTableDragLeave);
  taskTableBody.addEventListener('drop', handleTaskTableDrop);
}

function clearProjectDropTarget() {
  if (!currentProjectDropTarget) {
    return;
  }

  currentProjectDropTarget.classList.remove(
    'tabs__item--drop-before',
    'tabs__item--drop-after',
  );
  currentProjectDropTarget = null;
  currentProjectDropPosition = null;
}

function getProjectTabItem(target) {
  if (!tabsContainer || !target || typeof target.closest !== 'function') {
    return null;
  }

  const item = target.closest('.tabs__item');
  if (!item || !tabsContainer.contains(item)) {
    return null;
  }

  if (typeof item.dataset.projectIndex === 'undefined') {
    return null;
  }

  return item;
}

function handleProjectTabDragStart(event) {
  const item = getProjectTabItem(event.target);
  if (!item) {
    return;
  }

  const index = Number(item.dataset.projectIndex);
  if (!Number.isInteger(index) || index < 0 || !Array.isArray(projects)) {
    return;
  }

  const project = projects[index];
  if (!project || project.isPinned || project.archived) {
    return;
  }

  projectDragSourceIndex = index;
  item.classList.add('tabs__item--dragging');

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
    try {
      event.dataTransfer.setDragImage(item, 16, 16);
    } catch (error) {
      // Ignore if setDragImage is not supported
    }
  }
}

function handleProjectTabDragEnd() {
  clearProjectDropTarget();
  projectDragSourceIndex = null;
  if (tabsContainer) {
    tabsContainer
      .querySelectorAll('.tabs__item--dragging')
      .forEach((item) => item.classList.remove('tabs__item--dragging'));
  }
}

function handleProjectTabDragOver(event) {
  if (projectDragSourceIndex === null) {
    return;
  }

  const item = getProjectTabItem(event.target);
  if (!item) {
    return;
  }

  const targetIndex = Number(item.dataset.projectIndex);
  if (
    !Number.isInteger(targetIndex) ||
    targetIndex === projectDragSourceIndex
  ) {
    clearProjectDropTarget();
    return;
  }

  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'move';
  }

  const rect = item.getBoundingClientRect();
  const placeAfter = event.clientX > rect.left + rect.width / 2;
  const position = placeAfter ? 'after' : 'before';

  if (currentProjectDropTarget === item && currentProjectDropPosition === position) {
    return;
  }

  clearProjectDropTarget();
  currentProjectDropTarget = item;
  currentProjectDropPosition = position;
  item.classList.add(
    placeAfter ? 'tabs__item--drop-after' : 'tabs__item--drop-before',
  );
}

function handleProjectTabDragLeave(event) {
  const item =
    event.target && typeof event.target.closest === 'function'
      ? event.target.closest('.tabs__item')
      : null;

  if (!item || item !== currentProjectDropTarget) {
    return;
  }

  const related = event.relatedTarget;
  if (related && item.contains(related)) {
    return;
  }

  clearProjectDropTarget();
}

function moveProject(sourceIndex, targetIndex, placeAfter) {
  if (!Array.isArray(projects)) {
    return false;
  }

  const sourceProject = projects[sourceIndex];
  const targetProject = projects[targetIndex];
  if (
    !sourceProject ||
    !targetProject ||
    sourceProject === targetProject ||
    sourceProject.isPinned ||
    targetProject.isPinned ||
    sourceProject.archived ||
    targetProject.archived
  ) {
    return false;
  }

  const activeProject = projects[activeProjectIndex] || null;
  const sourcePosition = projects.indexOf(sourceProject);
  if (sourcePosition === -1) {
    return false;
  }

  projects.splice(sourcePosition, 1);

  let insertionPosition = projects.indexOf(targetProject);
  if (insertionPosition === -1) {
    projects.splice(sourcePosition, 0, sourceProject);
    return false;
  }

  if (placeAfter) {
    insertionPosition += 1;
  }

  projects.splice(insertionPosition, 0, sourceProject);

  if (activeProject) {
    const newActiveIndex = projects.indexOf(activeProject);
    if (newActiveIndex !== -1) {
      activeProjectIndex = newActiveIndex;
    }
  }

  renderTabs();
  renderTasks();
  renderArchivedProjectsList();
  scheduleSave();
  showStatus(`Moved ${sourceProject.name || 'project'}.`, 'success');
  return true;
}

function handleProjectTabDrop(event) {
  if (projectDragSourceIndex === null) {
    return;
  }

  const item = getProjectTabItem(event.target);
  if (!item) {
    handleProjectTabDragEnd();
    return;
  }

  const targetIndex = Number(item.dataset.projectIndex);
  if (
    !Number.isInteger(targetIndex) ||
    targetIndex === projectDragSourceIndex
  ) {
    handleProjectTabDragEnd();
    return;
  }

  event.preventDefault();

  const rect = item.getBoundingClientRect();
  const placeAfter =
    currentProjectDropTarget === item && currentProjectDropPosition
      ? currentProjectDropPosition === 'after'
      : event.clientX > rect.left + rect.width / 2;

  const sourceIndex = projectDragSourceIndex;
  handleProjectTabDragEnd();
  moveProject(sourceIndex, targetIndex, placeAfter);
}

if (tabsContainer) {
  tabsContainer.addEventListener('dragstart', handleProjectTabDragStart);
  tabsContainer.addEventListener('dragend', handleProjectTabDragEnd);
  tabsContainer.addEventListener('dragover', handleProjectTabDragOver);
  tabsContainer.addEventListener('dragleave', handleProjectTabDragLeave);
  tabsContainer.addEventListener('drop', handleProjectTabDrop);
}

function ensurePinnedProject(projectList) {
  const validProjects = Array.isArray(projectList)
    ? projectList.filter((project) => project && typeof project === 'object')
    : [];

  const existingPinned =
    validProjects.find((project) => project.id === PINNED_PROJECT.id) ||
    validProjects.find((project) => project.isPinned);

  const pinnedSource = existingPinned || PINNED_PROJECT;
  const pinnedTasks = Array.isArray(pinnedSource.tasks)
    ? cloneTasks(pinnedSource.tasks)
    : cloneTasks(PINNED_PROJECT.tasks);

  const pinnedProject = {
    ...pinnedSource,
    id: PINNED_PROJECT.id,
    name: (pinnedSource && pinnedSource.name) ? pinnedSource.name : PINNED_PROJECT.name,
    taskIdPrefix: pinnedSource.taskIdPrefix || PINNED_PROJECT.taskIdPrefix,
    isPinned: true,
    archived: false,
    tasks: pinnedTasks,
  };

  const remainingProjects = validProjects
    .filter(
      (project) => project !== existingPinned && project.id !== PINNED_PROJECT.id,
    )
    .map((project) => ({
      ...project,
      isPinned: false,
      archived: Boolean(project.archived),
      tasks: cloneTasks(project.tasks),
    }));

  return [pinnedProject, ...remainingProjects];
}

function ensureTaskIdPrefixes() {
  if (
    !taskIdUtils ||
    typeof taskIdUtils.ensureUniqueProjectTaskIdPrefixes !== 'function'
  ) {
    return false;
  }
  return taskIdUtils.ensureUniqueProjectTaskIdPrefixes(projects);
}

function isProjectNameTaken(name) {
  const normalized = name.trim().toLowerCase();
  if (!normalized) {
    return false;
  }

  return projects.some(
    (project) =>
      project &&
      typeof project.name === 'string' &&
      project.name.trim().toLowerCase() === normalized,
  );
}

function generateProjectIdFromName(name) {
  const normalized = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const baseId = normalized || 'project';
  const existingIds = new Set(
    Array.isArray(projects) ? projects.map((project) => project.id) : [],
  );

  // Keep the Grouped view slug available for its own URL.
  let candidate = baseId === GROUPED_VIEW_PATH ? `${baseId}-project` : baseId;
  let suffix = 2;

  while (existingIds.has(candidate)) {
    candidate = `${baseId}-${suffix}`;
    suffix += 1;
  }

  return candidate;
}

function createProject(name) {
  if (!name || !name.trim()) {
    showStatus('Project name cannot be empty.', 'error');
    return false;
  }

  const trimmedName = name.trim();

  if (isProjectNameTaken(trimmedName)) {
    showStatus(`A project named ${trimmedName} already exists.`, 'error');
    return false;
  }

  projects = ensurePinnedProject(projects);

  const projectId = generateProjectIdFromName(trimmedName);
  const newProject = {
    id: projectId,
    name: trimmedName,
    tasks: [],
    archived: false,
  };

  projects.push(newProject);
  ensureTaskIdPrefixes();
  setActiveProjectIndex(projects.length - 1);
  renderTabs();
  renderTasks();
  renderArchivedProjectsList();
  showStatus(`Created project ${trimmedName}.`, 'success');
  scheduleSave();
  return true;
}

function closeNewProjectDialog() {
  if (!newProjectDialog) {
    return;
  }

  if (isDialogSupported && newProjectDialog.open) {
    newProjectDialog.close();
  }

  if (newProjectForm) {
    newProjectForm.reset();
  }

  if (newProjectNameInput) {
    newProjectNameInput.setCustomValidity('');
  }
}

function openNewProjectDialog() {
  if (!newProjectButton) {
    return;
  }

  if (!isDialogSupported || !newProjectDialog) {
    const fallbackName = window.prompt('Enter a name for the new project');
    if (fallbackName !== null) {
      createProject(fallbackName);
    }
    return;
  }

  if (newProjectDialog.open) {
    return;
  }

  if (newProjectForm) {
    newProjectForm.reset();
  }

  if (newProjectNameInput) {
    newProjectNameInput.setCustomValidity('');
  }

  newProjectDialog.showModal();

  window.requestAnimationFrame(() => {
    if (newProjectNameInput) {
      newProjectNameInput.focus();
    }
  });
}

async function loadProjects() {
  try {
    const response = await fetch('/api/projects');
    if (!response.ok) {
      throw new Error('Failed to fetch projects');
    }
    const projectData = await response.json();
    projects = ensurePinnedProject(projectData);
    try {
      const dividersResponse = await fetch('/api/grouped-dividers');
      const dividersData = dividersResponse.ok ? await dividersResponse.json() : [];
      groupedDividers = Array.isArray(dividersData)
        ? dividersData.filter(
            (divider) =>
              divider && typeof divider === 'object' && typeof divider.id === 'string',
          )
        : [];
    } catch (dividerError) {
      console.warn('[ProjectView] Unable to load grouped dividers:', dividerError);
      groupedDividers = [];
    }
    const groupedOrdersChanged = syncVisibleGroupedProjectOrders();
    if (ensureTaskIdPrefixes() || groupedOrdersChanged) {
      scheduleSave();
    }
    const pathProjectId = getProjectIdFromPath();
    const storedProjectId = getStoredActiveProjectId();
    const groupedFromPath = isGroupedViewPath(pathProjectId);
    const desiredId = groupedFromPath
      ? storedProjectId
      : pathProjectId || storedProjectId;
    const desiredIndex = desiredId
      ? projects.findIndex((project) => project && project.id === desiredId)
      : -1;
    setActiveProjectIndex(desiredIndex !== -1 ? desiredIndex : 0, !groupedFromPath);
    if (groupedFromPath) {
      isAllViewActive = true;
      updateUrlForActiveProject();
    }
    renderTabs();
    renderTasks();
    renderArchivedProjectsList();
  } catch (error) {
    console.error(error);
    projects = ensurePinnedProject([]);
    groupedDividers = [];
    setActiveProjectIndex(0);
    renderTabs();
    renderTasks();
    renderArchivedProjectsList();
    showStatus('Unable to load projects. Please refresh the page.', 'error');
  }
}

function createTabItem(project, index, enableProjectDrag = false) {
  const tabItem = document.createElement('div');
  tabItem.className = 'tabs__item';

  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = project.name;
  button.setAttribute('role', 'tab');
  if (project.isAllView) {
    button.classList.add('tabs__button--all');
    button.setAttribute('aria-selected', isAllViewActive ? 'true' : 'false');
    button.setAttribute('aria-label', 'Grouped view of selected projects');
    button.addEventListener('click', () => {
      isAllViewActive = true;
      updateUrlForActiveProject();
      renderTabs();
      renderTasks();
      renderArchivedProjectsList();
      showStatus('', '');
    });
    tabItem.appendChild(button);
    return tabItem;
  }

  button.setAttribute(
    'aria-selected',
    !isAllViewActive && index === activeProjectIndex ? 'true' : 'false',
  );
  if (project.isPinned) {
    button.classList.add('tabs__button--pinned');
    button.setAttribute('aria-label', `${project.name} project (pinned)`);
  }
  button.addEventListener('click', () => {
    setActiveProjectIndex(index);
    renderTabs();
    renderTasks();
    renderArchivedProjectsList();
    showStatus('', '');
  });

  if (enableProjectDrag && !project.isPinned && !project.archived) {
    tabItem.draggable = true;
    tabItem.dataset.projectIndex = String(index);
    tabItem.classList.add('tabs__item--draggable');
    button.title = 'Drag to reorder';
  }

  tabItem.appendChild(button);

  return tabItem;
}

function renderTabGroup(container, entries, emptyMessage, enableProjectDrag = false) {
  if (!container) {
    return false;
  }

  container.innerHTML = '';

  if (!Array.isArray(entries) || entries.length === 0) {
    if (emptyMessage) {
      const placeholder = document.createElement('p');
      placeholder.className = 'tabs__empty';
      placeholder.textContent = emptyMessage;
      container.appendChild(placeholder);
    }
    return false;
  }

  entries.forEach(({ project, index }) => {
    container.appendChild(createTabItem(project, index, enableProjectDrag));
  });

  return true;
}

function renderTabs() {
  const visibleProjects = Array.isArray(projects)
    ? projects
        .map((project, index) => ({ project, index }))
        .filter(
          ({ project }) => project && (!project.archived || project.isPinned),
        )
    : [];

  const sterlingProjects = [];
  const regularProjects = [];

  visibleProjects.forEach((entry) => {
    if (isSterlingGitProject(entry.project) && !entry.project.isPinned) {
      sterlingProjects.push(entry);
    } else {
      regularProjects.push(entry);
    }
  });

  // Temporarily hide the Sterling Git Projects section
  // Render the sterling projects into the container but keep the entire
  // Sterling/Git Projects row hidden for now.
  renderTabGroup(
    sterlingTabsContainer,
    sterlingProjects,
    'No Sterling Git projects yet.',
  );
  if (sterlingTabsRow) {
    sterlingTabsRow.hidden = true;
  }

  regularProjects.unshift({
    project: { id: ALL_PROJECT_ID, name: 'Grouped', isAllView: true },
    index: -1,
  });

  renderTabGroup(
    tabsContainer,
    regularProjects,
    'No active projects available.',
    true,
  );
}

function updateProjectTitle(project) {
  if (!projectTitle) {
    return;
  }

  projectTitle.textContent = '';

  const projectName = project && project.name ? project.name : 'Untitled Project';
  const trimmedName = projectName.trim();
  const titleText = /tasks?$/i.test(trimmedName)
    ? trimmedName
    : `${trimmedName} Tasks`;

  if (project && project.isPinned) {
    const icon = document.createElement('span');
    icon.className = 'project-title__icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '📌';
    projectTitle.appendChild(icon);

    const accessibleLabel = document.createElement('span');
    accessibleLabel.className = 'sr-only';
    accessibleLabel.textContent = 'Pinned project: ';
    projectTitle.appendChild(accessibleLabel);
  }

  projectTitle.appendChild(document.createTextNode(titleText));
}

function setAddTaskAvailability(isEnabled, tooltip = '') {
  const buttons = [
    addTaskButton,
    addTaskTopButton,
    document.getElementById('add-task-bottom'),
  ];

  buttons.forEach((button) => {
    if (!button) {
      return;
    }
    button.disabled = !isEnabled;
    button.setAttribute('aria-disabled', isEnabled ? 'false' : 'true');
    if (tooltip) {
      button.title = tooltip;
    } else {
      button.removeAttribute('title');
    }
  });
}

function setAddDividerAvailability(isEnabled, tooltip = '') {
  if (!addDividerButton) {
    return;
  }
  addDividerButton.disabled = !isEnabled;
  addDividerButton.setAttribute('aria-disabled', isEnabled ? 'false' : 'true');
  if (tooltip) {
    addDividerButton.title = tooltip;
  } else {
    addDividerButton.removeAttribute('title');
  }
}

function setRenameProjectAvailability(isEnabled, tooltip = '') {
  if (!renameProjectButton) {
    return;
  }

  renameProjectButton.disabled = !isEnabled;
  renameProjectButton.setAttribute('aria-disabled', isEnabled ? 'false' : 'true');
  if (tooltip) {
    renameProjectButton.title = tooltip;
  } else {
    renameProjectButton.removeAttribute('title');
  }
}

function updateArchiveButton(project) {
  if (!archiveProjectButton) {
    return;
  }

  if (!project) {
    archiveProjectButton.disabled = true;
    archiveProjectButton.setAttribute('aria-disabled', 'true');
    archiveProjectButton.textContent = 'Archive Project';
    archiveProjectButton.title = 'Select a project to archive.';
    return;
  }

  if (project.isPinned) {
    archiveProjectButton.disabled = true;
    archiveProjectButton.setAttribute('aria-disabled', 'true');
    archiveProjectButton.textContent = 'Archive Project';
    archiveProjectButton.title = 'Pinned project cannot be archived.';
    return;
  }

  archiveProjectButton.disabled = false;
  archiveProjectButton.setAttribute('aria-disabled', 'false');
  archiveProjectButton.textContent = 'Archive Project';
  archiveProjectButton.title = `Archive ${project.name || 'this project'}.`;
}

function collectProjectTaskEntries(project, projectIndex) {
  if (!project || !Array.isArray(project.tasks)) {
    return [];
  }

  let assignedTaskIds = false;
  let initializedTaskAudits = false;
  project.tasks.forEach((task) => {
    if (isDividerTask(task)) {
      if (!task.id || typeof task.id !== 'string') {
        task.id = createId('DIV');
        assignedTaskIds = true;
      }
      return;
    }
    if (!task.id || typeof task.id !== 'string' || !task.id.trim()) {
      task.id = generateTaskId(project);
      assignedTaskIds = true;
    }
    if (ensureTaskAudit(task)) {
      initializedTaskAudits = true;
    }
  });
  if (assignedTaskIds || initializedTaskAudits) {
    scheduleSave();
  }

  return project.tasks.map((task, index) => ({
    task,
    index,
    project,
    projectIndex,
  }));
}

function buildDividerRow({
  label,
  index,
  projectIndex,
  dividerId,
  allView,
  onRemove,
}) {
  const dragEnabled = taskSortMode === 'manual';
  const row = document.createElement('tr');
  row.className = 'task-table__row--divider';
  if (typeof index === 'number') {
    row.dataset.index = index;
  }
  if (typeof projectIndex === 'number') {
    row.dataset.projectIndex = projectIndex;
  }
  if (dividerId) {
    row.dataset.dividerId = dividerId;
  }
  if (allView) {
    row.dataset.allView = 'true';
  }

  const dragCell = document.createElement('td');
  dragCell.className = 'task-table__drag';
  const dragButton = document.createElement('button');
  dragButton.type = 'button';
  dragButton.className = 'task-table__drag-handle';
  dragButton.draggable = dragEnabled;
  dragButton.disabled = !dragEnabled;
  dragButton.setAttribute(
    'aria-label',
    dragEnabled ? 'Drag to reorder divider' : 'Reordering is available in Manual sort',
  );
  const dragIcon = document.createElement('span');
  dragIcon.className = 'task-table__drag-icon';
  dragIcon.setAttribute('aria-hidden', 'true');
  dragIcon.textContent = '☰';
  dragButton.appendChild(dragIcon);
  dragCell.appendChild(dragButton);
  row.appendChild(dragCell);

  const cell = document.createElement('td');
  cell.className = 'task-table__divider-cell';
  cell.colSpan = 4;

  const wrapper = document.createElement('div');
  wrapper.className = 'task-table__divider-inner';

  const line = document.createElement('span');
  line.className = 'task-table__divider-line';
  line.setAttribute('aria-hidden', 'true');
  wrapper.appendChild(line);

  const caption = document.createElement('span');
  caption.className = 'task-table__divider-label';
  caption.textContent = label;
  wrapper.appendChild(caption);

  const removeButton = document.createElement('button');
  removeButton.type = 'button';
  removeButton.className = 'task-table__divider-remove';
  removeButton.textContent = 'Remove';
  removeButton.setAttribute('aria-label', 'Remove divider');
  removeButton.addEventListener('click', onRemove);
  wrapper.appendChild(removeButton);

  cell.appendChild(wrapper);
  row.appendChild(cell);
  return row;
}

function buildGroupedDividerRow({ divider, index }) {
  return buildDividerRow({
    label: 'Divider',
    index,
    allView: true,
    dividerId: divider.id,
    onRemove: () => {
      groupedDividers = groupedDividers.filter((item) => item.id !== divider.id);
      renderTasks();
      scheduleGroupedSave();
    },
  });
}

function buildTaskRow({ task, index, project, projectIndex }, options = {}) {
  const allView = Boolean(options.allView);
  if (isDividerTask(task)) {
    return buildDividerRow({
      label: 'Divider',
      index,
      projectIndex,
      allView,
      onRemove: () => {
        const target = projects[projectIndex];
        if (target && Array.isArray(target.tasks)) {
          target.tasks.splice(index, 1);
        }
        renderTasks();
        scheduleSave();
      },
    });
  }
  const dragEnabled = taskSortMode === 'manual';
  const row = document.createElement('tr');
  row.dataset.index = index;
  row.dataset.projectIndex = projectIndex;
  if (allView) {
    row.dataset.allView = 'true';
  }

  const dragCell = document.createElement('td');
  dragCell.className = 'task-table__drag';
  const dragButton = document.createElement('button');
  dragButton.type = 'button';
  dragButton.className = 'task-table__drag-handle';
  dragButton.draggable = dragEnabled;
  dragButton.disabled = !dragEnabled;
  const dragLabelSource =
    (task && typeof task.title === 'string' && task.title.trim()) || task.id;
  dragButton.setAttribute(
    'aria-label',
    dragEnabled
      ? `Drag to reorder task ${dragLabelSource || index + 1}`
      : 'Reordering is available in Manual sort',
  );
  const dragIcon = document.createElement('span');
  dragIcon.className = 'task-table__drag-icon';
  dragIcon.setAttribute('aria-hidden', 'true');
  dragIcon.textContent = '☰';
  dragButton.appendChild(dragIcon);
  dragCell.appendChild(dragButton);
  row.appendChild(dragCell);

  const idCell = document.createElement('td');
  idCell.className = 'col-task-id';
  const rawTaskId = task.id || '';
  // The Grouped tab always shows the full prefixed ID so tasks from different
  // projects remain distinguishable, regardless of the hide-prefix setting.
  idCell.textContent = allView
    ? rawTaskId
      ? `#${rawTaskId}`
      : ''
    : getDisplayedTaskId(rawTaskId);
  row.appendChild(idCell);

  const titleCell = document.createElement('td');
  if (allView) {
    const sourceLabel = document.createElement('span');
    sourceLabel.className = 'task-table__source';
    sourceLabel.textContent = project.name || project.id || 'Project';
    titleCell.appendChild(sourceLabel);
  }
  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.value = task.title;
  let originalTitle = typeof task.title === 'string' ? task.title : '';
  titleInput.addEventListener('input', (event) => {
    task.title = event.target.value;
    scheduleSave();
  });
  titleInput.addEventListener('change', (event) => {
    if (event.target.value !== originalTitle) {
      recordTaskAudit(task, 'title', originalTitle, event.target.value);
      originalTitle = event.target.value;
      scheduleSave();
    }
  });
  titleCell.appendChild(titleInput);
  row.appendChild(titleCell);

  // Done column hidden by default
  const doneCell = document.createElement('td');
  doneCell.className = 'col-done--hidden';
  row.appendChild(doneCell);

  const actionsCell = document.createElement('td');
  actionsCell.className = 'task-table__actions';
  const textButton = document.createElement('button');
  textButton.type = 'button';
  textButton.textContent = 'Text';
  textButton.setAttribute(
    'aria-label',
    `Edit text for task ${(task && task.title) || task.id || index + 1}`,
  );
  textButton.addEventListener('click', () => {
    openTaskTextModal(projectIndex, index);
  });
  actionsCell.appendChild(textButton);
  const urlButton = document.createElement('button');
  urlButton.type = 'button';
  urlButton.textContent = 'URL';
  urlButton.setAttribute(
    'aria-label',
    `Edit URL for task ${(task && task.title) || task.id || index + 1}`,
  );
  urlButton.addEventListener('click', () => {
    openTaskURLModal(projectIndex, index);
  });
  actionsCell.appendChild(urlButton);
  if (typeof task.url === 'string' && task.url.trim()) {
    const openURLButton = document.createElement('button');
    openURLButton.type = 'button';
    openURLButton.textContent = 'Open URL';
    openURLButton.setAttribute(
      'aria-label',
      `Open URL for task ${(task && task.title) || task.id || index + 1}`,
    );
    openURLButton.addEventListener('click', () => {
      const url = getOpenableTaskURL(task.url);
      if (!url) {
        showStatus('This task URL is invalid. Edit it to use an http or https URL.', 'error');
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    });
    actionsCell.appendChild(openURLButton);
  }
  const auditButton = document.createElement('button');
  auditButton.type = 'button';
  auditButton.className = 'task-table__audit';
  auditButton.textContent = 'Audit';
  auditButton.setAttribute(
    'aria-label',
    `Audit task ${(task && task.title) || task.id || index + 1}`,
  );
  auditButton.addEventListener('click', () => {
    openTaskAuditModal(projectIndex, index);
  });
  actionsCell.appendChild(auditButton);
  const runButton = document.createElement('button');
  runButton.type = 'button';
  runButton.className = 'task-table__run';
  runButton.textContent = 'Standalone';
  runButton.disabled = true;
  runButton.title = 'Task execution is not available in standalone mode.';
  actionsCell.appendChild(runButton);
  const moveButton = document.createElement('button');
  moveButton.type = 'button';
  moveButton.textContent = 'Move';
  moveButton.setAttribute(
    'aria-label',
    `Move task ${(task && task.title) || task.id || index + 1} to another project`,
  );
  moveButton.addEventListener('click', () => {
    openMoveTaskDialog(projectIndex, index);
  });
  actionsCell.appendChild(moveButton);
  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.textContent = 'Remove';
  deleteButton.addEventListener('click', () => {
    project.tasks.splice(index, 1);
    renderTasks();
    scheduleSave();
  });
  actionsCell.appendChild(deleteButton);
  row.appendChild(actionsCell);

  return row;
}

function renderGroupedSelector() {
  if (!groupedSelector || !groupedOptions) {
    return;
  }

  groupedSelector.hidden = false;
  groupedOptions.innerHTML = '';

  const entries = getVisibleProjectIndices()
    .map((index) => ({ project: projects[index], index }))
    .filter(({ project }) => project);

  const includedCount = entries.filter(({ project }) =>
    isProjectIncludedInGrouped(project),
  ).length;

  if (groupedCount) {
    groupedCount.textContent = `${includedCount} of ${entries.length} selected`;
  }

  entries.forEach(({ project }) => {
    const option = document.createElement('label');
    option.className = 'grouped-selector__option';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = isProjectIncludedInGrouped(project);
    checkbox.addEventListener('change', () => {
      project.includeInGrouped = checkbox.checked;
      if (checkbox.checked) {
        syncProjectTaskOrderToGrouped(project);
      }
      renderTasks();
      scheduleSave();
    });
    option.appendChild(checkbox);

    const name = document.createElement('span');
    name.textContent = project.name || project.id || 'Untitled Project';
    option.appendChild(name);

    groupedOptions.appendChild(option);
  });
}

function collectGroupedTaskEntries() {
  const taskEntries = [];
  getVisibleProjectIndices().forEach((projectIndex) => {
    const project = projects[projectIndex];
    if (!project || !isProjectIncludedInGrouped(project)) {
      return;
    }
    taskEntries.push(
      ...collectProjectTaskEntries(project, projectIndex).filter(
        (entry) => !isDividerTask(entry.task),
      ),
    );
  });
  return taskEntries;
}

function collectGroupedDividerEntries() {
  return groupedDividers.map((divider, index) => ({
    divider,
    index,
    isGroupedDivider: true,
    projectIndex: -1,
  }));
}

function collectGroupedEntries() {
  return [...collectGroupedTaskEntries(), ...collectGroupedDividerEntries()];
}

function renderAllTasksView() {
  if (projectTitle) {
    projectTitle.textContent = 'Grouped Tasks';
  }
  if (projectGitRepoField) {
    projectGitRepoField.hidden = true;
  }
  if (projectGitRepoInput) {
    projectGitRepoInput.disabled = true;
    projectGitRepoInput.value = '';
  }
  setAddTaskAvailability(
    false,
    'Adding tasks is disabled in the Grouped view. Select a project to add tasks.',
  );
  setAddDividerAvailability(true, 'Add a divider to the grouped view.');
  updateArchiveButton(null);
  setRenameProjectAvailability(
    false,
    'Renaming is disabled in the Grouped view. Select a project to rename.',
  );

  renderGroupedSelector();

  const allEntries = collectGroupedEntries();

  if (allEntries.length === 0) {
    const emptyRow = document.createElement('tr');
    const emptyCell = document.createElement('td');
    emptyCell.colSpan = 5;
    emptyCell.className = 'task-table__empty';
    emptyCell.textContent = 'No tasks in the selected grouped projects yet.';
    emptyRow.appendChild(emptyCell);
    taskTableBody.appendChild(emptyRow);
    return;
  }

  sortTaskEntries(allEntries, { grouped: true }).forEach((entry) => {
    if (isGroupedDividerEntry(entry)) {
      taskTableBody.appendChild(buildGroupedDividerRow(entry));
      return;
    }
    taskTableBody.appendChild(buildTaskRow(entry, { allView: true }));
  });
}

function renderTasks() {
  taskTableBody.innerHTML = '';

  if (groupedSelector) {
    groupedSelector.hidden = true;
  }

  if (projectGitRepoField) {
    projectGitRepoField.hidden = false;
  }

  if (hideTaskIdPrefixLabel) {
    hideTaskIdPrefixLabel.hidden = isAllViewActive;
  }

  if (isAllViewActive) {
    renderAllTasksView();
    return;
  }

  setActiveProjectIndex(activeProjectIndex);

  if (projects.length === 0) {
    if (projectTitle) {
      projectTitle.textContent = 'No projects available';
    }
    setAddTaskAvailability(false, 'Create a project in the JSON file to add tasks.');
    setAddDividerAvailability(false, 'Select a project to add a divider.');
    updateArchiveButton(null);
    setRenameProjectAvailability(false, 'Select a project to rename.');
    return;
  }

  const project = projects[activeProjectIndex];
  if (!project) {
    if (projectTitle) {
      projectTitle.textContent = 'Select a project';
    }
    setAddTaskAvailability(false, 'Select a project to add tasks.');
    setAddDividerAvailability(false, 'Select a project to add a divider.');
    updateArchiveButton(null);
    setRenameProjectAvailability(false, 'Select a project to rename.');
    return;
  }
  if (project.archived && !project.isPinned) {
    if (projectTitle) {
      projectTitle.textContent = `${project.name || 'Project'} is archived`;
    }
    setAddTaskAvailability(false, 'Restore the project to add or edit tasks.');
    setAddDividerAvailability(false, 'Restore the project to add a divider.');
    updateArchiveButton(project);
    setRenameProjectAvailability(false, 'Restore the project to rename it.');
    return;
  }
  updateProjectTitle(project);
  if (projectGitRepoInput) {
    projectGitRepoInput.disabled = Boolean(project.isPinned);
    projectGitRepoInput.value = project.gitRepoLocalPath || '';
  }
  setAddTaskAvailability(true, '');
  setAddDividerAvailability(true, '');
  updateArchiveButton(project);
  setRenameProjectAvailability(true, '');

  const taskEntries = collectProjectTaskEntries(project, activeProjectIndex);

  if (taskEntries.length === 0) {
    const emptyRow = document.createElement('tr');
    const emptyCell = document.createElement('td');
    emptyCell.colSpan = 5;
    emptyCell.textContent = 'This project has no tasks yet.';
    emptyCell.className = 'task-table__empty';
    emptyRow.appendChild(emptyCell);
    taskTableBody.appendChild(emptyRow);
    return;
  }

  sortTaskEntries(taskEntries).forEach((entry) => {
    taskTableBody.appendChild(buildTaskRow(entry));
  });
}

function renderArchivedProjectsList() {
  if (!archivedProjectsList || !archivedProjectsSection) {
    return;
  }

  const archivedEntries = Array.isArray(projects)
    ? projects
        .map((project, index) => ({ project, index }))
        .filter(({ project }) => project && project.archived && !project.isPinned)
    : [];

  archivedProjectsList.innerHTML = '';

  if (archivedProjectsCount) {
    archivedProjectsCount.textContent = `(${archivedEntries.length})`;
  }

  if (archivedProjectsEmpty) {
    archivedProjectsEmpty.style.display = archivedEntries.length === 0 ? 'block' : 'none';
  }

  archivedProjectsList.hidden = archivedEntries.length === 0;

  if (archivedEntries.length === 0) {
    archivedProjectsSection.open = false;
    return;
  }

  archivedEntries.forEach(({ project, index }) => {
    const listItem = document.createElement('li');
    listItem.className = 'archived-projects__item';

    const name = document.createElement('span');
    name.className = 'archived-projects__name';
    name.textContent = project.name || project.id || 'Untitled Project';
    listItem.appendChild(name);

    const restoreBtn = document.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.className = 'archived-projects__restore';
    restoreBtn.textContent = 'Restore';
    restoreBtn.addEventListener('click', () => {
      unarchiveProject(index);
    });
    listItem.appendChild(restoreBtn);

    archivedProjectsList.appendChild(listItem);
  });
}

function archiveProject(index) {
  const project = projects[index];
  if (!project || project.isPinned || project.archived) {
    return;
  }

  const projectName = project.name || 'Project';
  project.archived = true;

  setActiveProjectIndex(index);
  renderTabs();
  renderTasks();
  renderArchivedProjectsList();

  if (archivedProjectsSection) {
    archivedProjectsSection.open = true;
  }

  showStatus(`Archived ${projectName}.`, 'success');
  scheduleSave();
}

function unarchiveProject(index) {
  const project = projects[index];
  if (!project || project.isPinned || !project.archived) {
    return;
  }

  const projectName = project.name || 'Project';
  project.archived = false;
  if (isProjectIncludedInGrouped(project)) {
    syncProjectTaskOrderToGrouped(project);
  }

  setActiveProjectIndex(index);
  renderTabs();
  renderTasks();
  renderArchivedProjectsList();

  showStatus(`Restored ${projectName}.`, 'success');
  scheduleSave();
}

function generateTaskId(project) {
  if (taskIdUtils && typeof taskIdUtils.generateTaskId === 'function') {
    return taskIdUtils.generateTaskId(project, projects);
  }

  const prefix =
    (project &&
      typeof project.taskIdPrefix === 'string' &&
      project.taskIdPrefix.trim().toUpperCase()) ||
    (project && project.id ? project.id.toUpperCase().slice(0, 2) : '') ||
    'TS';
  const existingIds = new Set((project.tasks || []).map((task) => task.id));
  let counter = 1;
  let candidate;
  do {
    candidate = `${prefix}-${String(counter).padStart(2, '0')}`;
    counter += 1;
  } while (existingIds.has(candidate));
  return candidate;
}

addTaskButton.addEventListener('click', () => {
  if (isAllViewActive) {
    showStatus('Select a project to add tasks.', 'error');
    return;
  }

  if (projects.length === 0) {
    showStatus('Create a project in the JSON file to add tasks.', 'error');
    return;
  }

  const project = projects[activeProjectIndex];
  if (!project || (project.archived && !project.isPinned)) {
    showStatus('Restore the project before adding tasks.', 'error');
    return;
  }
  project.tasks = project.tasks || [];
  const newTask = {
    id: generateTaskId(project),
    title: 'New Task',
    completed: false,
  };
  ensureTaskAudit(newTask);
  project.tasks.push(newTask);
  renderTasks();
  showStatus(`Added task ${newTask.id} to ${project.name}.`, 'success');
  scheduleSave();
});

// Add task to top button behavior
if (addTaskTopButton) {
  addTaskTopButton.addEventListener('click', () => {
    if (isAllViewActive) {
      showStatus('Select a project to add tasks.', 'error');
      return;
    }

    if (projects.length === 0) {
      showStatus('Create a project in the JSON file to add tasks.', 'error');
      return;
    }
    const project = projects[activeProjectIndex];
    if (!project || (project.archived && !project.isPinned)) {
      showStatus('Restore the project before adding tasks.', 'error');
      return;
    }
    project.tasks = project.tasks || [];
    const newTask = {
      id: generateTaskId(project),
      title: 'New Task',
      completed: false,
    };
    ensureTaskAudit(newTask);
    project.tasks.unshift(newTask);
    const groupedOrderChanged = syncGroupedOrderFromProject(activeProjectIndex);
    renderTasks();
    showStatus(`Added task ${newTask.id} to ${project.name}.`, 'success');
    scheduleSave();
    if (groupedOrderChanged) {
      scheduleGroupedSave();
    }
  });
}


const addTaskButtonBottom = document.getElementById('add-task-bottom');
if (addTaskButtonBottom && addTaskButton) {
  addTaskButtonBottom.addEventListener('click', () => {
    addTaskButton.click();
  });
}

function nextGroupedOrderValue() {
  let max = -1;
  const consider = (value) => {
    if (typeof value === 'number' && Number.isFinite(value) && value > max) {
      max = value;
    }
  };
  collectGroupedTaskEntries().forEach((entry) => consider(entry.task.groupedOrder));
  groupedDividers.forEach((divider) => consider(divider.groupedOrder));
  return max + 1;
}

if (addDividerButton) {
  addDividerButton.addEventListener('click', () => {
    if (isAllViewActive) {
      const divider = createGroupedDivider();
      divider.groupedOrder = nextGroupedOrderValue();
      groupedDividers.push(divider);
      renderTasks();
      showStatus('Added divider to the grouped view.', 'success');
      scheduleGroupedSave();
      return;
    }

    if (projects.length === 0) {
      showStatus('Create a project in the JSON file to add a divider.', 'error');
      return;
    }

    const project = projects[activeProjectIndex];
    if (!project || (project.archived && !project.isPinned)) {
      showStatus('Restore the project before adding a divider.', 'error');
      return;
    }
    project.tasks = project.tasks || [];
    project.tasks.push(createProjectDivider());
    renderTasks();
    showStatus(`Added a divider to ${project.name}.`, 'success');
    scheduleSave();
  });
}


if (archiveProjectButton) {
  archiveProjectButton.addEventListener('click', () => {
    if (isAllViewActive) {
      return;
    }
    const project = projects[activeProjectIndex];
    if (!project || project.isPinned || project.archived) {
      return;
    }

    archiveProject(activeProjectIndex);
  });
}

if (renameProjectButton) {
  renameProjectButton.addEventListener('click', () => {
    if (isAllViewActive) {
      return;
    }
    const project = projects[activeProjectIndex];
    if (!project) return;
    const oldName = project.name || '';
    const newName = window.prompt('Enter new project name', oldName);
    if (newName === null) return;
    const trimmed = (newName || '').trim();
    if (!trimmed) {
      showStatus('Project name cannot be empty.', 'error');
      return;
    }
    const lower = trimmed.toLowerCase();
    const conflict = projects.some(p => p && p.name && p.name.trim().toLowerCase() === lower && p.id !== project.id);
    if (conflict) {
      showStatus(`A project named ${trimmed} already exists.`, 'error');
      return;
    }
    project.name = trimmed;
    renderTabs();
    renderTasks();
    renderArchivedProjectsList();
    scheduleSave();
    showStatus(`Renamed project to ${trimmed}.`, 'success');
  });
}

// Autosave support: debounced save for edits affecting the JSON
let __autosaveTimer = null;
const __AUTOSAVE_DELAY_MS = 800;
let __saveInProgress = false;

function getProjectsForSave() {
  return projects.map((project) => {
    const serialized = {
      id: project.id,
      name: project.name,
      tasks: cloneTasks(project.tasks),
    };
    if (project.taskIdPrefix) serialized.taskIdPrefix = project.taskIdPrefix;
    if (project.gitRepoLocalPath) serialized.gitRepoLocalPath = project.gitRepoLocalPath;
    if (typeof project.includeInGrouped === 'boolean') serialized.includeInGrouped = project.includeInGrouped;

    if (!project.isPinned && project.archived) {
      serialized.archived = true;
    }

    return serialized;
  });
}

if (projectGitRepoInput) {
  projectGitRepoInput.addEventListener('input', (event) => {
    const project = projects[activeProjectIndex];
    if (!project || project.isPinned) return;
    project.gitRepoLocalPath = event.target.value.trim();
    scheduleSave();
  });
  projectGitRepoInput.addEventListener('change', () => renderTasks());
}

async function saveProjectsImmediate() {
  if (__saveInProgress) return;
  __saveInProgress = true;
  try {
    const payload = getProjectsForSave();
    const response = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error('Unable to save projects');
    }

    showStatus('Projects saved.', 'success');
  } catch (err) {
    console.error('[Autosave] Failed to save projects:', err);
    showStatus('Autosave failed. Please try saving manually.', 'error');
  } finally {
    __saveInProgress = false;
  }
}

function scheduleSave() {
  if (__autosaveTimer) clearTimeout(__autosaveTimer);
  __autosaveTimer = setTimeout(() => {
    saveProjectsImmediate();
    __autosaveTimer = null;
  }, __AUTOSAVE_DELAY_MS);
}

// Grouped dividers are stored separately from projects so they only appear in
// the Grouped view; project dividers live inside each project's task list.
let __groupedDividersSaveTimer = null;
let __groupedDividersSaveInProgress = false;

async function saveGroupedDividersImmediate() {
  if (__groupedDividersSaveInProgress) return;
  __groupedDividersSaveInProgress = true;
  try {
    const response = await fetch('/api/grouped-dividers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(groupedDividers),
    });

    if (!response.ok) {
      throw new Error('Unable to save grouped dividers');
    }
  } catch (err) {
    console.error('[Autosave] Failed to save grouped dividers:', err);
    showStatus('Autosave failed. Please try again.', 'error');
  } finally {
    __groupedDividersSaveInProgress = false;
  }
}

function scheduleGroupedSave() {
  if (__groupedDividersSaveTimer) clearTimeout(__groupedDividersSaveTimer);
  __groupedDividersSaveTimer = setTimeout(() => {
    saveGroupedDividersImmediate();
    __groupedDividersSaveTimer = null;
  }, __AUTOSAVE_DELAY_MS);
}

if (saveButton) {
  saveButton.addEventListener('click', async () => {
    try {
      const payload = getProjectsForSave();
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error('Unable to save projects');
      }

      showStatus('Projects saved successfully.', 'success');
    } catch (error) {
      console.error(error);
      showStatus('Failed to save projects. Please try again.', 'error');
    }
  });
}

let __statusClearTimer = null;

function showStatus(message, type) {
  if (typeof statusMessage === 'undefined' || !statusMessage) return;
  if (__statusClearTimer) {
    clearTimeout(__statusClearTimer);
    __statusClearTimer = null;
  }
  statusMessage.textContent = message;
  statusMessage.classList.remove('success', 'error');
  if (type) {
    statusMessage.classList.add(type);
  }

  // Auto-hide the autosave confirmation after 3 seconds
  if (message === 'Projects saved.') {
    __statusClearTimer = setTimeout(() => {
      if (statusMessage) {
        statusMessage.textContent = '';
        statusMessage.classList.remove('success', 'error');
      }
      __statusClearTimer = null;
    }, 3000);
  }
}

if (newProjectButton) {
  newProjectButton.addEventListener('click', openNewProjectDialog);
}

if (newProjectCancelButton) {
  newProjectCancelButton.addEventListener('click', () => {
    closeNewProjectDialog();
  });
}

if (newProjectDialog && isDialogSupported) {
  newProjectDialog.addEventListener('close', () => {
    if (newProjectForm) {
      newProjectForm.reset();
    }
    if (newProjectNameInput) {
      newProjectNameInput.setCustomValidity('');
    }
  });
}

if (newProjectForm) {
  newProjectForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!newProjectNameInput) {
      return;
    }

    const proposedName = newProjectNameInput.value.trim();

    if (!proposedName) {
      newProjectNameInput.setCustomValidity('Please enter a project name.');
      newProjectNameInput.reportValidity();
      return;
    }

    if (isProjectNameTaken(proposedName)) {
      newProjectNameInput.setCustomValidity(
        'A project with this name already exists.',
      );
      newProjectNameInput.reportValidity();
      showStatus(`A project named ${proposedName} already exists.`, 'error');
      return;
    }

    newProjectNameInput.setCustomValidity('');

    const created = createProject(proposedName);
    if (created) {
      closeNewProjectDialog();
    }
  });
}



// Task Detail modal elements
const taskDetailDialog = document.getElementById('task-detail-dialog');
const taskDetailForm = document.getElementById('task-detail-form');
const taskDescriptionEditor = document.getElementById('task-description-editor');
const taskAttachmentsInput = document.getElementById('task-attachments-input');
const taskAttachmentsList = document.getElementById('task-attachments-list');
const taskDetailCancel = document.getElementById('task-detail-cancel');
const insertImageButton = document.getElementById('insert-image-button');
const insertImageInput = document.getElementById('insert-image-input');
const taskTextDialog = document.getElementById('task-text-dialog');
const taskTextForm = document.getElementById('task-text-form');
const taskTextInput = document.getElementById('task-text-input');
const taskTextCancel = document.getElementById('task-text-cancel');
const taskURLDialog = document.getElementById('task-url-dialog');
const taskURLForm = document.getElementById('task-url-form');
const taskURLInput = document.getElementById('task-url-input');
const taskURLCancel = document.getElementById('task-url-cancel');
const moveTaskDialog = document.getElementById('move-task-dialog');
const moveTaskForm = document.getElementById('move-task-form');
const moveTaskProjectSelect = document.getElementById('move-task-project');
const moveTaskCancel = document.getElementById('move-task-cancel');
const taskAuditDialog = document.getElementById('task-audit-dialog');
const taskAuditTitle = document.getElementById('task-audit-title');
const taskAuditContent = document.getElementById('task-audit-content');

let modalProjectIndex = null;
let modalTaskIndex = null;
let modalAttachments = [];
let textModalProjectIndex = null;
let textModalTaskIndex = null;
let urlModalProjectIndex = null;
let urlModalTaskIndex = null;
let moveModalProjectIndex = null;
let moveModalTaskIndex = null;

function getOpenableTaskURL(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return null;
  }

  try {
    const parsedURL = new URL(value.trim());
    return parsedURL.protocol === 'http:' || parsedURL.protocol === 'https:'
      ? parsedURL.href
      : null;
  } catch {
    return null;
  }
}

function openTaskTextModal(projectIndex, taskIndex) {
  const project = projects[projectIndex];
  const task = project && project.tasks && project.tasks[taskIndex];
  if (!task || !taskTextDialog || !taskTextInput) {
    return;
  }

  textModalProjectIndex = projectIndex;
  textModalTaskIndex = taskIndex;
  taskTextInput.value =
    typeof task.bodyContents === 'string' ? task.bodyContents : '';

  if (typeof taskTextDialog.showModal === 'function') {
    taskTextDialog.showModal();
    taskTextInput.focus();
  }
}

function closeTaskTextModal() {
  if (taskTextDialog && typeof taskTextDialog.close === 'function') {
    taskTextDialog.close();
  }
  textModalProjectIndex = null;
  textModalTaskIndex = null;
}

if (taskTextCancel) {
  taskTextCancel.addEventListener('click', closeTaskTextModal);
}

if (taskTextForm) {
  taskTextForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (textModalProjectIndex === null || textModalTaskIndex === null) {
      return;
    }

    const project = projects[textModalProjectIndex];
    const task = project && project.tasks && project.tasks[textModalTaskIndex];
    if (!task || !taskTextInput) {
      return;
    }

    const previousText =
      typeof task.bodyContents === 'string' ? task.bodyContents : '';
    task.bodyContents = taskTextInput.value;
    recordTaskAudit(task, 'bodyContents', previousText, task.bodyContents);
    closeTaskTextModal();
    scheduleSave();
  });
}

function openTaskURLModal(projectIndex, taskIndex) {
  const project = projects[projectIndex];
  const task = project && project.tasks && project.tasks[taskIndex];
  if (!task || !taskURLDialog || !taskURLInput) {
    return;
  }

  urlModalProjectIndex = projectIndex;
  urlModalTaskIndex = taskIndex;
  taskURLInput.value = typeof task.url === 'string' ? task.url : '';
  taskURLInput.setCustomValidity('');

  if (typeof taskURLDialog.showModal === 'function') {
    taskURLDialog.showModal();
    taskURLInput.focus();
  }
}

function closeTaskURLModal() {
  if (taskURLDialog && typeof taskURLDialog.close === 'function') {
    taskURLDialog.close();
  }
  urlModalProjectIndex = null;
  urlModalTaskIndex = null;
}

if (taskURLInput) {
  taskURLInput.addEventListener('input', () => {
    taskURLInput.setCustomValidity('');
  });
}

if (taskURLCancel) {
  taskURLCancel.addEventListener('click', closeTaskURLModal);
}

if (taskURLForm) {
  taskURLForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (urlModalProjectIndex === null || urlModalTaskIndex === null) {
      return;
    }

    const project = projects[urlModalProjectIndex];
    const task = project && project.tasks && project.tasks[urlModalTaskIndex];
    if (!task || !taskURLInput) {
      return;
    }

    const value = taskURLInput.value.trim();
    if (value && !getOpenableTaskURL(value)) {
      taskURLInput.setCustomValidity('Enter a valid http or https URL.');
      taskURLInput.reportValidity();
      return;
    }

    const previousURL = typeof task.url === 'string' ? task.url : '';
    task.url = value;
    recordTaskAudit(task, 'url', previousURL, task.url);
    closeTaskURLModal();
    renderTasks();
    scheduleSave();
  });
}

function getMoveTargetProjects(sourceIndex) {
  if (!Array.isArray(projects)) {
    return [];
  }
  return projects
    .map((project, index) => ({ project, index }))
    .filter(
      ({ project, index }) =>
        project && index !== sourceIndex && !project.archived,
    );
}

function openMoveTaskDialog(projectIndex, taskIndex) {
  const project = projects[projectIndex];
  const task = project && project.tasks && project.tasks[taskIndex];
  if (!task || !moveTaskDialog || !moveTaskProjectSelect) {
    return;
  }

  const targets = getMoveTargetProjects(projectIndex);
  if (targets.length === 0) {
    showStatus('No other projects available to move this task to.', 'error');
    return;
  }

  moveModalProjectIndex = projectIndex;
  moveModalTaskIndex = taskIndex;

  moveTaskProjectSelect.innerHTML = '';
  targets.forEach(({ project: target, index }) => {
    const option = document.createElement('option');
    option.value = String(index);
    const suffix = target.isPinned ? ' (Pinned)' : '';
    option.textContent = `${target.name || target.id || 'Untitled Project'}${suffix}`;
    moveTaskProjectSelect.appendChild(option);
  });

  if (typeof moveTaskDialog.showModal === 'function') {
    moveTaskDialog.showModal();
    moveTaskProjectSelect.focus();
  }
}

function closeMoveTaskDialog() {
  if (moveTaskDialog && typeof moveTaskDialog.close === 'function') {
    moveTaskDialog.close();
  }
  moveModalProjectIndex = null;
  moveModalTaskIndex = null;
}

function moveTaskToProject(sourceProjectIndex, taskIndex, targetProjectIndex) {
  const sourceProject = projects[sourceProjectIndex];
  const targetProject = projects[targetProjectIndex];
  if (!sourceProject || !targetProject || sourceProject === targetProject) {
    return false;
  }
  if (!Array.isArray(sourceProject.tasks) || !Array.isArray(targetProject.tasks)) {
    return false;
  }
  const task = sourceProject.tasks[taskIndex];
  if (!task || isDividerTask(task)) {
    return false;
  }

  sourceProject.tasks.splice(taskIndex, 1);
  const previousId = typeof task.id === 'string' ? task.id : '';
  task.id = generateTaskId(targetProject);
  if (Object.prototype.hasOwnProperty.call(task, 'groupedOrder')) {
    delete task.groupedOrder;
  }
  targetProject.tasks.push(task);

  ensureTaskAudit(task);
  if (task.audit) {
    task.audit.updatedAt = getAuditTimestamp();
  }

  return { previousId, newId: task.id };
}

if (moveTaskCancel) {
  moveTaskCancel.addEventListener('click', closeMoveTaskDialog);
}

if (moveTaskForm) {
  moveTaskForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (
      moveModalProjectIndex === null ||
      moveModalTaskIndex === null ||
      !moveTaskProjectSelect
    ) {
      return;
    }

    const targetProjectIndex = Number(moveTaskProjectSelect.value);
    if (!Number.isInteger(targetProjectIndex)) {
      return;
    }

    const targetProject = projects[targetProjectIndex];
    const result = moveTaskToProject(
      moveModalProjectIndex,
      moveModalTaskIndex,
      targetProjectIndex,
    );
    closeMoveTaskDialog();
    if (!result) {
      showStatus('Unable to move the task.', 'error');
      return;
    }

    renderTasks();
    scheduleSave();
    const targetName =
      (targetProject && (targetProject.name || targetProject.id)) || 'project';
    showStatus(
      `Moved task to ${targetName} as #${result.newId}.`,
      'success',
    );
  });
}

function createAuditSummaryRow(label, value) {
  const row = document.createElement('div');
  row.className = 'task-audit__summary-row';

  const labelElement = document.createElement('span');
  labelElement.className = 'task-audit__summary-label';
  labelElement.textContent = label;

  const valueElement = document.createElement('span');
  valueElement.textContent = value;

  row.appendChild(labelElement);
  row.appendChild(valueElement);
  return row;
}

function openTaskAuditModal(projectIndex, taskIndex) {
  const project = projects[projectIndex];
  const task = project && project.tasks && project.tasks[taskIndex];
  if (!task || !taskAuditDialog || !taskAuditContent) {
    return;
  }

  ensureTaskAudit(task);
  const audit = task.audit;

  if (taskAuditTitle) {
    taskAuditTitle.textContent = `Task Audit - ${task.title || task.id || 'Task'}`;
  }

  taskAuditContent.innerHTML = '';

  const summary = document.createElement('div');
  summary.className = 'task-audit__summary';
  summary.appendChild(createAuditSummaryRow('Task ID', task.id || 'Unknown'));
  summary.appendChild(
    createAuditSummaryRow('Created', formatAuditTimestamp(audit.createdAt)),
  );
  summary.appendChild(
    createAuditSummaryRow('Last updated', formatAuditTimestamp(audit.updatedAt)),
  );
  taskAuditContent.appendChild(summary);

  TASK_AUDIT_EDIT_FIELDS.forEach((field) => {
    const entries = Array.isArray(audit.edits[field])
      ? audit.edits[field].slice()
      : [];

    const section = document.createElement('section');
    section.className = 'task-audit__field';

    const heading = document.createElement('h3');
    heading.textContent = TASK_AUDIT_FIELD_LABELS[field] || field;
    section.appendChild(heading);

    if (entries.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'task-audit__empty';
      empty.textContent = 'No edits recorded.';
      section.appendChild(empty);
    } else {
      entries.sort((a, b) => {
        const first = new Date(a && a.at).getTime();
        const second = new Date(b && b.at).getTime();
        if (Number.isNaN(first) || Number.isNaN(second)) {
          return 0;
        }
        return first - second;
      });

      const list = document.createElement('ul');
      list.className = 'task-audit__list';

      entries
        .slice()
        .reverse()
        .forEach((entry) => {
          const item = document.createElement('li');
          item.className = 'task-audit__entry';

          const date = document.createElement('span');
          date.className = 'task-audit__entry-date';
          date.textContent = formatAuditTimestamp(entry && entry.at);
          item.appendChild(date);

          if (field === 'title' || field === 'url') {
            const change = document.createElement('span');
            change.className = 'task-audit__entry-change';
            change.textContent = `${summarizeAuditValue(entry.from)} -> ${summarizeAuditValue(entry.to)}`;
            item.appendChild(change);
          } else if (field === 'attachments') {
            const change = document.createElement('span');
            change.className = 'task-audit__entry-change';
            change.textContent = `${entry.from || 0} -> ${entry.to || 0} attachment(s)`;
            item.appendChild(change);
          }

          list.appendChild(item);
        });

      section.appendChild(list);
    }

    taskAuditContent.appendChild(section);
  });

  if (typeof taskAuditDialog.showModal === 'function') {
    taskAuditDialog.showModal();
  }
}

function openTaskDetailModal(projectIndex, taskIndex) {
  modalProjectIndex = projectIndex;
  modalTaskIndex = taskIndex;
  const project = projects[projectIndex];
  if (!project) return;
  const task = project.tasks[taskIndex];
  if (!task) return;

  // load description
  taskDescriptionEditor.innerHTML = task.description || '';

  // load attachments
  modalAttachments = Array.isArray(task.attachments) ? task.attachments.slice() : [];
  renderAttachmentsList();

  if (taskDetailDialog && typeof taskDetailDialog.showModal === 'function') {
    taskDetailDialog.showModal();
  } else {
    alert('Task detail: ' + (task.title || task.id));
  }
}

function closeTaskDetailModal() {
  if (taskDetailDialog && typeof taskDetailDialog.close === 'function') {
    taskDetailDialog.close();
  }
  modalProjectIndex = null;
  modalTaskIndex = null;
  modalAttachments = [];
  taskDescriptionEditor.innerHTML = '';
  taskAttachmentsList.innerHTML = '';
  taskAttachmentsInput.value = '';
}

function renderAttachmentsList() {
  taskAttachmentsList.innerHTML = '';
  modalAttachments.forEach((att, i) => {
    const item = document.createElement('div');
    item.className = 'attachment-item';
    const img = document.createElement('img');
    img.src = att.data;
    img.alt = att.name || ('attachment-' + i);
    item.appendChild(img);
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', () => {
      modalAttachments.splice(i, 1);
      renderAttachmentsList();
    });
    item.appendChild(removeBtn);
    taskAttachmentsList.appendChild(item);
  });
}

insertImageButton.addEventListener('click', () => {
  insertImageInput.click();
});

insertImageInput.addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => {
    const data = reader.result;
    document.execCommand('insertImage', false, data);
    // also add to attachments
    modalAttachments.push({ name: f.name, data });
    renderAttachmentsList();
  };
  reader.readAsDataURL(f);
  insertImageInput.value = '';
});

taskAttachmentsInput.addEventListener('change', (e) => {
  const files = Array.from(e.target.files || []);
  files.forEach((f) => {
    const reader = new FileReader();
    reader.onload = () => {
      const data = reader.result;
      modalAttachments.push({ name: f.name, data });
      renderAttachmentsList();
    };
    reader.readAsDataURL(f);
  });
  taskAttachmentsInput.value = '';
});

taskDetailCancel.addEventListener('click', (e) => {
  e.preventDefault();
  closeTaskDetailModal();
});

if (taskDetailForm) {
  taskDetailForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (modalProjectIndex === null || modalTaskIndex === null) return;
    const project = projects[modalProjectIndex];
    if (!project) return;
    const task = project.tasks[modalTaskIndex];
    if (!task) return;
    const previousDescription =
      typeof task.description === 'string' ? task.description : '';
    const previousAttachments = Array.isArray(task.attachments)
      ? task.attachments.slice()
      : [];
    task.description = taskDescriptionEditor.innerHTML;
    task.attachments = modalAttachments.slice();
    recordTaskAudit(task, 'description', previousDescription, task.description);
    recordTaskAudit(task, 'attachments', previousAttachments, task.attachments);
    renderTasks();
    closeTaskDetailModal();
    scheduleSave();
  });
}

// editor toolbar buttons
document.addEventListener('click', (e) => {
  const btn = e.target.closest && e.target.closest('[data-cmd]');
  if (!btn) return;
  const cmd = btn.getAttribute('data-cmd');
  if (!cmd) return;
  document.execCommand(cmd, false, null);
});

// Make Task ID clickable when rendering tasks: replace idCell.textContent assignment


// Download current project JSON (attempt to download full projects array)
const downloadCurrentButton = document.getElementById('download-current-json');
const hideTaskIdPrefixToggle = document.getElementById('hide-task-id-prefix');
let hideTaskIdPrefix = true;

const THEME_STORAGE_KEY = 'projectviewTheme';
const DEFAULT_THEME = 'blue';
const THEME_OPTIONS = ['blue', 'purple'];

function normalizeTheme(value) {
  const normalized = (value || '').toString().trim().toLowerCase();
  return THEME_OPTIONS.includes(normalized) ? normalized : DEFAULT_THEME;
}

function readStoredTheme() {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored ? normalizeTheme(stored) : null;
  } catch (error) {
    console.warn('[Settings] Unable to read theme preference:', error);
    return null;
  }
}

let currentTheme = normalizeTheme(
  document.documentElement.dataset.theme || readStoredTheme() || DEFAULT_THEME,
);

function applyTheme(theme) {
  const normalized = normalizeTheme(theme);
  currentTheme = normalized;
  document.documentElement.dataset.theme = normalized;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', '#0f172a');
  }
  if (themeSelect && themeSelect.value !== normalized) {
    themeSelect.value = normalized;
  }
  return normalized;
}

function storeTheme(theme) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (error) {
    console.warn('[Settings] Unable to save theme preference locally:', error);
  }
}

async function saveThemeSetting(theme) {
  try {
    const response = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme }),
    });
    if (!response.ok) {
      throw new Error('Unable to save theme preference.');
    }
  } catch (error) {
    console.warn('[Settings] Failed to save theme preference:', error);
  }
}

function setTheme(theme) {
  const applied = applyTheme(theme);
  storeTheme(applied);
  saveThemeSetting(applied);
  return applied;
}

applyTheme(currentTheme);

if (openSettingsButton && settingsDialog) {
  openSettingsButton.addEventListener('click', () => {
    if (typeof settingsDialog.showModal === 'function') {
      settingsDialog.showModal();
    } else {
      settingsDialog.setAttribute('open', '');
    }
  });
}

if (themeSelect) {
  themeSelect.addEventListener('change', () => {
    setTheme(themeSelect.value);
  });
}

window.addEventListener('storage', (event) => {
  if (event.key !== THEME_STORAGE_KEY) return;
  applyTheme(event.newValue || DEFAULT_THEME);
});

function getDisplayedTaskId(taskId) {
  if (taskIdUtils && typeof taskIdUtils.getDisplayedTaskId === 'function') {
    return taskIdUtils.getDisplayedTaskId(taskId, hideTaskIdPrefix);
  }
  const visibleId = hideTaskIdPrefix
    ? taskId.replace(/^[A-Za-z][A-Za-z0-9]*-/, '')
    : taskId;
  return taskId ? `#${visibleId}` : '';
}

if (hideTaskIdPrefixToggle) {
  hideTaskIdPrefixToggle.addEventListener('change', async () => {
    const previousValue = hideTaskIdPrefix;
    hideTaskIdPrefix = hideTaskIdPrefixToggle.checked;
    renderTasks();
    hideTaskIdPrefixToggle.disabled = true;

    try {
      const response = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hideTaskIdPrefix }),
      });
      if (!response.ok) {
        throw new Error('Unable to save task ID display preference.');
      }
    } catch (error) {
      console.error('[Settings] Failed to save task ID display preference:', error);
      hideTaskIdPrefix = previousValue;
      hideTaskIdPrefixToggle.checked = previousValue;
      renderTasks();
      showStatus('Unable to save task ID display preference.', 'error');
    } finally {
      hideTaskIdPrefixToggle.disabled = false;
    }
  });
}

async function loadSettings() {
  if (!hideTaskIdPrefixToggle) return;
  try {
    const response = await fetch('/api/settings');
    if (!response.ok) {
      throw new Error('Unable to load settings.');
    }
    const settings = await response.json();
    hideTaskIdPrefix =
      typeof settings.hideTaskIdPrefix === 'boolean' ? settings.hideTaskIdPrefix : true;
    hideTaskIdPrefixToggle.checked = hideTaskIdPrefix;

    if (settings && typeof settings.theme === 'string') {
      const savedTheme = readStoredTheme();
      if (!savedTheme) {
        const applied = applyTheme(settings.theme);
        storeTheme(applied);
      }
    }
  } catch (error) {
    console.error('[Settings] Failed to load settings:', error);
    hideTaskIdPrefix = true;
    hideTaskIdPrefixToggle.checked = true;
    showStatus('Unable to load settings. Using defaults.', 'error');
  }
}

if (downloadCurrentButton) {
  downloadCurrentButton.addEventListener('click', async () => {
    // Prefer downloading the full projects JSON from the API
    try {
      const sessionId = (function(){
        try{ const m = document.cookie.match(/(?:^|;)\s*sessionId=([^;]+)/); return m?decodeURIComponent(m[1]):null }catch(e){return null}
      })();
      const url = '/api/projects';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const blob = new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'});
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = 'projectview-projects.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(objUrl);
        showStatus('Download started (full projects).', 'success');
        return;
      }
    } catch (err) {
      console.warn('[Download] Full projects download failed, falling back to single project:', err);
    }

    // Fallback: download the currently selected project only
    try {
      if (!Array.isArray(projects) || projects.length === 0) {
        showStatus('No project available to download.', 'error');
        return;
      }
      const project = projects[activeProjectIndex] || projects[0];
      if (!project) {
        showStatus('No project selected to download.', 'error');
        return;
      }
      const data = JSON.stringify(project, null, 2);
      const blob = new Blob([data], {type: 'application/json'});
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      const base = (project.id || project.name || 'project').toString().replace(/[^a-z0-9_\-]/gi, '_').toLowerCase();
      a.download = base + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      showStatus('Download started (single project).', 'success');
    } catch (err) {
      console.error('[Download] Failed to start download', err);
      showStatus('Failed to start download.', 'error');
    }
  });
}

if (loggedOutLoginButton) {
  loggedOutLoginButton.addEventListener('click', () => {
    window.location.href = '/agent';
  });
}

async function initializeProjectView() {
  setLoggedOutState(false);
  loadTaskSortPreference();
  await loadSettings();
  await loadProjects();
}

document.addEventListener('DOMContentLoaded', initializeProjectView);
