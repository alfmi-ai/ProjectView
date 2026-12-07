const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const taskIdUtils = require('./task-id-prefixes.js');

const execFileAsync = promisify(execFile);

const root = __dirname;
const dataDirectory = path.join(root, 'data');
const projectsFile = path.join(dataDirectory, 'projects.json');
const queueFile = path.join(dataDirectory, 'queue.json');
const settingsFile = path.join(dataDirectory, 'settings.json');
const groupedDividersFile = path.join(dataDirectory, 'grouped-dividers.json');
const defaultSettings = { hideTaskIdPrefix: true, theme: 'blue' };
const allowedThemes = new Set(['blue', 'purple']);
const port = Number(process.env.PORT) || 4177;

const gitSyncEnabled = process.env.PROJECTVIEW_GIT_SYNC !== '0';
const gitSyncDelayMs = Number(process.env.PROJECTVIEW_GIT_SYNC_DELAY_MS) || 1500;
const gitSyncFiles = new Set([projectsFile, queueFile, settingsFile, groupedDividersFile]);
const pendingGitSyncFiles = new Set();
let gitSyncTimer = null;
let gitSyncQueue = Promise.resolve();
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
const staticCacheHeaders = {
  'Cache-Control': 'no-cache, no-store, must-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

function normalizeGroupedDividers(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  const dividers = [];
  const seenIds = new Set();
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id || seenIds.has(id)) {
      continue;
    }
    seenIds.add(id);
    const divider = { id };
    if (
      typeof item.groupedOrder === 'number' &&
      Number.isFinite(item.groupedOrder)
    ) {
      divider.groupedOrder = item.groupedOrder;
    }
    if (typeof item.createdAt === 'string' && item.createdAt) {
      divider.createdAt = item.createdAt;
    }
    dividers.push(divider);
    if (dividers.length >= 500) {
      break;
    }
  }
  return dividers;
}

async function readGroupedDividers() {
  const stored = await readJson(groupedDividersFile, []);
  return normalizeGroupedDividers(stored);
}

function normalizeSettings(value) {
  const settings = value && typeof value === 'object' ? value : {};
  return {
    hideTaskIdPrefix:
      typeof settings.hideTaskIdPrefix === 'boolean'
        ? settings.hideTaskIdPrefix
        : defaultSettings.hideTaskIdPrefix,
    theme:
      typeof settings.theme === 'string' && allowedThemes.has(settings.theme)
        ? settings.theme
        : defaultSettings.theme,
  };
}

async function writeJson(file, value) {
  await fs.mkdir(dataDirectory, { recursive: true });
  const temporaryFile = `${file}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(temporaryFile, `${JSON.stringify(value, null, 2)}\n`);
  await fs.rename(temporaryFile, file);
  scheduleGitSync(file);
}

async function runGit(args) {
  const { stdout } = await execFileAsync('git', args, {
    cwd: root,
    maxBuffer: 4 * 1024 * 1024,
  });
  return stdout;
}

async function commitGitSync(files) {
  const relativeFiles = files.map((file) => path.relative(root, file));
  const label = relativeFiles.join(', ');
  const message = `ProjectView: sync saved data (${label})`;

  await runGit(['add', '--', ...relativeFiles]);
  const staged = await runGit(['status', '--porcelain', '--', ...relativeFiles]);
  if (!staged.trim()) return false;
  await runGit(['commit', '-m', message, '--', ...relativeFiles]);
  return true;
}

async function flushGitSync() {
  if (pendingGitSyncFiles.size === 0) return;
  const files = [...pendingGitSyncFiles];
  pendingGitSyncFiles.clear();

  let attempt = 0;
  while (attempt < 2) {
    attempt += 1;
    try {
      const committed = await commitGitSync(files);
      if (committed) {
        console.log(`[ProjectViewStandalone] Synced saved data to git: ${files
          .map((file) => path.relative(root, file))
          .join(', ')}`);
      }
      return;
    } catch (error) {
      const output = `${error.stderr || ''}${error.stdout || ''}${error.message || ''}`;
      const isLockContention = /index\.lock|Unable to create .*lock/i.test(output);
      if (isLockContention && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        continue;
      }
      const detail = (error.stderr || error.message || '')
        .trim()
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join(' | ');
      console.warn('[ProjectViewStandalone] Git sync skipped:', detail || 'unknown error');
      // Re-queue so the next write retries the sync.
      files.forEach((file) => pendingGitSyncFiles.add(file));
      return;
    }
  }
}

function scheduleGitSync(file) {
  if (!gitSyncEnabled || !gitSyncFiles.has(file)) return;
  pendingGitSyncFiles.add(file);
  if (gitSyncTimer) clearTimeout(gitSyncTimer);
  gitSyncTimer = setTimeout(() => {
    gitSyncTimer = null;
    gitSyncQueue = gitSyncQueue.then(flushGitSync, flushGitSync);
  }, gitSyncDelayMs);
}

function sendJson(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

async function readRequestJson(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 25 * 1024 * 1024) {
      const error = new Error('Request body exceeds 25 MB.');
      error.status = 413;
      throw error;
    }
  }
  try {
    return JSON.parse(body);
  } catch {
    const error = new Error('Request body must be valid JSON.');
    error.status = 400;
    throw error;
  }
}

async function handleApi(request, response, url) {
  if (url.pathname === '/api/config' && request.method === 'GET') {
    return sendJson(response, 200, { allowLoggedOut: true, standalone: true });
  }
  if (url.pathname === '/api/filepath' && request.method === 'GET') {
    return sendJson(response, 200, { path: projectsFile });
  }
  if (url.pathname === '/api/projects' && request.method === 'GET') {
    return sendJson(response, 200, await readJson(projectsFile, []));
  }
  if (url.pathname === '/api/projects' && request.method === 'POST') {
    const projects = await readRequestJson(request);
    if (!Array.isArray(projects)) {
      return sendJson(response, 400, { message: 'Projects must be a JSON array.' });
    }
    taskIdUtils.ensureUniqueProjectTaskIdPrefixes(projects);
    await writeJson(projectsFile, projects);
    return sendJson(response, 200, { success: true });
  }
  if (url.pathname === '/api/settings' && request.method === 'GET') {
    const settings = normalizeSettings(await readJson(settingsFile, defaultSettings));
    return sendJson(response, 200, settings);
  }
  if (url.pathname === '/api/settings' && request.method === 'POST') {
    const updates = await readRequestJson(request);
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
      return sendJson(response, 400, { message: 'Settings must be a JSON object.' });
    }
    const hasHideTaskIdPrefix = Object.prototype.hasOwnProperty.call(updates, 'hideTaskIdPrefix');
    const hasTheme = Object.prototype.hasOwnProperty.call(updates, 'theme');
    if (!hasHideTaskIdPrefix && !hasTheme) {
      return sendJson(response, 400, {
        message: 'At least one supported setting is required.',
      });
    }
    if (hasHideTaskIdPrefix && typeof updates.hideTaskIdPrefix !== 'boolean') {
      return sendJson(response, 400, { message: 'hideTaskIdPrefix must be a boolean.' });
    }
    if (hasTheme && !allowedThemes.has(updates.theme)) {
      return sendJson(response, 400, {
        message: `theme must be one of: ${[...allowedThemes].join(', ')}.`,
      });
    }
    const current = normalizeSettings(await readJson(settingsFile, defaultSettings));
    const next = {
      ...current,
      ...(hasHideTaskIdPrefix ? { hideTaskIdPrefix: updates.hideTaskIdPrefix } : {}),
      ...(hasTheme ? { theme: updates.theme } : {}),
    };
    await writeJson(settingsFile, next);
    return sendJson(response, 200, { success: true, settings: next });
  }
  if (url.pathname === '/api/grouped-dividers' && request.method === 'GET') {
    return sendJson(response, 200, await readGroupedDividers());
  }
  if (url.pathname === '/api/grouped-dividers' && request.method === 'POST') {
    const dividers = await readRequestJson(request);
    if (!Array.isArray(dividers)) {
      return sendJson(response, 400, { message: 'Grouped dividers must be a JSON array.' });
    }
    const normalized = normalizeGroupedDividers(dividers);
    await writeJson(groupedDividersFile, normalized);
    return sendJson(response, 200, { success: true, dividers: normalized });
  }
  if (url.pathname === '/api/queue' && request.method === 'GET') {
    return sendJson(response, 200, await readJson(queueFile, []));
  }
  if (url.pathname === '/api/queue' && request.method === 'POST') {
    const task = await readRequestJson(request);
    if (typeof task.title !== 'string' || !task.title.trim()) {
      return sendJson(response, 400, { message: 'A task title is required.' });
    }
    const queue = await readJson(queueFile, []);
    const queuedTask = {
      id: crypto.randomUUID(),
      title: task.title.trim(),
      description: typeof task.description === 'string' ? task.description : '',
    };
    queue.push(queuedTask);
    await writeJson(queueFile, queue);
    return sendJson(response, 201, queuedTask);
  }
  if (url.pathname === '/api/queue/send' && request.method === 'POST') {
    const { taskId, projectId } = await readRequestJson(request);
    const [queue, projects] = await Promise.all([
      readJson(queueFile, []),
      readJson(projectsFile, []),
    ]);
    const taskIndex = queue.findIndex((task) => task.id === taskId);
    const project = projects.find((item) => item.id === projectId);
    if (taskIndex === -1 || !project) {
      return sendJson(response, 404, { message: 'Queue task or project was not found.' });
    }
    taskIdUtils.ensureUniqueProjectTaskIdPrefixes(projects);
    project.tasks = Array.isArray(project.tasks) ? project.tasks : [];
    const timestamp = new Date().toISOString();
    const prefix = taskIdUtils.getTaskIdPrefix(project, projects);
    const existingTaskIds = new Set(
      project.tasks.map((task) => task && task.id).filter(Boolean),
    );
    let newTaskId;
    do {
      newTaskId = `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
    } while (existingTaskIds.has(newTaskId));
    project.tasks.push({
      id: newTaskId,
      title: queue[taskIndex].title,
      description: queue[taskIndex].description,
      completed: false,
      audit: {
        createdAt: timestamp,
        updatedAt: timestamp,
        edits: {
          title: [],
          bodyContents: [],
          url: [],
          description: [],
          attachments: [],
        },
      },
    });
    queue.splice(taskIndex, 1);
    await Promise.all([writeJson(projectsFile, projects), writeJson(queueFile, queue)]);
    return sendJson(response, 200, { success: true });
  }
  return sendJson(response, 404, { message: 'API route not found.' });
}

async function handleRequest(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    try {
      return await handleApi(request, response, url);
    } catch (error) {
      console.error('[ProjectViewStandalone] Request failed:', error);
      return sendJson(response, error.status || 500, {
        message: error.status ? error.message : 'Internal server error.',
      });
    }
  }

  let requestedPath;
  try {
    requestedPath = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400).end('Invalid URL path.');
    return;
  }
  let relativePath = requestedPath === '/' ? 'index.html' : requestedPath.replace(/^\/+/, '');
  if (relativePath.endsWith('/')) relativePath += 'index.html';
  let file = path.resolve(root, relativePath);
  if (file !== root && !file.startsWith(`${root}${path.sep}`)) {
    response.writeHead(403).end('Forbidden.');
    return;
  }
  try {
    const content = await fs.readFile(file);
    response.writeHead(200, {
      ...staticCacheHeaders,
      'Content-Type': mimeTypes[path.extname(file)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(content);
  } catch (error) {
    if (error.code === 'ENOENT' && !path.extname(relativePath)) {
      file = path.join(root, 'index.html');
      try {
        const content = await fs.readFile(file);
        response.writeHead(200, {
          ...staticCacheHeaders,
          'Content-Type': 'text/html; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        });
        response.end(content);
        return;
      } catch {
        // Report the original missing path below.
      }
    }
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end('Not found.');
  }
}

http.createServer(handleRequest).listen(port, () => {
  console.log(`ProjectView standalone is available at http://localhost:${port}`);
});
